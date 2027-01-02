"""Pydantic schemas for alerts, live All-India alerts and dispatch previews."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_serializer,
    model_validator,
)

AlertSeverity = Literal["low", "moderate", "high"]
AlertType = Literal["flood", "rainfall", "waterlogging", "road_blockage", "advisory"]
LiveAlertType = Literal[
    "flood",
    "rainfall",
    "waterlogging",
    "road_blockage",
    "advisory",
    "weather",
    "geological",
]
AlertSourceLabel = Literal["sample_prototype", "simulated_demo"]
LiveAlertSourceLabel = Literal["ndma_sachet", "open_meteo_rainfall"]
LiveAlertsDataSource = Literal[
    "live_sachet_ndma",
    "live_open_meteo_rainfall",
    "unavailable",
]
DispatchChannel = Literal["sms", "voice_call"]
DispatchStatus = Literal["simulated"]


def _iso_utc(value: datetime | None) -> str | None:
    """Return an ISO-8601 UTC string (SQLite hands back naive timestamps)."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


class AlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    message: str
    severity: AlertSeverity
    alert_type: AlertType
    area_name: str
    source_label: AlertSourceLabel
    issued_at: datetime
    # Every alert in the prototype is simulated demo content.
    is_simulated: bool = True

    @field_serializer("issued_at")
    def serialize_issued_at(self, value: datetime) -> str:
        return _iso_utc(value)


class LiveAlertResponse(BaseModel):
    """One live All-India alert from NDMA SACHET or the rainfall fallback."""

    ref: str
    title: str
    message: str
    severity: AlertSeverity
    alert_type: LiveAlertType
    area_name: str
    alert_source: str | None = None
    source_label: LiveAlertSourceLabel
    source_url: str | None = None
    issued_at: datetime | None = None
    expires_at: datetime | None = None
    area_covered_km2: float | None = None
    lat: float | None = None
    lng: float | None = None
    language: str | None = None
    is_simulated: bool = False
    is_live: bool = True

    @field_serializer("issued_at", "expires_at")
    def serialize_times(self, value: datetime | None) -> str | None:
        return _iso_utc(value)


class LiveAlertsCacheInfo(BaseModel):
    hit: bool = False
    ttl_seconds: int = 0
    stale: bool = False


class LiveAlertsResponse(BaseModel):
    """Live All-India alert feed metadata plus filtered alerts."""

    generated_at: datetime
    fetched_at: datetime
    data_source: LiveAlertsDataSource
    source_name: str
    source_url: str | None = None
    source_label: Literal["ndma_sachet", "open_meteo_rainfall", "unavailable"]
    is_live: bool
    is_fallback: bool = False
    fallback_reason: str | None = None
    cache: LiveAlertsCacheInfo = Field(default_factory=LiveAlertsCacheInfo)
    count: int = 0
    alerts: list[LiveAlertResponse] = Field(default_factory=list)

    @field_serializer("generated_at", "fetched_at")
    def serialize_times(self, value: datetime) -> str | None:
        return _iso_utc(value)


class AlertDispatchCreate(BaseModel):
    """Request to save a *simulated* SMS or voice-call dispatch preview."""

    channel: DispatchChannel
    include_self: bool = True
    include_circle: bool = True

    @model_validator(mode="after")
    def require_recipient_group(self) -> "AlertDispatchCreate":
        if not self.include_self and not self.include_circle:
            raise ValueError(
                "Choose at least one recipient group for the simulated dispatch."
            )
        return self


class DispatchRecipient(BaseModel):
    """A recipient shown in a dispatch preview (phone always masked)."""

    name: str
    masked_phone: str
    is_self: bool = False


class AlertDispatchResponse(BaseModel):
    id: int
    alert_id: int | None = None
    alert_ref: str
    alert_title: str
    alert_source: str | None = None
    channel: DispatchChannel
    status: DispatchStatus = "simulated"
    recipients: list[DispatchRecipient]
    recipient_count: int
    preview_text: str
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return _iso_utc(value)
