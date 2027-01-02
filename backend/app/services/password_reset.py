"""Password-reset OTP lifecycle, attempt tracking and bilingual reset emails.

Security model (mirrors the email-verification OTP flow, but isolated from it):

* 6-digit cryptographically random code (leading zeros kept).
* Only a keyed HMAC-SHA256 hash bound to the account id is stored, in the
  dedicated ``password_reset_tokens`` table. Password-reset codes use a
  different HMAC context from email-verification codes, so one can never be
  replayed as the other.
* 10-minute expiry, 60-second resend cooldown, single active code per account.
* Wrong guesses are capped per issued code (default 5) in memory; when the cap
  is reached even the correct code is refused until a new code is requested.
* Raw codes are never logged and never returned by the API.
"""

from __future__ import annotations

import hashlib
import hmac
import html
import logging
import math
import threading
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    EmailNotConfiguredError,
    deliver_email,
    get_email_sender,
)
from app.services.email_verification import (
    OTP_DIGITS,
    as_utc,
    generate_verification_otp,
    utcnow,
)

logger = logging.getLogger("jalsanket.email")

_PASSWORD_RESET_HASH_CONTEXT = "jalsanket-password-reset-otp"

# Per-account wrong-code counter kept in memory so no column is needed on the
# live SQLite database. Reset whenever a new reset OTP is issued or consumed;
# IP-level throttling is handled by the rate-limit middleware.
_reset_attempt_lock = threading.Lock()
_reset_failed_attempts: dict[int, int] = {}


def generate_password_reset_otp() -> str:
    """Return a cryptographically random 6-digit code (leading zeros kept)."""
    return generate_verification_otp()


def hash_password_reset_otp(raw_otp: str, user_id: int) -> str:
    """Keyed hash of a password-reset OTP bound to the account id.

    A plain SHA-256 of a 6-digit code would be trivial to brute-force from a
    database dump, and a bare hash would collide across accounts because the
    code space is small. HMAC-SHA256 with a server-derived, purpose-specific
    key plus the user id keeps stored hashes non-reversible, unique per account
    and useless as an email-verification OTP.
    """
    key = hashlib.sha256(
        f"{_PASSWORD_RESET_HASH_CONTEXT}:{settings.jwt_secret_key}".encode("utf-8")
    ).digest()
    message = f"{user_id}:{raw_otp}".encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


def reset_password_reset_attempts(user_id: int | None = None) -> None:
    """Clear failed reset-code attempts for one account (or all accounts)."""
    with _reset_attempt_lock:
        if user_id is None:
            _reset_failed_attempts.clear()
        else:
            _reset_failed_attempts.pop(user_id, None)


def password_reset_attempts_remaining(user_id: int) -> int:
    """How many wrong guesses remain before a fresh reset code is required."""
    limit = max(1, int(settings.password_reset_max_attempts))
    with _reset_attempt_lock:
        used = _reset_failed_attempts.get(user_id, 0)
    return max(0, limit - used)


def is_password_reset_locked(user_id: int) -> bool:
    return password_reset_attempts_remaining(user_id) <= 0


def register_failed_password_reset_attempt(user_id: int) -> int:
    """Count one wrong reset-code guess; return remaining attempts (0=locked)."""
    limit = max(1, int(settings.password_reset_max_attempts))
    with _reset_attempt_lock:
        used = _reset_failed_attempts.get(user_id, 0) + 1
        _reset_failed_attempts[user_id] = used
        if len(_reset_failed_attempts) > 10_000:
            # Drop stale entries for arbitrary old ids (best-effort bound).
            for key in list(_reset_failed_attempts)[:5_000]:
                if key != user_id:
                    _reset_failed_attempts.pop(key, None)
    return max(0, limit - used)


def issue_password_reset_otp(
    db: Session, user: User
) -> tuple[str, PasswordResetToken]:
    """Create a fresh 6-digit reset code for ``user``; invalidate older ones."""
    existing_hashes = set(
        db.scalars(
            select(PasswordResetToken.token_hash).where(
                PasswordResetToken.user_id == user.id
            )
        )
    )
    db.execute(
        delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id)
    )
    raw_otp = generate_password_reset_otp()
    token_hash = hash_password_reset_otp(raw_otp, user.id)
    # Avoid handing back the exact same code as the code just replaced.
    for _ in range(10):
        if token_hash not in existing_hashes:
            break
        raw_otp = generate_password_reset_otp()
        token_hash = hash_password_reset_otp(raw_otp, user.id)
    now = utcnow()
    token = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=now
        + timedelta(minutes=settings.password_reset_expire_minutes),
        created_at=now,
    )
    db.add(token)
    db.flush()
    reset_password_reset_attempts(user.id)
    return raw_otp, token


def revoke_password_reset_tokens(db: Session, user_id: int) -> None:
    """Delete every outstanding password-reset code for a user."""
    db.execute(
        delete(PasswordResetToken).where(PasswordResetToken.user_id == user_id)
    )
    reset_password_reset_attempts(user_id)


