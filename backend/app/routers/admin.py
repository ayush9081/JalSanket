"""Admin-only endpoints for user lookup and role management."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.admin import AdminUserListResponse, AdminUserResponse, RoleUpdateRequest
from app.utils.security import require_admin

router = APIRouter(prefix="/admin", tags=["Admin"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentAdmin = Annotated[User, Depends(require_admin)]

MAX_LISTED_USERS = 50


def _escape_like(term: str) -> str:
    """Escape LIKE wildcards so an email search is treated as literal text."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@router.get(
    "/users",
    response_model=AdminUserListResponse,
    summary="Search or list registered users by email (admin only)",
)
def list_users(
    db: DbSession,
    _admin: CurrentAdmin,
    email: str | None = Query(
        default=None,
        max_length=255,
        description="Optional case-insensitive email search term.",
    ),
) -> AdminUserListResponse:
    """List up to 50 registered users, optionally filtered by email substring.

    Admin role required (403 for regular users). Only safe profile fields are
    returned; password hashes and other secrets are never exposed.
    """
    term = (email or "").strip().lower()
    conditions = []
    if term:
        conditions.append(
            func.lower(User.email).like(f"%{_escape_like(term)}%", escape="\\")
        )

    total = db.scalar(
        select(func.count()).select_from(User).where(*conditions)
    ) or 0
    users = db.scalars(
        select(User)
        .where(*conditions)
        .order_by(User.id.asc())
        .limit(MAX_LISTED_USERS)
    ).all()
    return AdminUserListResponse(
        users=[AdminUserResponse.model_validate(user) for user in users],
        total=int(total),
    )


@router.patch(
    "/users/{user_id}/role",
    response_model=AdminUserResponse,
    summary="Promote or demote a registered user (admin only)",
)
def update_user_role(
    user_id: int,
    payload: RoleUpdateRequest,
    db: DbSession,
    current_admin: CurrentAdmin,
) -> User:
    """Set a user's role to ``admin`` or ``user``.

    Admin role required (403 for regular users). An admin cannot change their
    own role, so they cannot accidentally lock themselves out of the console.
    """
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "user_not_found",
                "message": "No registered user was found for that id.",
            },
        )
    if user.id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "cannot_change_own_role",
                "message": "You cannot change your own role. Ask another admin instead.",
            },
        )

    user.role = payload.role
    db.commit()
    db.refresh(user)
    return user
