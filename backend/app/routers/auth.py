"""Authentication endpoints: register, login, verification, password reset."""

import logging
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal, get_db
from app.models.email_verification import EmailVerificationToken
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LanguageUpdateRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    UserResponse,
    VerificationStatusResponse,
    VerifyEmailOtpRequest,
    VerifyEmailRequest,
)
from app.services.email import EmailDeliveryError, EmailNotConfiguredError
from app.services.email_verification import (
    as_utc,
    hash_verification_otp,
    hash_verification_token,
    is_otp_locked,
    issue_verification_otp,
    register_failed_otp_attempt,
    resend_cooldown_remaining,
    reset_otp_attempts,
    revoke_verification_tokens,
    send_verification_email,
    utcnow,
)
from app.services.password_reset import (
    hash_password_reset_otp,
    is_password_reset_locked,
    issue_password_reset_otp,
    password_reset_cooldown_remaining,
    register_failed_password_reset_attempt,
    reset_password_reset_attempts,
    revoke_password_reset_tokens,
    send_password_reset_email,
)
from app.utils.security import (
    create_access_token,
    get_current_user,
    hash_password,
    upgrade_password_hash_if_needed,
    verify_password_or_dummy,
)

logger = logging.getLogger("jalsanket.auth")

router = APIRouter(prefix="/auth", tags=["Authentication"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]

INVALID_TOKEN_MESSAGE = "This verification link is invalid or has already been used."
TOKEN_EXPIRED_MESSAGE = "This verification link has expired. Log in to request a new one."
INVALID_OTP_MESSAGE = (
    "This verification code is incorrect or has expired. "
    "Request a new code and try again."
)
OTP_EXPIRED_MESSAGE = (
    "This verification code has expired. Request a new code and try again."
)
TOO_MANY_OTP_ATTEMPTS_MESSAGE = (
    "Too many incorrect attempts. Request a new verification code and try again."
)
FORGOT_PASSWORD_SUCCESS_MESSAGE = (
    "If an account exists for that email, we’ve sent a 6-digit password reset code. "
    "Check your inbox and spam folder."
)
INVALID_RESET_OTP_MESSAGE = (
    "This password reset code is incorrect or has expired. "
    "Request a new code and try again."
)
RESET_OTP_EXPIRED_MESSAGE = (
    "This password reset code has expired. Request a new code and try again."
)
TOO_MANY_RESET_OTP_ATTEMPTS_MESSAGE = (
    "Too many incorrect attempts. Request a new password reset code and try again."
)


def _find_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def _auth_response(
    db: Session,
    user: User,
    *,
    email_sent: bool = False,
    pending_registration_resumed: bool = False,
) -> AuthResponse:
    """Build the session response plus the account's verification state."""
    unverified = not user.email_verified
    return AuthResponse(
        access_token=create_access_token(
            user.id, token_version=user.token_version or 0
        ),
        token_type="bearer",
        user=UserResponse.model_validate(user),
        verification_required=unverified,
        email_delivery_configured=settings.email_delivery_configured,
        resend_after_seconds=resend_cooldown_remaining(db, user) if unverified else 0,
        verification_email_sent=email_sent,
        pending_registration_resumed=pending_registration_resumed,
    )


def _log_unconfigured_verification(user: User) -> None:
    """Operator hint when no email provider is configured (never logs codes).

    Verification OTPs are one-time secrets, so they are never written to logs
    or returned by the API in any environment.
    """
    logger.warning(
        "Email delivery is not configured; verification code for %s was not sent. "
        "Configure RESEND_API_KEY or SMTP_* in backend/.env.",
        user.email,
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a community user account",
)
def register(
    payload: RegisterRequest, db: DbSession, response: Response
) -> AuthResponse:
    """Register a standard 'user' account and send a verification email.

    The role is always forced to ``user``; admin accounts are provisioned only
    through the seed script or trusted server-side tools. The returned session
    token lets the new account manage its verification state (status/resend),
    while every protected module stays locked until the email is verified.

    Re-submitting the sign-up form for an email that is still **unverified**
    resumes the pending sign-up instead of failing with 409: the pending
    name/phone/password/language are refreshed, any older code is invalidated,
    and a fresh 6-digit OTP is emailed. Only accounts that are already
    **verified** get the 409 "account already exists" response. Because the
    address is unverified this cannot take over a verified account, and only
    someone who can read the mailbox can finish verification with the OTP.
    """
    email = payload.email.lower()
    existing = _find_user_by_email(db, email)
    resumed = existing is not None
    if existing is not None:
        if existing.email_verified:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        # Resume the unfinished sign-up with the freshly submitted details.
        user = existing
        user.name = payload.name
        user.phone = payload.phone
        user.password_hash = hash_password(payload.password)
        user.preferred_language = payload.preferred_language
        # The sign-up form was re-submitted, so return 200 (updated pending
        # account) rather than 201 (newly created account).
        response.status_code = status.HTTP_200_OK
    else:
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
        raw_otp, _token = issue_verification_otp(db, user)
        db.commit()
    except IntegrityError:
        # Handles the race where two requests register the same email at once.
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from None

    db.refresh(user)

    # Email delivery must never fail account creation: the account is saved
    # first, and a slow/unreachable/unconfigured provider is reported honestly
    # via verification_email_sent=False so the app can offer a resend later.
    email_sent = False
    if settings.email_delivery_configured:
        try:
            send_verification_email(user, raw_otp)
            email_sent = True
        except EmailNotConfiguredError:
            logger.warning(
                "Email delivery became unavailable while registering %s.", user.email
            )
            _discard_undelivered_token(db, user.id)
        except EmailDeliveryError as exc:
            logger.warning(
                "Could not send the verification code to %s (%s): %s",
                user.email,
                exc.kind,
                exc,
            )
            _discard_undelivered_token(db, user.id)
        except Exception:  # pragma: no cover - defensive boundary
            logger.exception(
                "Unexpected error while sending the verification code to %s.",
                user.email,
            )
            _discard_undelivered_token(db, user.id)
    else:
        _log_unconfigured_verification(user)
        # No token was delivered, so do not leave one behind (it would
        # otherwise start the resend cooldown for an email nobody received).
        _discard_undelivered_token(db, user.id)

    return _auth_response(
        db, user, email_sent=email_sent, pending_registration_resumed=resumed
    )


def _discard_undelivered_token(db: Session, user_id: int) -> None:
    """Revoke an undelivered verification token so the user can retry at once."""
    revoke_verification_tokens(db, user_id)
    db.commit()


def _send_login_verification_code(db: Session, user: User) -> bool:
    """Issue and email a fresh OTP for an unverified login attempt.

    Respects the per-account resend cooldown and email configuration. Returns
    True only when a new code was actually accepted by the email transport;
    any undelivered code is revoked immediately.
    """
    if not settings.email_delivery_configured:
        return False
    if resend_cooldown_remaining(db, user) > 0:
        return False

    raw_otp, _token = issue_verification_otp(db, user)
    db.commit()
    try:
        send_verification_email(user, raw_otp)
        return True
    except EmailNotConfiguredError:
        logger.warning(
            "Email delivery became unavailable while sending a login code to %s.",
            user.email,
        )
    except EmailDeliveryError as exc:
        logger.warning(
            "Could not send the login verification code to %s (%s): %s",
            user.email,
            exc.kind,
            exc,
        )
    except Exception:  # pragma: no cover - defensive boundary
        logger.exception(
            "Unexpected error while sending a login verification code to %s.",
            user.email,
        )
    _discard_undelivered_token(db, user.id)
    return False


@router.post(
    "/login",
    response_model=AuthResponse,
    summary="Log in with email and password",
)
def login(payload: LoginRequest, db: DbSession) -> AuthResponse:
    """Verify credentials and issue a session only for verified accounts.

    A correct password for an unverified account is not a login: the API
    returns ``403 email_not_verified`` (never an access token), sends a fresh
    6-digit code when the resend cooldown allows it, and the UI routes the
    person to the OTP screen to finish verification.
    """
    user = _find_user_by_email(db, payload.email)
    # Always perform one password verification (even for unknown emails) so the
    # response time does not reveal whether an account exists.
    valid = verify_password_or_dummy(
        payload.password, user.password_hash if user is not None else None
    )
    if user is None or not valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    # Transparently upgrade legacy bcrypt hashes to argon2id on successful login.
    upgrade_password_hash_if_needed(db, user, payload.password)

    if not user.email_verified:
        email_sent = _send_login_verification_code(db, user)
        resend_after = resend_cooldown_remaining(db, user)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "email_not_verified",
                "message": (
                    "Please verify your email address before logging in. "
                    "Enter the 6-digit code sent to your inbox."
                ),
                "email": user.email,
                "verification_required": True,
                "email_delivery_configured": settings.email_delivery_configured,
                "verification_email_sent": email_sent,
                "resend_after_seconds": resend_after,
            },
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
    """Issue a fresh 6-digit OTP and email it; enforces the resend cooldown."""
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
                "message": "Please wait before requesting another verification code.",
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

    raw_otp, _token = issue_verification_otp(db, current_user)
    db.commit()
    try:
        send_verification_email(current_user, raw_otp)
    except EmailNotConfiguredError:
        # Do not consume the cooldown when nothing was actually sent.
        revoke_verification_tokens(db, current_user.id)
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
            "Could not resend the verification code to %s (%s): %s",
            current_user.email,
            exc.kind,
            exc,
        )
        # Do not consume the cooldown when nothing was actually sent.
        revoke_verification_tokens(db, current_user.id)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "email_delivery_failed",
                "message": (
                    "We couldn't send the verification code right now. "
                    "Please try again in a moment."
                ),
            },
        ) from None
    except Exception:  # pragma: no cover - defensive boundary
        logger.exception(
            "Unexpected error while resending the verification code to %s.",
            current_user.email,
        )
        revoke_verification_tokens(db, current_user.id)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "code": "email_delivery_failed",
                "message": (
                    "We couldn't send the verification code right now. "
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
    "/verify-email-otp",
    response_model=AuthResponse,
    summary="Verify an email address using the emailed 6-digit code",
)
def verify_email_otp(payload: VerifyEmailOtpRequest, db: DbSession) -> AuthResponse:
    """Consume a valid 6-digit OTP and mark the account verified.

    The code is hashed with HMAC-SHA256 bound to the account id; only that
    digest is stored. Wrong guesses are capped per issued code, and the route
    is also rate-limited per client IP by the middleware.
    """
    user = _find_user_by_email(db, payload.email)
    if user is None:
        # Equalise work for unknown accounts and never reveal whether the
        # email exists.
        hash_verification_otp(payload.otp, 0)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_OTP_MESSAGE},
        )

    # Verification codes are strictly single-use. Once the account is
    # verified, no previously issued code can ever mint another session.
    if user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_OTP_MESSAGE},
        )

    if is_otp_locked(user.id):
        retry_after = max(1, resend_cooldown_remaining(db, user))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "too_many_attempts",
                "message": TOO_MANY_OTP_ATTEMPTS_MESSAGE,
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )

    otp_hash = hash_verification_otp(payload.otp, user.id)
    token = db.scalar(
        select(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.token_hash == otp_hash,
        )
    )
    if token is None:
        remaining = register_failed_otp_attempt(user.id)
        if remaining <= 0:
            retry_after = max(1, resend_cooldown_remaining(db, user))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "code": "too_many_attempts",
                    "message": TOO_MANY_OTP_ATTEMPTS_MESSAGE,
                    "retry_after_seconds": retry_after,
                },
                headers={"Retry-After": str(retry_after)},
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_OTP_MESSAGE},
        )

    if token.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_OTP_MESSAGE},
        )
    if as_utc(token.expires_at) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "otp_expired", "message": OTP_EXPIRED_MESSAGE},
        )

    # Consume the code atomically before marking the account verified. The
    # conditional DELETE is the single-use gate: a concurrent request that
    # loses the race sees rowcount 0 and cannot mint a second session.
    consumed = db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.id == token.id,
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
    )
    if consumed.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_OTP_MESSAGE},
        )

    now = utcnow()
    user.email_verified = True
    user.email_verified_at = now
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id
        )
    )
    db.commit()
    db.refresh(user)
    reset_otp_attempts(user.id)
    return _auth_response(db, user)


