"""Pydantic schemas for simulated flood alerts and dispatch previews (Phase 4)."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    field_serializer,
    model_validator,
)

AlertSeverity = Literal["low", "moderate", "high"]
AlertType = Literal["flood", "rainfall", "waterlogging", "road_blockage", "advisory"]
AlertSourceLabel = Literal["sample_prototype", "simulated_demo"]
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
    alert_id: int
    alert_title: str
    channel: DispatchChannel
    status: DispatchStatus = "simulated"
    recipients: list[DispatchRecipient]
    recipient_count: int
    preview_text: str
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return _iso_utc(value)
