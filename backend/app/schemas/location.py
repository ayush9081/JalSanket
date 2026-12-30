"""Pydantic schemas for user-saved locations."""

from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator


def _clean_text(value: object, *, field_name: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError(f"{field_name} cannot be empty.")
    return cleaned


class SavedLocationCreate(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    area_name: str = Field(min_length=2, max_length=120)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    is_primary: bool = False

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str) -> str:
        return _clean_text(value, field_name="Label")

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str) -> str:
        cleaned = _clean_text(value, field_name="Area name")
        if len(cleaned) < 2:
            raise ValueError("Area name must be at least 2 characters long.")
        return cleaned


class SavedLocationUpdate(BaseModel):
    """Partial update: rename a saved place or mark it as primary."""

    label: str | None = Field(default=None, min_length=1, max_length=80)
    area_name: str | None = Field(default=None, min_length=2, max_length=120)
    is_primary: bool | None = None

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_text(value, field_name="Label")

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean_text(value, field_name="Area name")
        if len(cleaned) < 2:
            raise ValueError("Area name must be at least 2 characters long.")
        return cleaned


class SavedLocationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    area_name: str
    lat: float
    lng: float
    is_primary: bool
    created_at: datetime

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> str:
        # SQLite returns naive datetimes; all stored timestamps are UTC.
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
