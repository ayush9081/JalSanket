"""Family Circle contact email verification (Feature 2).

Circle contacts do not have JalSanket accounts. Before a contact can receive
automatic rainfall alerts or Test Alert emails, the owner must add their email
and the contact must open the one-time verification link sent to that address.
Only a SHA-256 hash of the token is stored on the circle member row.
"""

from __future__ import annotations

import html
import math
from urllib.parse import quote

from app.config import settings
from app.models.circle import CircleMember
from app.models.user import User
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    EmailNotConfiguredError,
    deliver_email,
    get_email_sender,
)
from app.services.email_verification import (
    as_utc,
    generate_verification_token,
    utcnow,
)

__all__ = [
    "EmailDeliveryError",
    "EmailNotConfiguredError",
    "build_circle_verification_email",
    "build_circle_verification_url",
    "generate_circle_verification_token",
    "send_circle_verification_email",
    "verification_cooldown_remaining",
]


def build_circle_verification_url(raw_token: str) -> str:
    base = settings.frontend_url.rstrip("/")
    return f"{base}/verify-circle-email?token={quote(raw_token, safe='')}"


def generate_circle_verification_token() -> tuple[str, str]:
    """Return ``(raw_token, token_hash)``; only the hash is persisted."""
    return generate_verification_token()


def verification_cooldown_remaining(member: CircleMember) -> int:
    """Whole seconds until another circle verification email may be sent."""
    sent_at = member.email_verification_sent_at
    if sent_at is None:
        return 0
    window = max(0, int(settings.email_verification_resend_cooldown_seconds))
    elapsed = (utcnow() - as_utc(sent_at)).total_seconds()
    remaining = window - elapsed
    if remaining <= 0:
        return 0
    return int(math.ceil(remaining))


_COPY: dict[str, dict[str, object]] = {
    "en": {
        "lang": "en",
        "subject": "Verify your email for {owner}'s JalSanket Family Circle",
        "heading": "Verify your email for the Family Safety Circle",
        "greeting": "Hi {name},",
        "intro": (
            "{owner} added you to their private Family Safety Circle in "
            "JalSanket. Verify this email address if you agree to receive High "
            "or Critical rainfall alert emails and manual Test Alert emails "
            "from JalSanket for their selected area. Verifying does not create "
            "an account and does not share your details with anyone else."
        ),
        "cta": "Verify my email",
        "fallback": (
            "If the button doesn't work, copy and paste this link into your browser:"
        ),
        "expiry": (
            "This link expires in {expiry}. If you were not expecting this, you "
            "can safely ignore this email — no alert emails will be sent to you "
            "unless you verify."
        ),
        "footer": (
            "JalSanket · Community flood awareness prototype · "
            "This is an automated message, please do not reply."
        ),
    },
    "hi": {
        "lang": "hi",
        "subject": "{owner} के JalSanket परिवार सर्कल के लिए अपना ईमेल सत्यापित करें",
        "heading": "परिवार सुरक्षा सर्कल के लिए अपना ईमेल सत्यापित करें",
        "greeting": "नमस्ते {name},",
        "intro": (
            "{owner} ने आपको JalSanket में अपने निजी परिवार सुरक्षा सर्कल में "
            "जोड़ा है। यदि आप उनके चुने हुए क्षेत्र के लिए JalSanket से उच्च या "
            "गंभीर वर्षा अलर्ट ईमेल और मैनुअल परीक्षण अलर्ट ईमेल प्राप्त करने "
            "के लिए सहमत हैं, तो इस ईमेल पते को सत्यापित करें। सत्यापन से कोई "
            "खाता नहीं बनता और आपका विवरण किसी और के साथ साझा नहीं होता।"
        ),
        "cta": "मेरा ईमेल सत्यापित करें",
        "fallback": (
            "यदि बटन काम न करे, तो इस लिंक को कॉपी करके अपने ब्राउज़र में खोलें:"
        ),
        "expiry": (
            "यह लिंक {expiry} में समाप्त हो जाएगा। यदि आपको इसकी अपेक्षा नहीं थी, "
            "तो इस ईमेल को अनदेखा करें — सत्यापित किए बिना आपको कोई अलर्ट ईमेल "
            "नहीं भेजा जाएगा।"
        ),
        "footer": (
            "जलसंकेत · सामुदायिक बाढ़ जागरूकता प्रोटोटाइप · "
            "यह एक स्वचालित संदेश है, कृपया उत्तर न दें।"
        ),
    },
}


