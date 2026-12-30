"""Pydantic schemas for structured help requests (Phase 4)."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator

HelpNeedType = Literal["rescue", "evacuation", "medical", "food", "water", "other"]
HelpSeverity = Literal["low", "moderate", "high"]
HelpStatus = Literal["open", "resolved", "cancelled"]


def _iso_utc(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _clean_required(value: object, *, field_name: str, min_len: int) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    cleaned = " ".join(value.split())
    if len(cleaned) < min_len:
        raise ValueError(f"{field_name} must be at least {min_len} characters long.")
    return cleaned


def _clean_optional(value: object, *, field_name: str) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    cleaned = " ".join(value.split())
    return cleaned or None


class HelpRequestCreate(BaseModel):
    """Payload for a private help request; status is always forced to open."""

    need_type: HelpNeedType
    severity: HelpSeverity
    people_count: int = Field(ge=1, le=500)
    area_name: str = Field(min_length=2, max_length=120)
    location_note: str | None = Field(default=None, max_length=300)
    details: str = Field(min_length=5, max_length=2000)

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str) -> str:
        return _clean_required(value, field_name="Area name", min_len=2)

    @field_validator("location_note")
    @classmethod
    def clean_location_note(cls, value: str | None) -> str | None:
        return _clean_optional(value, field_name="Location note")

    @field_validator("details")
    @classmethod
    def clean_details(cls, value: str) -> str:
        return _clean_required(value, field_name="Details", min_len=5)


class HelpRequestStatusUpdate(BaseModel):
    """Status changes a requester can make to their own help request."""

    status: HelpStatus


class HelpRequestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    need_type: HelpNeedType
    severity: HelpSeverity
    people_count: int
    area_name: str
    location_note: str | None = None
    details: str | None = None
    status: HelpStatus
    created_at: datetime
    updated_at: datetime

    @field_serializer("created_at", "updated_at")
    def serialize_dates(self, value: datetime) -> str:
        return _iso_utc(value)