def password_reset_cooldown_remaining(db: Session, user_id: int) -> int:
    """Whole seconds until another reset email may be sent (0 = now)."""
    latest_created = db.scalar(
        select(PasswordResetToken.created_at)
        .where(PasswordResetToken.user_id == user_id)
        .order_by(PasswordResetToken.created_at.desc())
        .limit(1)
    )
    if latest_created is None:
        return 0
    elapsed = (utcnow() - as_utc(latest_created)).total_seconds()
    remaining = settings.password_reset_resend_cooldown_seconds - elapsed
    if remaining <= 0:
        return 0
    return int(math.ceil(remaining))


# ---------------------------------------------------------------------------
# Bilingual password-reset email copy (6-digit OTP)
# ---------------------------------------------------------------------------
_RESET_EMAIL_COPY: dict[str, dict[str, str]] = {
    "en": {
        "lang": "en",
        "subject": "Your JalSanket password reset code",
        "heading": "Reset your JalSanket password",
        "greeting": "Hi {name},",
        "intro": (
            "We received a request to reset the password for your JalSanket "
            "account. Enter the 6-digit password reset code below to choose a "
            "new password."
        ),
        "code_label": "Your password reset code",
        "expiry": (
            "This code expires in {minutes} minutes and can be used once. If "
            "you didn’t request a password reset, you can safely ignore this "
            "email — your password will not change."
        ),
        "footer": (
            "JalSanket · Community flood awareness prototype · "
            "This is an automated message, please do not reply."
        ),
    },
    "hi": {
        "lang": "hi",
        "subject": "आपका JalSanket पासवर्ड रीसेट कोड",
        "heading": "अपना JalSanket पासवर्ड रीसेट करें",
        "greeting": "नमस्ते {name},",
        "intro": (
            "हमें आपके JalSanket खाते का पासवर्ड रीसेट करने का अनुरोध मिला है। "
            "नया पासवर्ड चुनने के लिए नीचे दिया गया 6 अंकों का पासवर्ड रीसेट "
            "कोड दर्ज करें।"
        ),
        "code_label": "आपका पासवर्ड रीसेट कोड",
        "expiry": (
            "यह कोड {minutes} मिनट में समाप्त हो जाएगा और केवल एक बार काम करेगा। "
            "यदि आपने पासवर्ड रीसेट का अनुरोध नहीं किया है, तो इस ईमेल को "
            "अनदेखा करें — आपका पासवर्ड नहीं बदलेगा।"
        ),
        "footer": (
            "JalSanket · सामुदायिक बाढ़ जागरूकता प्रोटोटाइप · "
            "यह एक स्वचालित संदेश है, कृपया उत्तर न दें।"
        ),
    },
}


def _resolve_language(user: User, language: str | None = None) -> str:
    if language in ("en", "hi"):
        return language
    return "hi" if (user.preferred_language or "en").lower() == "hi" else "en"


def build_password_reset_email(
    user: User, raw_otp: str, *, language: str | None = None
) -> EmailContent:
    """Render the 6-digit password-reset email in EN or HI.

    ``language`` overrides the account preference when the request came from a
    bilingual UI (e.g. an English-preference account using the Hindi screen).
    """
    copy = _RESET_EMAIL_COPY[_resolve_language(user, language)]
    minutes = settings.password_reset_expire_minutes
    code = raw_otp.strip()

    safe_name = html.escape(user.name)
    safe_code = html.escape(code)

    greeting = copy["greeting"].format(name=user.name)
    intro = copy["intro"]
    expiry = copy["expiry"].format(minutes=minutes)
    footer = copy["footer"]
    code_label = copy["code_label"]

    html_greeting = copy["greeting"].format(name=f"<strong>{safe_name}</strong>")
    # Same deliberately small, plain, personal-looking HTML body as the
    # verification OTP mail (no table layout, background colours, promo labels
    # or heavy inline CSS) so Gmail treats it as a transactional message.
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


def send_password_reset_email(
    user: User, raw_otp: str, *, language: str | None = None
) -> None:
    """Send the reset code email or raise a delivery/configuration error."""
    sender = get_email_sender()
    if sender is None:
        raise EmailNotConfiguredError("Email delivery is not configured.")
    deliver_email(sender, build_password_reset_email(user, raw_otp, language=language))


__all__ = [
    "EmailDeliveryError",
    "EmailNotConfiguredError",
    "OTP_DIGITS",
    "build_password_reset_email",
    "generate_password_reset_otp",
    "hash_password_reset_otp",
    "is_password_reset_locked",
    "issue_password_reset_otp",
    "password_reset_attempts_remaining",
    "password_reset_cooldown_remaining",
    "register_failed_password_reset_attempt",
    "reset_password_reset_attempts",
    "revoke_password_reset_tokens",
    "send_password_reset_email",
]