def _expiry_text(minutes: int, language: str) -> str:
    if minutes >= 60 and minutes % 60 == 0:
        hours = minutes // 60
        return f"{hours} घंटे" if language == "hi" else f"{hours} hours"
    return f"{minutes} मिनट" if language == "hi" else f"{minutes} minutes"


def build_circle_verification_email(
    member: CircleMember,
    owner: User,
    raw_token: str,
) -> EmailContent:
    """Render the circle-contact verification email in the owner's language."""
    language = "hi" if (owner.preferred_language or "en").lower() == "hi" else "en"
    copy = _COPY[language]
    verify_url = build_circle_verification_url(raw_token)
    minutes = max(1, int(settings.circle_email_verification_expire_minutes))
    expiry_text = _expiry_text(minutes, language)

    owner_name = owner.name
    member_name = member.name or "there"
    subject = str(copy["subject"]).format(owner=owner_name)
    heading = str(copy["heading"])
    greeting = str(copy["greeting"]).format(name=member_name)
    intro = str(copy["intro"]).format(owner=owner_name)
    expiry = str(copy["expiry"]).format(expiry=expiry_text)
    fallback = str(copy["fallback"])
    cta = str(copy["cta"])
    footer = str(copy["footer"])

    safe_name = html.escape(member_name)
    safe_owner = html.escape(owner_name)
    safe_url_attr = html.escape(verify_url, quote=True)
    safe_url_text = html.escape(verify_url)
    html_greeting = str(copy["greeting"]).format(name=f"<strong>{safe_name}</strong>")
    html_intro = html.escape(str(copy["intro"]).format(owner=f"<strong>{safe_owner}</strong>"))

    html_body = f"""<!DOCTYPE html>
<html lang="{copy['lang']}">
  <body style="margin:0;padding:0;background-color:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#141816;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f4ef;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e0d6;border-radius:18px;padding:32px;">
            <tr><td style="font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#1f6a4d;">JalSanket</td></tr>
            <tr><td style="padding-top:18px;font-size:22px;font-weight:700;line-height:1.3;color:#141816;">{html.escape(heading)}</td></tr>
            <tr><td style="padding-top:14px;font-size:15px;line-height:1.65;color:#3b423f;">{html_greeting}<br>{html_intro}</td></tr>
            <tr><td style="padding:24px 0 8px;"><a href="{safe_url_attr}" style="display:inline-block;background-color:#1f6a4d;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:12px;">{html.escape(cta)}</a></td></tr>
            <tr><td style="padding-top:14px;font-size:13px;line-height:1.6;color:#5b625f;">{html.escape(fallback)}<br><a href="{safe_url_attr}" style="color:#1f6a4d;word-break:break-all;">{safe_url_text}</a></td></tr>
            <tr><td style="padding-top:14px;font-size:13px;line-height:1.6;color:#5b625f;">{html.escape(expiry)}</td></tr>
            <tr><td style="padding-top:24px;border-top:1px solid #e4e0d6;font-size:11px;line-height:1.6;color:#6b716e;">{html.escape(footer)}</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""

    # Plain text uses plain names (no HTML tags).
    plain_intro = str(copy["intro"]).format(owner=owner_name)
    text_body = "\n".join(
        [
            "JalSanket",
            "",
            heading,
            "",
            greeting,
            "",
            plain_intro,
            "",
            f"{cta}: {verify_url}",
            "",
            expiry,
            "",
            "—",
            footer,
        ]
    )

    return EmailContent(
        to=member.email or "",
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def send_circle_verification_email(
    member: CircleMember,
    owner: User,
    raw_token: str,
) -> None:
    """Send the verification email or raise a configuration/delivery error."""
    sender = get_email_sender()
    if sender is None:
        raise EmailNotConfiguredError("Email delivery is not configured.")
    deliver_email(sender, build_circle_verification_email(member, owner, raw_token))
