"""Pydantic schemas for admin-only user & role management."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.auth import LanguageCode, Role


class AdminUserResponse(BaseModel):
    """Safe admin-facing user summary (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    # Plain string so legacy/seeded test-domain addresses still serialise.
    email: str
    role: Role
    preferred_language: LanguageCode
    email_verified: bool
    created_at: datetime


class AdminUserListResponse(BaseModel):
    users: list[AdminUserResponse]
    total: int


class RoleUpdateRequest(BaseModel):
    role: Role