@router.post(
    "/forgot-password",
    response_model=ForgotPasswordResponse,
    summary="Email a 6-digit password reset code",
)
def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: DbSession,
) -> ForgotPasswordResponse:
    """Issue a fresh 6-digit reset code for an existing account.

    The HTTP response is **always** the same generic success message, whether
    the email belongs to an account or not, whether a resend was inside the
    cooldown window, and whether delivery succeeded. Actual SMTP/Resend delivery
    runs as a background task so a known address does not respond noticeably
    slower than an unknown one (no timing clue either). That prevents account
    enumeration and turns the endpoint into a dead end for mailbox probing.

    A code is generated, stored (as a keyed hash) and queued for email only when
    all of these hold: the account exists, its reset cooldown has elapsed, and
    email delivery is configured. A failed/undelivered send is revoked by the
    background task immediately so it never consumes the cooldown.
    """
    generic = ForgotPasswordResponse(
        message=FORGOT_PASSWORD_SUCCESS_MESSAGE,
        resend_after_seconds=max(
            0, int(settings.password_reset_resend_cooldown_seconds)
        ),
    )

    user = _find_user_by_email(db, payload.email)
    if user is None:
        # Equalise the small hashing cost for unknown accounts.
        hash_password_reset_otp("000000", 0)
        return generic

    if password_reset_cooldown_remaining(db, user.id) > 0:
        # Silently drop resends inside the cooldown so the response cannot be
        # used to probe for accounts or to flood a mailbox.
        return generic

    if not settings.email_delivery_configured:
        logger.warning(
            "Password reset requested for %s but email delivery is not configured.",
            user.email,
        )
        return generic

    raw_otp, _token = issue_password_reset_otp(db, user)
    db.commit()
    background_tasks.add_task(
        _deliver_password_reset_email,
        user.id,
        raw_otp,
        payload.preferred_language,
    )
    return generic


