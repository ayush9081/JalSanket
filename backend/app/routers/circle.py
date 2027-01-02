"""Family safety circle: trusted members and safety check-ins (Phase 4).

A circle is private to its owner. Members do not have accounts and nothing is
sent to them or to any authority; the owner records and updates each status.

Feature 2 adds an optional alert email per member. A member only receives
High/Critical live alerts (or simulated Test Alerts) after the contact opens
the one-time verification link emailed to that address. Verification links are
stored hashed and never returned by the API.
"""

import logging
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.circle import MAX_CIRCLE_MEMBERS, CircleMember, UserSafetyStatus
from app.models.user import User
from app.schemas.circle import (
    CircleMemberCreate,
    CircleMemberResponse,
    CircleMemberUpdate,
    CircleResponse,
    CircleVerificationSendResponse,
    CircleVerifyEmailRequest,
    CircleVerifyEmailResponse,
    SafetyStatusResponse,
    SafetyStatusUpdate,
)
from app.services.circle_email import (
    EmailDeliveryError,
    EmailNotConfiguredError,
    generate_circle_verification_token,
    send_circle_verification_email,
    verification_cooldown_remaining,
)
from app.services.email_verification import (
    as_utc,
    hash_verification_token,
    utcnow,
)
from app.utils.security import get_current_verified_user

logger = logging.getLogger("jalsanket.circle")

INVALID_CIRCLE_TOKEN_MESSAGE = (
    "This verification link is invalid or has already been replaced. "
    "Ask the circle owner to send a new one."
)
EXPIRED_CIRCLE_TOKEN_MESSAGE = (
    "This verification link has expired. Ask the circle owner to send a new one."
)

