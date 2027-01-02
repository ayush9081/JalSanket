"""Bilingual SOS / "I'm Safe" email rendering and delivery (Feature 3).

Both check-in types are emailed to the account holder plus only those Family
Circle members whose email address has been verified via the emailed one-time
link (the same recipient rule as Feature 2 alerts). Delivery uses the existing
transport-agnostic :mod:`app.services.email` layer (Resend or SMTP); when no
provider is configured nothing is faked and the result says so honestly.
"""

from __future__ import annotations

import html
import logging
from datetime import datetime, timezone

from app.models.user import User
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    deliver_email,
    get_email_sender,
)
from app.utils.contact import mask_email

logger = logging.getLogger("jalsanket.email")


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _format_time(value: datetime) -> str:
    return _as_utc(value).strftime("%d %b %Y, %H:%M UTC")


def _format_coords(lat: float | None, lng: float | None) -> str | None:
    if lat is None or lng is None:
        return None
    return f"{float(lat):.5f}, {float(lng):.5f}"


def _map_url(lat: float | None, lng: float | None) -> str | None:
    if lat is None or lng is None:
        return None
    return (
        "https://www.google.com/maps/search/?api=1&query="
        f"{float(lat):.5f},{float(lng):.5f}"
    )


_SOS_COPY: dict[str, dict[str, str]] = {
    "en": {
        "lang": "en",
        "sos_subject": "[JalSanket] SOS alert from {name}",
        "safe_subject": "[JalSanket] {name} marked themselves safe",
        "sos_heading_self": "Your Emergency SOS was recorded",
        "sos_heading_circle": "Emergency SOS from {name}",
        "safe_heading_self": 'Your "I\'m Safe" check-in was recorded',
        "safe_heading_circle": "{name} marked themselves safe",
        "sos_banner": (
            "EMERGENCY SOS - not an official dispatch. JalSanket has not "
            "contacted police, NDRF, ambulances or any emergency responder. "
            "If life is in danger, call 112 (India)."
        ),
        "safe_banner": (
            "SAFETY CHECK-IN - this is a self-reported status, not a rescue "
            "or official message."
        ),
        "greeting": "Hi {name},",
        "sos_self_intro": (
            "This is a copy of the Emergency SOS you triggered at {time}. It "
            "is saved to your account and has been emailed to your verified "
            "Family Circle contacts."
        ),
        "sos_circle_intro": (
            "{user_name} triggered an Emergency SOS at {time}. Please try to "
            "reach them and contact local emergency services if you believe "
            "they are in danger."
        ),
        "safe_self_intro": (
            'Your "I\'m Safe" check-in was recorded at {time}. No SOS is '
            "active from this check-in."
        ),
        "safe_circle_intro": (
            "{user_name} marked themselves safe at {time}. Consider checking "
            "in with them - they may still need support."
        ),
        "label_status": "Status",
        "status_sos": "Emergency SOS - needs help",
        "status_safe": "Safe",
        "label_person": "Person",
        "label_time": "Time (UTC)",
        "label_message": "Message",
        "label_location": "Location",
        "label_coordinates": "GPS coordinates",
        "gps_unavailable": "GPS location was not available for this check-in.",
        "no_message": "No message was included.",
        "map_link_label": "Open map",
        "label_sender": "Sender",
        "sender_self": "You (account holder)",
        "sender_circle": "{user_name} (via their JalSanket account)",
        "reply_note": (
            "This message was sent automatically. Replies are not monitored."
        ),
        "disclaimer": (
            "This is a prototype emergency check-in from JalSanket, not an "
            "official warning or dispatch service. No police, NDRF, ambulance "
            "or other emergency responder was contacted. Always call 112 in a "
            "real emergency."
        ),
        "footer": (
            "JalSanket - Community flood awareness prototype - "
            "Automated message, please do not reply."
        ),
    },
    "hi": {
        "lang": "hi",
        "sos_subject": "[JalSanket] {name} की ओर से SOS अलर्ट",
        "safe_subject": "[JalSanket] {name} ने खुद को सुरक्षित बताया",
        "sos_heading_self": "आपका आपातकालीन SOS दर्ज किया गया",
        "sos_heading_circle": "{name} की ओर से आपातकालीन SOS",
        "safe_heading_self": 'आपकी "मैं सुरक्षित हूँ" चेक-इन दर्ज की गई',
        "safe_heading_circle": "{name} ने खुद को सुरक्षित बताया",
        "sos_banner": (
            "आपातकालीन SOS - यह कोई सरकारी डिस्पैच नहीं है। JalSanket ने पुलिस, "
            "NDRF, एम्बुलेंस या किसी आपातकालीन सेवा से संपर्क नहीं किया है। "
            "जीवन को तत्काल खतरा हो तो 112 (भारत) पर कॉल करें।"
        ),
        "safe_banner": (
            "सुरक्षा चेक-इन - यह स्वयं बताई गई स्थिति है, कोई बचाव संदेश या "
            "सरकारी सूचना नहीं।"
        ),
        "greeting": "नमस्ते {name},",
        "sos_self_intro": (
            "यह {time} पर आपके द्वारा भेजे गए आपातकालीन SOS की प्रति है। इसे "
            "आपके खाते में सेव किया गया है और आपके सत्यापित परिवार सुरक्षा "
            "सर्कल संपर्कों को ईमेल किया गया है।"
        ),
        "sos_circle_intro": (
            "{user_name} ने {time} पर आपातकालीन SOS भेजा है। कृपया उनसे संपर्क "
            "करने की कोशिश करें और यदि आपको लगे कि वे खतरे में हैं तो स्थानीय "
            "आपातकालीन सेवाओं को कॉल करें।"
        ),
        "safe_self_intro": (
            'आपकी "मैं सुरक्षित हूँ" चेक-इन {time} पर दर्ज की गई। इस चेक-इन से '
            "कोई SOS सक्रिय नहीं है।"
        ),
        "safe_circle_intro": (
            "{user_name} ने {time} पर खुद को सुरक्षित बताया है। कृपया उनसे "
            "संपर्क करें - उन्हें अभी भी सहायता की ज़रूरत हो सकती है।"
        ),
        "label_status": "स्थिति",
        "status_sos": "आपातकालीन SOS - मदद चाहिए",
        "status_safe": "सुरक्षित",
        "label_person": "व्यक्ति",
        "label_time": "समय (UTC)",
        "label_message": "संदेश",
        "label_location": "स्थान",
        "label_coordinates": "GPS निर्देशांक",
        "gps_unavailable": "इस चेक-इन के लिए GPS स्थान उपलब्ध नहीं था।",
        "no_message": "कोई संदेश नहीं जोड़ा गया।",
        "map_link_label": "मैप खोलें",
        "label_sender": "प्रेषक",
        "sender_self": "आप (खाता धारक)",
        "sender_circle": "{user_name} (उनके JalSanket खाते के माध्यम से)",
        "reply_note": (
            "यह संदेश स्वचालित रूप से भेजा गया है। जवाब नहीं देखे जाते।"
        ),
        "disclaimer": (
            "यह JalSanket की ओर से एक प्रोटोटाइप आपातकालीन चेक-इन है, कोई "
            "सरकारी चेतावनी या डिस्पैच सेवा नहीं। पुलिस, NDRF, एम्बुलेंस या किसी "
            "अन्य आपातकालीन सेवा से संपर्क नहीं किया गया है। वास्तविक आपात "
            "स्थिति में हमेशा 112 पर कॉल करें।"
        ),
        "footer": (
            "JalSanket - सामुदायिक बाढ़ जागरूकता प्रोटोटाइप - "
            "स्वचालित संदेश, कृपया जवाब न भेजें।"
        ),
    },
}