def _discard_password_reset_token(db: Session, user_id: int) -> None:
    """Revoke an undelivered reset code so the user can retry immediately."""
    revoke_password_reset_tokens(db, user_id)
    db.commit()


def _deliver_password_reset_email(
    user_id: int, raw_otp: str, language: str | None
) -> None:
    """Background delivery for a reset code; revoke on any failure.

    Opens its own database session because the request session is already
    closed by the time the response has been sent. The raw code lives only in
    memory between issuing the token and handing it to the email transport and
    is never logged.
    """
    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        if user is None:
            return
        try:
            send_password_reset_email(user, raw_otp, language=language)
        except EmailNotConfiguredError:
            logger.warning(
                "Email delivery became unavailable while sending a password reset "
                "code to %s.",
                user.email,
            )
            _discard_password_reset_token(db, user_id)
        except EmailDeliveryError as exc:
            logger.warning(
                "Could not send the password reset code to %s (%s): %s",
                user.email,
                exc.kind,
                exc,
            )
            _discard_password_reset_token(db, user_id)
        except Exception:  # pragma: no cover - defensive boundary
            logger.exception(
                "Unexpected error while sending a password reset code to %s.",
                user.email,
            )
            _discard_password_reset_token(db, user_id)
    finally:
        db.close()


@router.post(
    "/reset-password",
    response_model=ResetPasswordResponse,
    summary="Reset a password using the emailed 6-digit code",
)
def reset_password(
    payload: ResetPasswordRequest, db: DbSession
) -> ResetPasswordResponse:
    """Consume a valid reset OTP, change the password and revoke old sessions.

    Wrong, unknown-account, expired and already-used codes return the same
    shape as the email-verification OTP route. Wrong guesses are capped per
    issued code; once locked, even the correct code is refused until a new code
    is requested. On success all reset codes and outstanding email-verification
    codes for the account are deleted, and ``token_version`` is bumped so every
    JWT issued before the reset is rejected immediately.
    """
    user = _find_user_by_email(db, payload.email)
    if user is None:
        # Equalise work and never reveal whether the address exists.
        hash_password_reset_otp(payload.otp, 0)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_RESET_OTP_MESSAGE},
        )

    if is_password_reset_locked(user.id):
        retry_after = max(1, password_reset_cooldown_remaining(db, user.id))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "too_many_attempts",
                "message": TOO_MANY_RESET_OTP_ATTEMPTS_MESSAGE,
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )

    otp_hash = hash_password_reset_otp(payload.otp, user.id)
    token = db.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.token_hash == otp_hash,
        )
    )
    if token is None:
        remaining = register_failed_password_reset_attempt(user.id)
        if remaining <= 0:
            retry_after = max(1, password_reset_cooldown_remaining(db, user.id))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "code": "too_many_attempts",
                    "message": TOO_MANY_RESET_OTP_ATTEMPTS_MESSAGE,
                    "retry_after_seconds": retry_after,
                },
                headers={"Retry-After": str(retry_after)},
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_RESET_OTP_MESSAGE},
        )

    if token.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_RESET_OTP_MESSAGE},
        )
    if as_utc(token.expires_at) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "otp_expired", "message": RESET_OTP_EXPIRED_MESSAGE},
        )

    # Consume the reset code atomically so two concurrent requests cannot both
    # succeed with the same OTP.
    consumed = db.execute(
        delete(PasswordResetToken).where(
            PasswordResetToken.id == token.id,
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
    )
    if consumed.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_otp", "message": INVALID_RESET_OTP_MESSAGE},
        )

    # Success: rotate the password, bump the token version (revokes every
    # previously issued JWT) and invalidate every outstanding reset and
    # email-verification code for the account.
    user.password_hash = hash_password(payload.new_password)
    user.token_version = int(user.token_version or 0) + 1
    db.execute(
        delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id)
    )
    revoke_verification_tokens(db, user.id)
    db.commit()
    reset_password_reset_attempts(user.id)
    return ResetPasswordResponse(
        message=(
            "Your password has been reset. "
            "You can now log in with your new password."
        )
    )


@router.post(
    "/verify-email",
    response_model=AuthResponse,
    summary="Legacy: verify an email address using a link token",
)
def verify_email(payload: VerifyEmailRequest, db: DbSession) -> AuthResponse:
    """Consume a valid single-use link token and mark the account verified.

    The token is deleted on first use, so replaying an old link (including
    after the account is already verified) is rejected rather than minting a
    fresh session.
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

    if user.email_verified or token.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_token", "message": INVALID_TOKEN_MESSAGE},
        )
    if as_utc(token.expires_at) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "token_expired", "message": TOKEN_EXPIRED_MESSAGE},
        )

    consumed = db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.id == token.id,
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
    )
    if consumed.rowcount != 1:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_token", "message": INVALID_TOKEN_MESSAGE},
        )

    now = utcnow()
    user.email_verified = True
    user.email_verified_at = now
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id
        )
    )
    db.commit()
    db.refresh(user)
    reset_otp_attempts(user.id)
    return _auth_response(db, user)