router = APIRouter(prefix="/circle", tags=["Family Safety Circle"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]


def _self_status_response(row: UserSafetyStatus | None) -> SafetyStatusResponse:
    if row is None:
        return SafetyStatusResponse(status="unknown", note=None, updated_at=None)
    return SafetyStatusResponse(
        status=row.status, note=row.note, updated_at=row.updated_at
    )


def _get_owned_member(db: Session, user: User, member_id: int) -> CircleMember:
    member = db.scalar(
        select(CircleMember).where(
            CircleMember.id == member_id,
            CircleMember.owner_user_id == user.id,
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Circle member not found."
        )
    return member


@router.get(
    "",
    response_model=CircleResponse,
    summary="Get your own check-in status and your safety circle members",
)
def get_circle(db: DbSession, current_user: CurrentUser) -> CircleResponse:
    self_row = db.get(UserSafetyStatus, current_user.id)
    members = list(
        db.scalars(
            select(CircleMember)
            .where(CircleMember.owner_user_id == current_user.id)
            .order_by(CircleMember.created_at.asc(), CircleMember.id.asc())
        )
    )
    return CircleResponse(
        self_status=_self_status_response(self_row),
        members=[CircleMemberResponse.model_validate(member) for member in members],
        member_count=len(members),
        max_members=MAX_CIRCLE_MEMBERS,
    )


@router.put(
    "/me/status",
    response_model=SafetyStatusResponse,
    summary="Record or update your own safety check-in status",
)
def update_my_status(
    payload: SafetyStatusUpdate, db: DbSession, current_user: CurrentUser
) -> SafetyStatusResponse:
    now = datetime.now(timezone.utc)
    row = db.get(UserSafetyStatus, current_user.id)
    if row is None:
        row = UserSafetyStatus(
            user_id=current_user.id,
            status=payload.status,
            note=payload.note,
            updated_at=now,
        )
        db.add(row)
    else:
        row.status = payload.status
        row.note = payload.note
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return _self_status_response(row)


@router.post(
    "/members",
    response_model=CircleMemberResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a trusted member to your safety circle",
)
def add_member(
    payload: CircleMemberCreate, db: DbSession, current_user: CurrentUser
) -> CircleMemberResponse:
    existing_count = db.scalar(
        select(func.count())
        .select_from(CircleMember)
        .where(CircleMember.owner_user_id == current_user.id)
    )
    if int(existing_count or 0) >= MAX_CIRCLE_MEMBERS:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Your safety circle already has the maximum of "
                f"{MAX_CIRCLE_MEMBERS} members."
            ),
        )
    member = CircleMember(
        owner_user_id=current_user.id,
        name=payload.name,
        relation=payload.relation,
        phone=payload.phone,
        email=str(payload.email).lower() if payload.email else None,
        email_verified=False,
        email_verified_at=None,
        contact_note=payload.contact_note,
        area_name=payload.area_name,
        status="unknown",
        status_note=None,
        status_updated_at=None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return CircleMemberResponse.model_validate(member)


@router.patch(
    "/members/{member_id}",
    response_model=CircleMemberResponse,
    summary="Update a circle member's details and/or check-in status",
)
def update_member(
    member_id: int,
    payload: CircleMemberUpdate,
    db: DbSession,
    current_user: CurrentUser,
) -> CircleMemberResponse:
    member = _get_owned_member(db, current_user, member_id)
    provided = payload.model_fields_set

    for field in ("name", "relation", "phone", "contact_note", "area_name"):
        if field in provided:
            setattr(member, field, getattr(payload, field))

    if "email" in provided:
        previous_email = (member.email or "").strip().lower() or None
        new_email = (
            str(payload.email).strip().lower()
            if payload.email is not None
            else None
        ) or None
        member.email = new_email
        if new_email != previous_email:
            # A changed or removed address must be verified again before any
            # alert email goes to it.
            member.email_verified = False
            member.email_verified_at = None
            member.email_verification_token_hash = None
            member.email_verification_expires_at = None
            member.email_verification_sent_at = None

    if "status" in provided:
        member.status = payload.status
        member.status_updated_at = datetime.now(timezone.utc)
        # A new status replaces the old note unless a fresh note was supplied.
        member.status_note = payload.status_note if "status_note" in provided else None
    elif "status_note" in provided:
        member.status_note = payload.status_note

    db.commit()
    db.refresh(member)
    return CircleMemberResponse.model_validate(member)


@router.delete(
    "/members/{member_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a member from your safety circle",
)
def remove_member(
    member_id: int, db: DbSession, current_user: CurrentUser
) -> Response:
    member = _get_owned_member(db, current_user, member_id)
    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/members/{member_id}/email/send",
    response_model=CircleVerificationSendResponse,
    summary="Email a member a link to verify their alert email address",
    description=(
        "Sends a one-time verification link to the circle member's saved email "
        "address so they can opt in to alert emails. Rate-limited and never "
        "returns the raw token in the response."
    ),
)
def send_member_email_verification(
    member_id: int,
    db: DbSession,
    current_user: CurrentUser,
) -> CircleVerificationSendResponse:
    member = _get_owned_member(db, current_user, member_id)
    email = (member.email or "").strip()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "email_missing",
                "message": "Add an email address to this member first.",
            },
        )
    if member.email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "already_verified",
                "message": "This email address is already verified.",
            },
        )

    retry_after = verification_cooldown_remaining(member)
    if retry_after > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "resend_cooldown",
                "message": "Please wait before sending another verification email.",
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )

    if not settings.email_delivery_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "email_delivery_not_configured",
                "message": "Email delivery is not configured on this server yet.",
            },
        )

    raw_token, token_hash = generate_circle_verification_token()
    now = utcnow()
    expires_minutes = max(
        1, int(settings.circle_email_verification_expire_minutes)
    )
    member.email_verification_token_hash = token_hash
    member.email_verification_expires_at = now + timedelta(minutes=expires_minutes)
    member.email_verification_sent_at = now
    db.commit()
    try:
        send_circle_verification_email(member, current_user, raw_token)
    except EmailNotConfiguredError:
        member.email_verification_token_hash = None
        member.email_verification_expires_at = None
        member.email_verification_sent_at = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "email_delivery_not_configured",
                "message": "Email delivery is not configured on this server yet.",
            },
        ) from None
    except EmailDeliveryError as exc:
        logger.warning(
            "Could not send the circle verification email to member %s (%s): %s",
            member.id,
            exc.kind,
            exc,
        )
        # Do not consume the cooldown when nothing was actually delivered.
        member.email_verification_token_hash = None
        member.email_verification_expires_at = None
        member.email_verification_sent_at = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "email_delivery_failed",
                "message": (
                    "We couldn't send the verification email right now. "
                    "Please try again in a moment."
                ),
            },
        ) from None
    except Exception:  # pragma: no cover - defensive boundary
        logger.exception(
            "Unexpected error while sending the circle verification email to member %s.",
            member.id,
        )
        member.email_verification_token_hash = None
        member.email_verification_expires_at = None
        member.email_verification_sent_at = None
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "email_delivery_failed",
                "message": (
                    "We couldn't send the verification email right now. "
                    "Please try again in a moment."
                ),
            },
        ) from None

    return CircleVerificationSendResponse(
        member_id=member.id,
        email_masked=member.email_masked,
        email_sent=True,
        email_configured=True,
        already_verified=False,
    )


@router.post(
    "/verify-email",
    response_model=CircleVerifyEmailResponse,
    summary="Verify a circle member's alert email with the emailed token",
    description=(
        "Public endpoint used by the /verify-circle-email page. Marks the "
        "circle member's email as verified so they receive High/Critical alert "
        "emails. Re-opening a link that already verified the address is "
        "treated as success (idempotent)."
    ),
)
def verify_member_email(
    payload: CircleVerifyEmailRequest,
    db: DbSession,
) -> CircleVerifyEmailResponse:
    token_hash = hash_verification_token(payload.token.strip())
    member = db.scalar(
        select(CircleMember).where(
            CircleMember.email_verification_token_hash == token_hash
        )
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "invalid_token",
                "message": INVALID_CIRCLE_TOKEN_MESSAGE,
            },
        )

    if member.email_verified:
        return CircleVerifyEmailResponse(
            verified=True, already_verified=True, member_name=member.name
        )

    if (
        member.email_verification_expires_at is not None
        and as_utc(member.email_verification_expires_at) <= utcnow()
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "token_expired",
                "message": EXPIRED_CIRCLE_TOKEN_MESSAGE,
            },
        )

    member.email_verified = True
    member.email_verified_at = utcnow()
    # Keep the token hash so re-opening the same link is idempotent; the hash
    # is cleared automatically if the owner later changes or removes the email.
    db.commit()
    db.refresh(member)
    return CircleVerifyEmailResponse(
        verified=True, already_verified=False, member_name=member.name
    )
