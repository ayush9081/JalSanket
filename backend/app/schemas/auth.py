"""Pydantic schemas for authentication and user accounts."""

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

LanguageCode = Literal["en", "hi"]
Role = Literal["user", "admin"]

PHONE_PATTERN = re.compile(r"^\+?[0-9]{10,15}$")
PHONE_SEPARATORS = re.compile(r"[\s\-().]")


def _normalize_email(value: EmailStr | str) -> str:
    return str(value).strip().lower()


def _validate_password_strength(value: str) -> str:
    """Shared signup / password-reset password policy."""
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes long.")
    if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
        raise ValueError("Password must include at least one letter and one number.")
    return value


class RegisterRequest(BaseModel):
    """Public sign-up payload. Role is never accepted from the client."""

    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=25)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: LanguageCode = "en"

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters long.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return _normalize_email(value)

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Phone number must be text.")
        cleaned = PHONE_SEPARATORS.sub("", value)
        if not cleaned:
            return None
        if not PHONE_PATTERN.fullmatch(cleaned):
            raise ValueError(
                "Enter a valid phone number with 10 to 15 digits (optional + country code)."
            )
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return _validate_password_strength(value)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return _normalize_email(value)


class UserResponse(BaseModel):
    """Safe public representation of a user (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    phone: str | None = None
    role: Role
    preferred_language: LanguageCode
    email_verified: bool = False
    email_verified_at: datetime | None = None
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
    # Email-verification metadata (additive; older clients can ignore it).
    verification_required: bool = False
    email_delivery_configured: bool = False
    resend_after_seconds: int = 0
    verification_email_sent: bool = False
    # True when /register found an existing *unverified* account for the email
    # and resumed the pending sign-up instead of creating a new account.
    pending_registration_resumed: bool = False


class LanguageUpdateRequest(BaseModel):
    preferred_language: LanguageCode


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=20, max_length=256)


class VerifyEmailOtpRequest(BaseModel):
    """Verify an account with the 6-digit code emailed to the account address."""

    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return _normalize_email(value)

    @field_validator("otp", mode="before")
    @classmethod
    def clean_otp(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("Enter the 6-digit verification code.")
        cleaned = re.sub(r"[\s-]", "", value)
        if not re.fullmatch(r"\d{6}", cleaned):
            raise ValueError("Enter the 6-digit verification code.")
        return cleaned


class VerificationStatusResponse(BaseModel):
    """Current email-verification state for the signed-in account."""

    email: EmailStr
    email_verified: bool
    verification_required: bool
    email_delivery_configured: bool
    active_email_provider: str
    resend_after_seconds: int = 0


class ForgotPasswordRequest(BaseModel):
    """Public password-reset request. Only the email is required."""

    email: EmailStr
    # Optional UI language for the reset email; falls back to the account's
    # saved preferred_language when omitted.
    preferred_language: LanguageCode | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return _normalize_email(value)


class ForgotPasswordResponse(BaseModel):
    """Always-generic response so the endpoint cannot enumerate accounts."""

    message: str
    # Constant cooldown hint (not derived from account state), used by the UI
    # to run the resend countdown without revealing whether the email exists.
    resend_after_seconds: int = 0


class ResetPasswordRequest(BaseModel):
    """Consume a 6-digit reset code and set a new password."""

    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return _normalize_email(value)

    @field_validator("otp", mode="before")
    @classmethod
    def clean_otp(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("Enter the 6-digit password reset code.")
        cleaned = re.sub(r"[\s-]", "", value)
        if not re.fullmatch(r"\d{6}", cleaned):
            raise ValueError("Enter the 6-digit password reset code.")
        return cleaned

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return _validate_password_strength(value)


class ResetPasswordResponse(BaseModel):
    message: str
