"""Pydantic schemas for Feature 3 Emergency SOS and "I'm Safe" check-ins."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_serializer, field_validator, model_validator

SosEventType = Literal["sos", "safe"]
SosLocationStatus = Literal["captured", "unavailable"]
SosEmailStatus = Literal["sent", "partial", "failed", "unconfigured"]
SosRecipientRole = Literal["self", "circle"]
SafetyStatusValue = Literal["safe", "need_help", "evacuating", "unknown"]

MAX_SOS_MESSAGE_LENGTH = 300


def _iso_utc(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _clean_message(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(str(value).split())
    if not cleaned:
        return None
    if len(cleaned) > MAX_SOS_MESSAGE_LENGTH:
        raise ValueError(
            f"Message must be {MAX_SOS_MESSAGE_LENGTH} characters or fewer."
        )
    return cleaned


class SosCheckInRequest(BaseModel):
    """Shared request body for SOS and I'm Safe check-ins.

    Both coordinates are optional. When GPS is unavailable the client omits
    both (or sends null) and the event is still saved with
    ``location_status="unavailable"``; nothing is ever invented server-side.
    """

    message: str | None = Field(default=None, max_length=MAX_SOS_MESSAGE_LENGTH)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("message")
    @classmethod
    def clean_message(cls, value: str | None) -> str | None:
        return _clean_message(value)

    @model_validator(mode="after")
    def require_coordinate_pair(self) -> "SosCheckInRequest":
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Provide both lat and lng, or neither.")
        return self


class SosTriggerRequest(SosCheckInRequest):
    """Request body for POST /api/sos/trigger."""


class SosSafeRequest(SosCheckInRequest):
    """Request body for POST /api/sos/safe."""


class SosEmailRecipient(BaseModel):
    role: SosRecipientRole
    name: str
    email_masked: str


class SosEmailDeliveryResponse(BaseModel):
    status: SosEmailStatus
    provider: str | None = None
    configured: bool
    recipients_total: int
    recipients_sent: int
    recipients_failed: int
    recipients: list[SosEmailRecipient]
    error: str | None = None


class SosSafetyStatusResponse(BaseModel):
    status: SafetyStatusValue
    note: str | None = None
    updated_at: datetime | None = None

    @field_serializer("updated_at")
    def serialize_updated_at(self, value: datetime | None) -> str | None:
        return _iso_utc(value)


class SosEventResponse(BaseModel):
    id: int
    event_type: SosEventType
    message: str | None = None
    lat: float | None = None
    lng: float | None = None
    location_status: SosLocationStatus
    location_available: bool
    email_status: SosEmailStatus
    email_provider: str | None = None
    recipients_total: int
    recipients_sent: int
    recipients_failed: int
    recipients: list[SosEmailRecipient]
    email_error: str | None = None
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        return _iso_utc(value) or ""


class SosActionResponse(BaseModel):
    event: SosEventResponse
    email: SosEmailDeliveryResponse
    safety_status: SosSafetyStatusResponse
    cooldown_seconds: int
    cooldown_remaining_seconds: int
    note: str


class SosStatusResponse(BaseModel):
    generated_at: datetime
    safety_status: SosSafetyStatusResponse
    last_sos: SosEventResponse | None = None
    last_safe: SosEventResponse | None = None
    recent_events: list[SosEventResponse]
    cooldown_seconds: int
    safe_cooldown_seconds: int
    sos_cooldown_remaining_seconds: int
    safe_cooldown_remaining_seconds: int
    email_configured: bool
    recipients: list[SosEmailRecipient] = []
    note: str

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        return _iso_utc(value) or ""
