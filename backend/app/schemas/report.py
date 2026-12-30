"""Pydantic schemas for community flood reports and photo uploads."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator

ReportCategory = Literal[
    "waterlogging", "rising_water", "flooded_road", "blocked_route", "other"
]
ReportSeverity = Literal["low", "moderate", "high"]
ReportStatus = Literal["unverified", "verified", "rejected"]
ReportDataLabel = Literal["sample_prototype", "user_submitted"]


def _collapse_space(value: object, *, field_name: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError(f"{field_name} cannot be empty.")
    return cleaned


class FloodReportCreate(BaseModel):
    """Payload for a citizen report. Status is always forced to unverified."""

    title: str = Field(min_length=3, max_length=140)
    category: ReportCategory
    severity: ReportSeverity
    description: str = Field(min_length=5, max_length=2000)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    area_name: str = Field(min_length=2, max_length=120)
    photo_url: str | None = Field(default=None, max_length=255)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = _collapse_space(value, field_name="Title")
        if len(cleaned) < 3:
            raise ValueError("Title must be at least 3 characters long.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        cleaned = _collapse_space(value, field_name="Description")
        if len(cleaned) < 5:
            raise ValueError("Description must be at least 5 characters long.")
        return cleaned

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str) -> str:
        cleaned = _collapse_space(value, field_name="Area name")
        if len(cleaned) < 2:
            raise ValueError("Area name must be at least 2 characters long.")
        return cleaned

    @field_validator("photo_url")
    @classmethod
    def clean_photo_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class PhotoUploadRequest(BaseModel):
    """Base64-encoded photo upload (jpg / png / webp, max size from settings)."""

    filename: str = Field(min_length=3, max_length=200)
    content_type: str = Field(min_length=3, max_length=80)
    data: str = Field(min_length=8)


class PhotoUploadResponse(BaseModel):
    photo_url: str
    content_type: str
    size_bytes: int
    filename: str


class FloodReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int | None = None
    title: str
    category: ReportCategory
    severity: ReportSeverity
    description: str
    lat: float
    lng: float
    area_name: str
    status: ReportStatus
    data_label: ReportDataLabel
    photo_url: str | None = None
    created_at: datetime
    # Populated only when the request includes a reference point (lat & lng).
    distance_km: float | None = None

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
