"""Email verification tokens and bilingual verification emails."""

from __future__ import annotations

import hashlib
import html
import logging
import math
import secrets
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
    get_email_sender,
)

logger = logging.getLogger("jalsanket.email")

# 256 bits of entropy -> 43-character URL-safe token.
TOKEN_BYTES = 32


class EmailNotConfiguredError(RuntimeError):
    """Raised when no email transport is configured on this server."""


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


def build_verification_url(raw_token: str) -> str:
    base = settings.frontend_url.rstrip("/")
    return f"{base}/verify-email?token={quote(raw_token, safe='')}"


def issue_verification_token(
    db: Session, user: User
) -> tuple[str, EmailVerificationToken]:
    """Create a fresh token for ``user`` and invalidate older links."""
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
    return raw_token, token


def revoke_verification_tokens(db: Session, user_id: int) -> None:
    """Delete every outstanding verification token for a user."""
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user_id
        )
    )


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
# Bilingual verification email copy
# ---------------------------------------------------------------------------
_EMAIL_COPY: dict[str, dict[str, str]] = {
    "en": {
        "lang": "en",
        "subject": "Verify your email for JalSanket",
        "heading": "Verify your email address",
        "greeting": "Hi {name},",
        "intro": (
            "Thanks for creating a JalSanket account. Please confirm this email "
            "address to activate your account and unlock your dashboard, flood "
            "maps, alerts and family circle."
        ),
        "cta": "Verify my email",
        "fallback": (
            "If the button doesn’t work, copy and paste this link into your browser:"
        ),
        "expiry": (
            "This link expires in {minutes} minutes. If you didn’t create this "
            "account, you can safely ignore this email."
        ),
        "footer": (
            "JalSanket · Community flood awareness prototype · "
            "This is an automated message, please do not reply."
        ),
    },
    "hi": {
        "lang": "hi",
        "subject": "अपना JalSanket ईमेल सत्यापित करें",
        "heading": "अपना ईमेल पता सत्यापित करें",
        "greeting": "नमस्ते {name},",
        "intro": (
            "JalSanket खाता बनाने के लिए धन्यवाद। अपना खाता सक्रिय करने और "
            "डैशबोर्ड, बाढ़ के नक्शे, अलर्ट व फ़ैमिली सर्कल तक पहुँचने के लिए "
            "इस ईमेल पते की पुष्टि करें।"
        ),
        "cta": "मेरा ईमेल सत्यापित करें",
        "fallback": (
            "यदि बटन काम न करे, तो इस लिंक को कॉपी करके अपने ब्राउज़र में खोलें:"
        ),
        "expiry": (
            "यह लिंक {minutes} मिनट में समाप्त हो जाएगा। यदि आपने यह खाता नहीं "
            "बनाया है, तो इस ईमेल को अनदेखा करें।"
        ),
        "footer": (
            "JalSanket · सामुदायिक बाढ़ जागरूकता प्रोटोटाइप · "
            "यह एक स्वचालित संदेश है, कृपया उत्तर न दें।"
        ),
    },
}


def build_verification_email(user: User, raw_token: str) -> EmailContent:
    """Render the verification email in the user's preferred language."""
    language = "hi" if (user.preferred_language or "en").lower() == "hi" else "en"
    copy = _EMAIL_COPY[language]
    verify_url = build_verification_url(raw_token)
    minutes = settings.email_verification_expire_minutes

    safe_name = html.escape(user.name)
    safe_url_attr = html.escape(verify_url, quote=True)
    safe_url_text = html.escape(verify_url)

    greeting = copy["greeting"].format(name=user.name)
    intro = copy["intro"]
    expiry = copy["expiry"].format(minutes=minutes)
    footer = copy["footer"]

    html_greeting = copy["greeting"].format(name=f"<strong>{safe_name}</strong>")
    html_body = f"""<!DOCTYPE html>
<html lang="{copy['lang']}">
  <body style="margin:0;padding:0;background-color:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#141816;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f4ef;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e0d6;border-radius:18px;padding:32px;">
            <tr><td style="font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#1f6a4d;">JalSanket</td></tr>
            <tr><td style="padding-top:18px;font-size:22px;font-weight:700;line-height:1.3;color:#141816;">{html.escape(copy['heading'])}</td></tr>
            <tr><td style="padding-top:14px;font-size:15px;line-height:1.65;color:#3b423f;">{html_greeting}<br>{html.escape(intro)}</td></tr>
            <tr><td style="padding:24px 0 8px;"><a href="{safe_url_attr}" style="display:inline-block;background-color:#1f6a4d;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:12px;">{html.escape(copy['cta'])}</a></td></tr>
            <tr><td style="padding-top:14px;font-size:13px;line-height:1.6;color:#5b625f;">{html.escape(copy['fallback'])}<br><a href="{safe_url_attr}" style="color:#1f6a4d;word-break:break-all;">{safe_url_text}</a></td></tr>
            <tr><td style="padding-top:14px;font-size:13px;line-height:1.6;color:#5b625f;">{html.escape(expiry)}</td></tr>
            <tr><td style="padding-top:24px;border-top:1px solid #e4e0d6;font-size:11px;line-height:1.6;color:#6b716e;">{html.escape(footer)}</td></tr>
          </table>
        </td>
      </tr>
    </table>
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
            f"{copy['cta']}: {verify_url}",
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


def send_verification_email(user: User, raw_token: str) -> None:
    """Send the verification email or raise a delivery/configuration error."""
    sender = get_email_sender()
    if sender is None:
        raise EmailNotConfiguredError("Email delivery is not configured.")
    sender.send(build_verification_email(user, raw_token))


__all__ = [
    "EmailDeliveryError",
    "EmailNotConfiguredError",
    "as_utc",
    "build_verification_email",
    "build_verification_url",
    "generate_verification_token",
    "hash_verification_token",
    "issue_verification_token",
    "resend_cooldown_remaining",
    "revoke_verification_tokens",
    "send_verification_email",
    "utcnow",
]
