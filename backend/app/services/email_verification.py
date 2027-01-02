"""Email verification tokens and bilingual verification emails."""

from __future__ import annotations

import hashlib
import hmac
import html
import logging
import math
import secrets
import threading
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.email_verification import EmailVerificationToken
from app.models.user import User
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    EmailNotConfiguredError,
    deliver_email,
    get_email_sender,
)

logger = logging.getLogger("jalsanket.email")

# 256 bits of entropy -> 43-character URL-safe token (legacy links / circle).
TOKEN_BYTES = 32

# 6-digit account email OTP (1,000,000 possibilities), keyed hash in the DB.
OTP_DIGITS = 6
_OTP_HASH_CONTEXT = "jalsanket-email-otp"

# Per-account wrong-code counter kept in memory so we do not need a schema
# migration on the live SQLite database. Reset whenever a new OTP is issued or
# the address is verified; IP-level throttling is handled by the middleware.
_otp_attempt_lock = threading.Lock()
_otp_failed_attempts: dict[int, int] = {}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    """Treat stored naive datetimes (SQLite drops tzinfo) as UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def hash_verification_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest stored in the database."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_verification_token() -> tuple[str, str]:
    """Return ``(raw_token, token_hash)``; only the hash is ever persisted."""
    raw_token = secrets.token_urlsafe(TOKEN_BYTES)
    return raw_token, hash_verification_token(raw_token)


def generate_verification_otp() -> str:
    """Return a cryptographically random 6-digit code (leading zeros kept)."""
    return f"{secrets.randbelow(10 ** OTP_DIGITS):0{OTP_DIGITS}d}"


def hash_verification_otp(raw_otp: str, user_id: int) -> str:
    """Keyed hash of an OTP bound to the account id.

    A plain SHA-256 of a 6-digit code would be trivial to brute-force from a
    database dump, and a bare hash would collide across accounts because the
    code space is small. HMAC-SHA256 with a server-derived key plus the user id
    keeps stored hashes non-reversible and unique per account.
    """
    key = hashlib.sha256(
        f"{_OTP_HASH_CONTEXT}:{settings.jwt_secret_key}".encode("utf-8")
    ).digest()
    message = f"{user_id}:{raw_otp}".encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


def reset_otp_attempts(user_id: int | None = None) -> None:
    """Clear failed OTP attempts for one account (or all accounts)."""
    with _otp_attempt_lock:
        if user_id is None:
            _otp_failed_attempts.clear()
        else:
            _otp_failed_attempts.pop(user_id, None)


def otp_attempts_remaining(user_id: int) -> int:
    """How many wrong guesses remain before a fresh OTP is required."""
    limit = max(1, int(settings.email_otp_max_attempts))
    with _otp_attempt_lock:
        used = _otp_failed_attempts.get(user_id, 0)
    return max(0, limit - used)


def is_otp_locked(user_id: int) -> bool:
    return otp_attempts_remaining(user_id) <= 0


def register_failed_otp_attempt(user_id: int) -> int:
    """Count one wrong OTP guess and return remaining attempts (0 = locked)."""
    limit = max(1, int(settings.email_otp_max_attempts))
    with _otp_attempt_lock:
        used = _otp_failed_attempts.get(user_id, 0) + 1
        _otp_failed_attempts[user_id] = used
        if len(_otp_failed_attempts) > 10_000:
            # Drop stale entries for arbitrary old ids (best-effort bound).
            for key in list(_otp_failed_attempts)[:5_000]:
                if key != user_id:
                    _otp_failed_attempts.pop(key, None)
    return max(0, limit - used)


def build_verification_url(raw_token: str) -> str:
    """Legacy Family Circle / old-link URL helper (account flow uses OTP)."""
    base = settings.frontend_url.rstrip("/")
    return f"{base}/verify-email?token={quote(raw_token, safe='')}"


def issue_verification_token(
    db: Session, user: User
) -> tuple[str, EmailVerificationToken]:
    """Create a fresh legacy token for ``user`` and invalidate older ones."""
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id
        )
    )
    raw_token, token_hash = generate_verification_token()
    now = utcnow()
    token = EmailVerificationToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=now
        + timedelta(minutes=settings.email_verification_expire_minutes),
        created_at=now,
    )
    db.add(token)
    db.flush()
    reset_otp_attempts(user.id)
    return raw_token, token


def issue_verification_otp(
    db: Session, user: User
) -> tuple[str, EmailVerificationToken]:
    """Create a fresh 6-digit OTP for ``user`` and invalidate older codes."""
    existing_hashes = set(
        db.scalars(
            select(EmailVerificationToken.token_hash).where(
                EmailVerificationToken.user_id == user.id
            )
        )
    )
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id
        )
    )
    raw_otp = generate_verification_otp()
    token_hash = hash_verification_otp(raw_otp, user.id)
    # Avoid handing back the exact same code as the code just replaced.
    for _ in range(10):
        if token_hash not in existing_hashes:
            break
        raw_otp = generate_verification_otp()
        token_hash = hash_verification_otp(raw_otp, user.id)
    now = utcnow()
    token = EmailVerificationToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=now
        + timedelta(minutes=settings.email_verification_expire_minutes),
        created_at=now,
    )
    db.add(token)
    db.flush()
    reset_otp_attempts(user.id)
    return raw_otp, token


def revoke_verification_tokens(db: Session, user_id: int) -> None:
    """Delete every outstanding verification token for a user."""
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user_id
        )
    )
    reset_otp_attempts(user_id)


def resend_cooldown_remaining(db: Session, user: User) -> int:
    """Whole seconds until another verification email may be sent (0 = now)."""
    latest_created = db.scalar(
        select(EmailVerificationToken.created_at)
        .where(EmailVerificationToken.user_id == user.id)
        .order_by(EmailVerificationToken.created_at.desc())
        .limit(1)
    )
    if latest_created is None:
        return 0
    elapsed = (utcnow() - as_utc(latest_created)).total_seconds()
    remaining = settings.email_verification_resend_cooldown_seconds - elapsed
    if remaining <= 0:
        return 0
    return int(math.ceil(remaining))


# ---------------------------------------------------------------------------
# Bilingual verification email copy (6-digit OTP)
# ---------------------------------------------------------------------------
_EMAIL_COPY: dict[str, dict[str, str]] = {
    "en": {
        "lang": "en",
        "subject": "Your JalSanket verification code",
        "heading": "Verify your email address",
        "greeting": "Hi {name},",
        "intro": (
            "Thanks for creating a JalSanket account. Enter the 6-digit "
            "verification code below to confirm this email address and unlock "
            "your dashboard, flood maps, alerts and family circle."
        ),
        "code_label": "Your verification code",
        "expiry": (
            "This code expires in {minutes} minutes and can be used once. If "
            "you didn’t create this account, you can safely ignore this email."
        ),
        "footer": (
            "JalSanket · Community flood awareness prototype · "
            "This is an automated message, please do not reply."
        ),
    },
    "hi": {
        "lang": "hi",
        "subject": "आपका JalSanket सत्यापन कोड",
        "heading": "अपना ईमेल पता सत्यापित करें",
        "greeting": "नमस्ते {name},",
        "intro": (
            "JalSanket खाता बनाने के लिए धन्यवाद। इस ईमेल पते की पुष्टि करने और "
            "डैशबोर्ड, बाढ़ के नक्शे, अलर्ट व फ़ैमिली सर्कल खोलने के लिए नीचे "
            "दिया गया 6 अंकों का सत्यापन कोड दर्ज करें।"
        ),
        "code_label": "आपका सत्यापन कोड",
        "expiry": (
            "यह कोड {minutes} मिनट में समाप्त हो जाएगा और केवल एक बार काम करेगा। "
            "यदि आपने यह खाता नहीं बनाया है, तो इस ईमेल को अनदेखा करें।"
        ),
        "footer": (
            "JalSanket · सामुदायिक बाढ़ जागरूकता प्रोटोटाइप · "
            "यह एक स्वचालित संदेश है, कृपया उत्तर न दें।"
        ),
    },
}


def build_verification_email(user: User, raw_otp: str) -> EmailContent:
    """Render the 6-digit OTP email in the user's preferred language."""
    language = "hi" if (user.preferred_language or "en").lower() == "hi" else "en"
    copy = _EMAIL_COPY[language]
    minutes = settings.email_verification_expire_minutes
    code = raw_otp.strip()

    safe_name = html.escape(user.name)
    safe_code = html.escape(code)

    greeting = copy["greeting"].format(name=user.name)
    intro = copy["intro"]
    expiry = copy["expiry"].format(minutes=minutes)
    footer = copy["footer"]
    code_label = copy["code_label"]

    html_greeting = copy["greeting"].format(name=f"<strong>{safe_name}</strong>")
    # Deliberately a small, plain, personal-looking HTML body (no table
    # layout, background colours, uppercase promo labels or heavy inline CSS).
    # The previous marketing-style template made Gmail classify the OTP mail
    # as bulk/promotional, so it never reached the Primary inbox even though
    # SMTP accepted it.
    html_body = f"""<!DOCTYPE html>
<html lang="{copy['lang']}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{html.escape(copy['subject'])}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#ffffff;color:#141816;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;">
    <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#1f6a4d;">JalSanket</p>
    <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#141816;">{html.escape(copy['heading'])}</h1>
    <p style="margin:0 0 12px;">{html_greeting}</p>
    <p style="margin:0 0 20px;">{html.escape(intro)}</p>
    <p style="margin:0 0 4px;color:#5b625f;">{html.escape(code_label)}</p>
    <p style="margin:0 0 20px;font-size:30px;font-weight:700;letter-spacing:0.18em;color:#141816;">{safe_code}</p>
    <p style="margin:0 0 20px;color:#5b625f;">{html.escape(expiry)}</p>
    <hr style="border:0;border-top:1px solid #e4e0d6;margin:24px 0 12px;">
    <p style="margin:0;font-size:12px;color:#6b716e;">{html.escape(footer)}</p>
  </body>
</html>"""

    text_body = "\n".join(
        [
            "JalSanket",
            "",
            copy["heading"],
            "",
            greeting,
            "",
            intro,
            "",
            f"{code_label}: {code}",
            "",
            expiry,
            "",
            "—",
            footer,
        ]
    )

    return EmailContent(
        to=user.email,
        subject=copy["subject"],
        text_body=text_body,
        html_body=html_body,
    )


def send_verification_email(user: User, raw_otp: str) -> None:
    """Send the OTP email or raise a delivery/configuration error."""
    sender = get_email_sender()
    if sender is None:
        raise EmailNotConfiguredError("Email delivery is not configured.")
    deliver_email(sender, build_verification_email(user, raw_otp))


__all__ = [
    "EmailDeliveryError",
    "EmailNotConfiguredError",
    "OTP_DIGITS",
    "as_utc",
    "build_verification_email",
    "build_verification_url",
    "generate_verification_otp",
    "generate_verification_token",
    "hash_verification_otp",
    "hash_verification_token",
    "is_otp_locked",
    "issue_verification_otp",
    "issue_verification_token",
    "otp_attempts_remaining",
    "register_failed_otp_attempt",
    "reset_otp_attempts",
    "resend_cooldown_remaining",
    "revoke_verification_tokens",
    "send_verification_email",
    "utcnow",
]
