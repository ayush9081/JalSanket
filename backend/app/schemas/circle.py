"""Pydantic schemas for the family safety circle (Phase 4)."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from app.utils.contact import normalize_email
from app.utils.phone import normalize_phone

CircleStatus = Literal["safe", "need_help", "evacuating", "unknown"]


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


def _clean_phone(value: object) -> str | None:
    return normalize_phone(value)  # type: ignore[arg-type]


def _prepare_email(value: object) -> object:
    """Treat a blank optional email as absent and lower-case valid input."""
    if value is None:
        return None
    if not isinstance(value, str):
        return value
    cleaned = value.strip().lower()
    return cleaned or None


class CircleMemberCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    relation: str = Field(min_length=2, max_length=40)
    phone: str | None = Field(default=None, max_length=24)
    email: EmailStr | None = Field(default=None, max_length=254)
    contact_note: str | None = Field(default=None, max_length=120)
    area_name: str | None = Field(default=None, max_length=120)

    @field_validator("email", mode="before")
    @classmethod
    def prepare_email(cls, value: object) -> object:
        return _prepare_email(value)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return _clean_required(value, field_name="Name", min_len=2)

    @field_validator("relation")
    @classmethod
    def clean_relation(cls, value: str) -> str:
        return _clean_required(value, field_name="Relation", min_len=2)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str | None) -> str | None:
        return _clean_phone(value)

    @field_validator("contact_note")
    @classmethod
    def clean_contact_note(cls, value: str | None) -> str | None:
        return _clean_optional(value, field_name="Contact note")

    @field_validator("area_name")
    @classmethod
    def clean_area_name(cls, value: str | None) -> str | None:
        return _clean_optional(value, field_name="Area")


class CircleMemberUpdate(BaseModel):
    """Partial update for a circle member (details and/or check-in status)."""

    name: str | None = Field(default=None, max_length=80)
    relation: str | None = Field(default=None, max_length=40)
    phone: str | None = Field(default=None, max_length=24)
    email: EmailStr | None = Field(default=None, max_length=254)
    contact_note: str | None = Field(default=None, max_length=120)
    area_name: str | None = Field(default=None, max_length=120)
    status: CircleStatus | None = None
    status_note: str | None = Field(default=None, max_length=240)

    @field_validator("email", mode="before")
    @classmethod
    def prepare_email(cls, value: object) -> object:
        return _prepare_email(value)

    @model_validator(mode="after")
    def require_known_fields(self) -> "CircleMemberUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        if "status" in self.model_fields_set and self.status is None:
            raise ValueError("Status must be safe, need_help, evacuating or unknown.")
        if "name" in self.model_fields_set:
            self.name = _clean_required(self.name, field_name="Name", min_len=2)
        if "relation" in self.model_fields_set:
            self.relation = _clean_required(self.relation, field_name="Relation", min_len=2)
        if "phone" in self.model_fields_set:
            self.phone = _clean_phone(self.phone)
        if "email" in self.model_fields_set:
            self.email = normalize_email(str(self.email)) if self.email is not None else None
        if "contact_note" in self.model_fields_set:
            self.contact_note = _clean_optional(self.contact_note, field_name="Contact note")
        if "area_name" in self.model_fields_set:
            self.area_name = _clean_optional(self.area_name, field_name="Area")
        if "status_note" in self.model_fields_set:
            self.status_note = _clean_optional(self.status_note, field_name="Status note")
        return self


class SafetyStatusUpdate(BaseModel):
    """A user's own safety check-in."""

    status: CircleStatus
    note: str | None = Field(default=None, max_length=240)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        return _clean_optional(value, field_name="Note")


class SafetyStatusResponse(BaseModel):
    status: CircleStatus
    note: str | None = None
    updated_at: datetime | None = None

    @field_serializer("updated_at")
    def serialize_updated_at(self, value: datetime | None) -> str | None:
        return _iso_utc(value)


class CircleMemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    relation: str
    phone: str | None = None
    phone_masked: str | None = None
    email: str | None = None
    email_masked: str | None = None
    email_verified: bool = False
    email_verified_at: datetime | None = None
    email_verification_pending: bool = False
    contact_note: str | None = None
    area_name: str | None = None
    status: CircleStatus
    status_note: str | None = None
    status_updated_at: datetime | None = None
    created_at: datetime

    @field_serializer(
        "email_verified_at", "status_updated_at", "created_at"
    )
    def serialize_dates(self, value: datetime | None) -> str | None:
        return _iso_utc(value)


class CircleResponse(BaseModel):
    self_status: SafetyStatusResponse
    members: list[CircleMemberResponse]
    member_count: int
    max_members: int


class CircleVerificationSendResponse(BaseModel):
    member_id: int
    email_masked: str | None = None
    email_sent: bool
    email_configured: bool
    already_verified: bool = False
    error_code: str | None = None
    message: str | None = None


class CircleVerifyEmailRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)


class CircleVerifyEmailResponse(BaseModel):
    verified: bool = True
    already_verified: bool = False
    member_name: str
