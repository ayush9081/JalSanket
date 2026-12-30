"""Authentication endpoints: register, login, email verification, language sync."""

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.email_verification import EmailVerificationToken
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    LanguageUpdateRequest,
    LoginRequest,
    RegisterRequest,
    UserResponse,
    VerificationStatusResponse,
    VerifyEmailRequest,
)
from app.services.email import EmailDeliveryError
from app.services.email_verification import (
    as_utc,
    build_verification_url,
    hash_verification_token,
    issue_verification_token,
    resend_cooldown_remaining,
    revoke_verification_tokens,
    send_verification_email,
    utcnow,
)
from app.utils.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

logger = logging.getLogger("jalsanket.auth")

router = APIRouter(prefix="/auth", tags=["Authentication"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]

INVALID_TOKEN_MESSAGE = "This verification link is invalid or has already been used."
TOKEN_EXPIRED_MESSAGE = "This verification link has expired. Log in to request a new one."


def _find_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def _auth_response(
    db: Session, user: User, *, email_sent: bool = False
) -> AuthResponse:
    """Build the session response plus the account's verification state."""
    unverified = not user.email_verified
    return AuthResponse(
        access_token=create_access_token(user.id),
        token_type="bearer",
        user=UserResponse.model_validate(user),
        verification_required=unverified,
        email_delivery_configured=settings.email_delivery_configured,
        resend_after_seconds=resend_cooldown_remaining(db, user) if unverified else 0,
        verification_email_sent=email_sent,
    )


def _log_unconfigured_verification_link(user: User, raw_token: str) -> None:
    """Development-only operator hint; never returned by the API.

    When no email provider is configured nothing is sent and no token is ever
    exposed to clients. In non-production environments the link is written to
    the server log so developers can still exercise the flow locally.
    """
    if settings.is_production:
        logger.warning(
            "Email delivery is not configured; verification email for %s was not sent. "
            "Configure RESEND_API_KEY or SMTP_* in backend/.env.",
            user.email,
        )
        return
    logger.warning(
        "Email delivery is not configured; verification link for %s was not sent. "
        "Development-only link (server log, never returned by the API): %s",
        user.email,
        build_verification_url(raw_token),
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a community user account",
)
def register(payload: RegisterRequest, db: DbSession) -> AuthResponse:
    """Register a standard 'user' account and send a verification email.

    The role is always forced to ``user``; admin accounts are provisioned only
    through the seed script or trusted server-side tools. The returned session
    token lets the new account manage its verification state (status/resend),
    while every protected module stays locked until the email is verified.
    """
    email = payload.email.lower()
    if _find_user_by_email(db, email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        name=payload.name,
        email=email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role="user",
        preferred_language=payload.preferred_language,
        email_verified=False,
    )
    db.add(user)
    try:
        db.flush()
        raw_token, _token = issue_verification_token(db, user)
        db.commit()
    except IntegrityError:
        # Handles the race where two requests register the same email at once.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from None

    db.refresh(user)

    email_sent = False
    if settings.email_delivery_configured:
        try:
            send_verification_email(user, raw_token)
            email_sent = True
        except EmailDeliveryError:
            logger.exception(
                "Could not send the verification email to %s.", user.email
            )
            # Nothing was delivered: clear the token so the account can retry
            # immediately instead of waiting out the resend cooldown.
            revoke_verification_tokens(db, user.id)
            db.commit()
    else:
        _log_unconfigured_verification_link(user, raw_token)

    return _auth_response(db, user, email_sent=email_sent)


@router.post(
    "/login",
    response_model=AuthResponse,
    summary="Log in with email and password",
)
def login(payload: LoginRequest, db: DbSession) -> AuthResponse:
    """Verify credentials and return a signed access token.

    Unverified accounts can still sign in so the app can show the verification
    prompt and let them resend the email; protected modules stay locked until
    the address is verified.
    """
    user = _find_user_by_email(db, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _auth_response(db, user)


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get the currently authenticated user",
)
def read_current_user(current_user: CurrentUser) -> User:
    return current_user


@router.patch(
    "/me/language",
    response_model=UserResponse,
    summary="Sync the authenticated user's preferred language",
)
def update_preferred_language(
    payload: LanguageUpdateRequest, db: DbSession, current_user: CurrentUser
) -> User:
    current_user.preferred_language = payload.preferred_language
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get(
    "/verification-status",
    response_model=VerificationStatusResponse,
    summary="Check the signed-in account's email verification state",
)
def verification_status(
    db: DbSession, current_user: CurrentUser
) -> VerificationStatusResponse:
    unverified = not current_user.email_verified
    return VerificationStatusResponse(
        email=current_user.email,
        email_verified=current_user.email_verified,
        verification_required=unverified,
        email_delivery_configured=settings.email_delivery_configured,
        active_email_provider=settings.active_email_provider,
        resend_after_seconds=resend_cooldown_remaining(db, current_user)
        if unverified
        else 0,
    )


@router.post(
    "/resend-verification",
    response_model=VerificationStatusResponse,
    summary="Resend the verification email to the signed-in account",
)
def resend_verification(
    db: DbSession, current_user: CurrentUser
) -> VerificationStatusResponse:
    """Issue a fresh one-time link and email it; enforces the resend cooldown."""
    if current_user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "already_verified",
                "message": "This email address is already verified.",
            },
        )

    retry_after = resend_cooldown_remaining(db, current_user)
    if retry_after > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "resend_cooldown",
                "message": "Please wait before requesting another verification email.",
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )

    if not settings.email_delivery_configured:
        logger.warning(
            "Resend requested for %s but email delivery is not configured.",
            current_user.email,
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "email_delivery_not_configured",
                "message": "Email delivery is not configured on this server yet.",
            },
        )

    raw_token, _token = issue_verification_token(db, current_user)
    db.commit()
    try:
        send_verification_email(current_user, raw_token)
    except EmailDeliveryError:
        logger.exception(
            "Could not resend the verification email to %s.", current_user.email
        )
        # Do not consume the cooldown when nothing was actually sent.
        revoke_verification_tokens(db, current_user.id)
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

    return VerificationStatusResponse(
        email=current_user.email,
        email_verified=False,
        verification_required=True,
        email_delivery_configured=True,
        active_email_provider=settings.active_email_provider,
        resend_after_seconds=resend_cooldown_remaining(db, current_user),
    )


@router.post(
    "/verify-email",
    response_model=AuthResponse,
    summary="Verify an email address using the token from the emailed link",
)
def verify_email(payload: VerifyEmailRequest, db: DbSession) -> AuthResponse:
    """Consume a valid one-time token and mark the account verified.

    Re-opening a link that already verified the account is treated as success
    (idempotent), so mail scanners and StrictMode double-effects are harmless.
    """
    token_hash = hash_verification_token(payload.token.strip())
    token = db.scalar(
        select(EmailVerificationToken).where(
            EmailVerificationToken.token_hash == token_hash
        )
    )
    if token is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_token", "message": INVALID_TOKEN_MESSAGE},
        )

    user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_token", "message": INVALID_TOKEN_MESSAGE},
        )

    if not user.email_verified:
        if token.used_at is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "invalid_token", "message": INVALID_TOKEN_MESSAGE},
            )
        if as_utc(token.expires_at) <= utcnow():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "token_expired", "message": TOKEN_EXPIRED_MESSAGE},
            )
        now = utcnow()
        user.email_verified = True
        user.email_verified_at = now
        token.used_at = now
        db.commit()
        db.refresh(user)

    return _auth_response(db, user)