def build_sos_email(
    *,
    recipient_name: str,
    recipient_email: str,
    user_name: str,
    language: str,
    event_type: str,
    message: str | None,
    lat: float | None,
    lng: float | None,
    occurred_at: datetime,
    recipient_role: str,
) -> EmailContent:
    """Render one bilingual SOS or I'm Safe email (plain text + HTML)."""
    lang = "hi" if str(language).lower().startswith("hi") else "en"
    copy = _SOS_COPY[lang]
    is_sos = event_type == "sos"
    is_self = recipient_role == "self"
    time_text = _format_time(occurred_at)
    coords_text = _format_coords(lat, lng)
    map_url = _map_url(lat, lng)
    has_coords = coords_text is not None and map_url is not None

    subject_template = copy["sos_subject"] if is_sos else copy["safe_subject"]
    subject = subject_template.format(name=user_name)
    if is_sos:
        heading_template = (
            copy["sos_heading_self"] if is_self else copy["sos_heading_circle"]
        )
    else:
        heading_template = (
            copy["safe_heading_self"] if is_self else copy["safe_heading_circle"]
        )
    heading = heading_template.format(name=user_name)
    banner = copy["sos_banner"] if is_sos else copy["safe_banner"]
    greeting = copy["greeting"].format(name=recipient_name)
    if is_sos:
        intro_template = (
            copy["sos_self_intro"] if is_self else copy["sos_circle_intro"]
        )
    else:
        intro_template = (
            copy["safe_self_intro"] if is_self else copy["safe_circle_intro"]
        )
    intro = intro_template.format(user_name=user_name, time=time_text)
    status_text = copy["status_sos"] if is_sos else copy["status_safe"]
    sender_text = (
        copy["sender_self"]
        if is_self
        else copy["sender_circle"].format(user_name=user_name)
    )
    message_text = message.strip() if message and message.strip() else copy["no_message"]
    location_text = (
        f"{copy['label_coordinates']}: {coords_text}"
        if has_coords
        else copy["gps_unavailable"]
    )

    # Plain text
    lines: list[str] = ["JalSanket", "", heading, "", banner, "", greeting, "", intro, ""]
    lines.extend(
        [
            f"{copy['label_status']}: {status_text}",
            f"{copy['label_person']}: {user_name}",
            f"{copy['label_time']}: {time_text}",
            f"{copy['label_location']}: {location_text}",
        ]
    )
    if has_coords:
        lines.append(f"{copy['map_link_label']}: {map_url}")
    lines.extend(
        [
            f"{copy['label_message']}: {message_text}",
            "",
            f"{copy['label_sender']}: {sender_text}",
            "",
            copy["disclaimer"],
            "",
            "-",
            copy["footer"],
            "",
            copy["reply_note"],
        ]
    )
    text_body = "\n".join(lines)

    # HTML
    accent = "#b91c1c" if is_sos else "#1f6a4d"
    accent_soft = "#fee2e2" if is_sos else "#dcfce7"
    banner_bg = "#fef2f2" if is_sos else "#ecfdf5"
    banner_border = "#fca5a5" if is_sos else "#86efac"
    banner_text = "#7f1d1d" if is_sos else "#14532d"
    safe = {
        "heading": html.escape(heading),
        "banner": html.escape(banner),
        "greeting": html.escape(greeting),
        "intro": html.escape(intro),
        "status": html.escape(status_text),
        "person": html.escape(user_name),
        "time": html.escape(time_text),
        "location": html.escape(location_text),
        "message": html.escape(message_text),
        "sender": html.escape(sender_text),
        "disclaimer": html.escape(copy["disclaimer"]),
        "footer": html.escape(copy["footer"]),
        "reply_note": html.escape(copy["reply_note"]),
        "labels": {
            "status": html.escape(copy["label_status"]),
            "person": html.escape(copy["label_person"]),
            "time": html.escape(copy["label_time"]),
            "location": html.escape(copy["label_location"]),
            "message": html.escape(copy["label_message"]),
            "sender": html.escape(copy["label_sender"]),
        },
    }
    detail_rows = [
        (copy["label_status"], status_text),
        (copy["label_person"], user_name),
        (copy["label_time"], time_text),
        (copy["label_location"], location_text),
    ]
    details_html = "".join(
        "<tr>"
        f'<td style="padding:5px 12px 5px 0;font-size:12px;color:#5b625f;white-space:nowrap;vertical-align:top;">{html.escape(label)}</td>'
        f'<td style="padding:5px 0;font-size:14px;font-weight:600;color:#141816;">{html.escape(value)}</td>'
        "</tr>"
        for label, value in detail_rows
    )
    map_html = (
        f'<tr><td style="padding-top:10px;font-size:13px;">'
        f'<a href="{html.escape(map_url, quote=True)}" style="color:{accent};font-weight:600;">'
        f"{html.escape(copy['map_link_label'])} &#8594;</a></td></tr>"
        if has_coords
        else ""
    )
    html_body = f"""<!DOCTYPE html>
<html lang="{copy['lang']}">
  <body style="margin:0;padding:0;background-color:#f6f4ef;font-family:Arial,Helvetica,sans-serif;color:#141816;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f4ef;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background-color:#ffffff;border:1px solid #e4e0d6;border-radius:18px;padding:30px;">
            <tr><td style="font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#1f6a4d;">JalSanket</td></tr>
            <tr><td style="padding-top:16px;font-size:22px;font-weight:700;line-height:1.3;color:#141816;">{safe['heading']}</td></tr>
            <tr><td style="padding-top:10px;"><span style="display:inline-block;background-color:{accent_soft};color:{accent};border-radius:999px;padding:5px 12px;font-size:12px;font-weight:700;">{safe['status']} &#183; {safe['time']}</span></td></tr>
            <tr><td style="padding-top:14px;"><div style="background-color:{banner_bg};border:1px solid {banner_border};border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.55;color:{banner_text};font-weight:600;">{safe['banner']}</div></td></tr>
            <tr><td style="padding-top:16px;font-size:15px;line-height:1.65;color:#3b423f;">{safe['greeting']}<br>{safe['intro']}</td></tr>
            <tr><td style="padding-top:18px;"><table role="presentation" cellpadding="0" cellspacing="0">{details_html}</table></td></tr>
            {map_html}
            <tr><td style="padding-top:18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f4ef;border-radius:10px;"><tr><td style="padding:12px 14px;"><div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6b716e;">{safe['labels']['message']}</div><div style="padding-top:5px;font-size:14px;line-height:1.6;color:#141816;">{safe['message']}</div></td></tr></table></td></tr>
            <tr><td style="padding-top:14px;font-size:12px;line-height:1.6;color:#5b625f;">{safe['labels']['sender']}: {safe['sender']}</td></tr>
            <tr><td style="padding-top:16px;background-color:#f6f4ef;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.6;color:#4b5250;">{safe['disclaimer']}</td></tr>
            <tr><td style="padding-top:22px;border-top:1px solid #e4e0d6;font-size:11px;line-height:1.6;color:#6b716e;">{safe['footer']}<br>{safe['reply_note']}</td></tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""

    return EmailContent(
        to=recipient_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
    )


def create_delivery_result(recipients: list[dict[str, str]]) -> dict[str, object]:
    """Initial, honest 'failed' delivery summary before any send is attempted."""
    return {
        "status": "failed",
        "provider": None,
        "configured": False,
        "recipients_total": len(recipients),
        "recipients_sent": 0,
        "recipients_failed": 0,
        "recipients": [
            {
                "role": item["role"],
                "name": item["name"],
                "email_masked": mask_email(item["email"]) or "***",
            }
            for item in recipients
        ],
        "error": None,
    }


def deliver_sos_emails(
    *,
    user: User,
    event_type: str,
    message: str | None,
    lat: float | None,
    lng: float | None,
    occurred_at: datetime,
    recipients: list[dict[str, str]],
) -> dict[str, object]:
    """Send one rendered email per recipient; never raises on delivery failure."""
    language = "hi" if (user.preferred_language or "en").lower() == "hi" else "en"
    result = create_delivery_result(recipients)
    total = len(recipients)
    if total == 0:
        result["error"] = "No verified email recipients were available."
        return result

    sender = get_email_sender()
    if sender is None:
        result["status"] = "unconfigured"
        result["error"] = (
            "Email delivery is not configured on this server; no email was sent."
        )
        return result

    result["configured"] = True
    result["provider"] = sender.provider_name
    sent = 0
    failed = 0
    last_error: str | None = None
    for recipient in recipients:
        content = build_sos_email(
            recipient_name=recipient["name"],
            recipient_email=recipient["email"],
            user_name=user.name,
            language=language,
            event_type=event_type,
            message=message,
            lat=lat,
            lng=lng,
            occurred_at=occurred_at,
            recipient_role=recipient["role"],
        )
        try:
            deliver_email(sender, content)
            sent += 1
        except EmailDeliveryError as exc:
            failed += 1
            last_error = str(exc) or "Email delivery failed."
            logger.warning(
                "SOS email delivery to %s failed: %s",
                recipient["email"],
                last_error,
            )
        except Exception as exc:  # pragma: no cover - defensive boundary
            failed += 1
            last_error = "Unexpected email delivery error."
            logger.exception(
                "Unexpected SOS email delivery error for %s: %s",
                recipient["email"],
                type(exc).__name__,
            )
    result["recipients_sent"] = sent
    result["recipients_failed"] = failed
    if sent == total:
        result["status"] = "sent"
    elif sent == 0:
        result["status"] = "failed"
        result["error"] = last_error or "Email delivery failed."
    else:
        result["status"] = "partial"
        result["error"] = last_error
    return result
