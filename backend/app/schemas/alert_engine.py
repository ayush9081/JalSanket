"""Pydantic schemas for the Feature 2 live rainfall alert engine.

Thresholds (24-hour rainfall): Low < 15 mm, Moderate 15-35 mm, High 35-60 mm,
Critical > 60 mm. Automatic alerts are generated only at High or Critical from
live Open-Meteo data; every alert is a prototype indicator, not an official
warning.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator

AlertLevel = Literal["low", "moderate", "high", "critical"]
RainfallBasis = Literal["last_24h", "next_24h"]
EmailDeliveryStatus = Literal["sent", "partial", "failed", "unconfigured"]
EmailSkipReason = Literal["cooldown", "not_required"]
RecipientRole = Literal["self", "circle"]


def _iso_utc(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _clean_area(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(str(value).split())
    return cleaned or None


class AreaFilter(BaseModel):
    area_name: str | None = None
    lat: float | None = None
    lng: float | None = None


class ActiveAlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    level: AlertLevel
    rainfall_mm: float
    observed_24h_mm: float
    forecast_24h_mm: float
    rainfall_basis: RainfallBasis
    area_name: str
    lat: float
    lng: float
    data_source: str
    is_live: bool
    status: str
    last_email_status: str | None = None
    last_notified_at: datetime | None = None
    triggered_at: datetime
    updated_at: datetime
    expires_at: datetime
    created_at: datetime

    @field_serializer(
        "last_notified_at", "triggered_at", "updated_at", "expires_at", "created_at"
    )
    def serialize_dates(self, value: datetime | None) -> str | None:
        return _iso_utc(value)


class AlertEmailRecipient(BaseModel):
    role: RecipientRole
    name: str
    email_masked: str


class AlertEmailDeliveryResponse(BaseModel):
    status: EmailDeliveryStatus
    provider: str | None = None
    configured: bool
    recipients_total: int
    recipients_sent: int
    recipients_failed: int
    recipients: list[AlertEmailRecipient]
    error: str | None = None
    is_test: bool = False


class ActiveAlertsResponse(BaseModel):
    generated_at: datetime
    count: int
    alerts: list[ActiveAlertResponse]
    area_filter: AreaFilter | None = None
    thresholds: dict[str, float]
    auto_alert_levels: list[str]
    active_window_minutes: int
    cooldown_minutes: int

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        return _iso_utc(value) or ""


class AlertEvaluateRequest(BaseModel):
    area_name: str = Field(min_length=2, max_length=120)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    force_refresh: bool = False

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str) -> str:
        cleaned = _clean_area(value)
        if cleaned is None or len(cleaned) < 2:
            raise ValueError("Area name must be at least 2 characters long.")
        return cleaned


class TestAlertRequest(BaseModel):
    area_name: str | None = Field(default=None, max_length=120)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str | None) -> str | None:
        cleaned = _clean_area(value)
        if value is not None and cleaned is not None and len(cleaned) < 2:
            raise ValueError("Area name must be at least 2 characters long.")
        return cleaned


class AlertEvaluationResponse(BaseModel):
    evaluated_at: datetime
    area_name: str
    lat: float
    lng: float
    level: AlertLevel
    rainfall_mm: float
    observed_24h_mm: float
    forecast_24h_mm: float
    rainfall_basis: RainfallBasis
    thresholds: dict[str, float]
    data_source: str
    is_live: bool
    fetched_at: str
    fallback_reason: str | None = None
    auto_alert_eligible: bool
    alert_created: bool
    alert_resolved: bool
    alert: ActiveAlertResponse | None = None
    active_alerts: list[ActiveAlertResponse]
    email: AlertEmailDeliveryResponse | None = None
    email_skipped_reason: EmailSkipReason | None = None
    cooldown_remaining_seconds: int = 0

    @field_serializer("evaluated_at")
    def serialize_evaluated_at(self, value: datetime) -> str:
        return _iso_utc(value) or ""


class TestAlertResponse(BaseModel):
    kind: Literal["test"] = "test"
    is_test: bool = True
    is_real_alert: bool = False
    level: AlertLevel = "high"
    rainfall_mm: float
    rainfall_basis: RainfallBasis = "last_24h"
    area_name: str
    generated_at: datetime
    thresholds: dict[str, float]
    note: str
    test_cooldown_seconds: int = 0
    email: AlertEmailDeliveryResponse

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        return _iso_utc(value) or ""
