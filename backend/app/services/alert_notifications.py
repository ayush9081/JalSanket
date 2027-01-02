"""Bilingual alert email rendering and delivery (Feature 2).

Automatic High/Critical rainfall alerts and manual Test Alerts go to the
account holder plus only those Family Circle members whose email address has
been verified via the emailed one-time link. Delivery uses the existing
transport-agnostic :mod:`app.services.email` layer (Resend or SMTP); when no
provider is configured nothing is faked and the result says so honestly.
"""

from __future__ import annotations

import html
import json
import logging
import math
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.alert_engine import AlertNotification
from app.models.circle import CircleMember
from app.models.user import User
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    deliver_email,
    get_email_sender,
)
from app.utils.contact import mask_email, normalize_email

logger = logging.getLogger("jalsanket.email")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


# ---------------------------------------------------------------------------
# Bilingual alert email copy
# ---------------------------------------------------------------------------
_LEVEL_LABELS: dict[str, dict[str, str]] = {
    "en": {"high": "High", "critical": "Critical"},
    "hi": {"high": "उच्च", "critical": "गंभीर"},
}

_ALERT_COPY: dict[str, dict[str, object]] = {
    "en": {
        "lang": "en",
        "heading": "{level} rainfall alert for {area}",
        "test_heading": "Test alert (simulated): {level} rainfall for {area}",
        "greeting": "Hi {name},",
        "test_banner": (
            "THIS IS A TEST ALERT. It is simulated, not based on live weather, "
            "and no real flood alert is active. Use it only to check that "
            "JalSanket alert emails reach you."
        ),
        "intro": (
            "JalSanket's prototype rainfall monitor recorded {rainfall} mm of "
            "rain ({basis_text}) for {area}, which is in the {level} band."
        ),
        "test_intro": (
            "This simulated test message uses a made-up 24-hour rainfall value "
            "of 42.0 mm for {area} so you can check the alert email layout and "
            "delivery."
        ),
        "basis": {
            "last_24h": "observed in the last 24 hours",
            "next_24h": "forecast for the next 24 hours",
        },
        "label_level": "Alert level",
        "label_rainfall": "24-hour rainfall",
        "label_basis": "Rainfall basis",
        "label_area": "Area",
        "label_source": "Data source",
        "source_live": "Live Open-Meteo rainfall snapshot",
        "source_test": "Simulated test (no live data)",
        "thresholds_note": (
            "Alert bands: Low < 15 mm, Moderate 15-35 mm, High 35-60 mm, "
            "Critical > 60 mm. Automatic emails are sent at High or Critical."
        ),
        "tips_heading": "Safety tips",
        "tips": {
            "high": [
                "Move documents and valuables to higher shelves or an upper floor.",
                "Keep your go-bag ready and your phone charged.",
                "Avoid low-lying routes and areas where water is collecting.",
                "Check on the people in your Family Safety Circle.",
                "Follow warnings and instructions from local authorities.",
            ],
            "critical": [
                "Move to higher ground or an upper floor now if water is rising.",
                "Never walk, swim or drive through flood water.",
                "Switch off electricity at the mains if it is safe, and stay away from wires.",
                "Call 112 if life is in immediate danger and signal for help.",
                "Follow instructions from local authorities and emergency teams.",
            ],
        },
        "disclaimer": (
            "This is a prototype rainfall-threshold alert from JalSanket, not an "
            "official government flood warning. Always follow local authorities. "
            "In a real emergency, call 112."
        ),
        "test_disclaimer": (
            "This is a simulated test message from JalSanket. It is not an "
            "official warning and no real flood alert is active. In a real "
            "emergency, call 112."
        ),
        "footer": (
            "JalSanket · Community flood awareness prototype · "
            "Automated message, please do not reply."
        ),
        "subject_auto": "[JalSanket] {level} rainfall alert for {area}",
        "subject_test": "[TEST] [JalSanket] Simulated {level} rainfall alert for {area}",
    },
    "hi": {
        "lang": "hi",
        "heading": "{area} के लिए {level} वर्षा अलर्ट",
        "test_heading": "परीक्षण अलर्ट (सिम्युलेटेड): {area} के लिए {level} वर्षा",
        "greeting": "नमस्ते {name},",
        "test_banner": (
            "यह एक परीक्षण अलर्ट है। यह सिम्युलेटेड है, लाइव मौसम पर आधारित नहीं है, "
            "और कोई वास्तविक बाढ़ अलर्ट सक्रिय नहीं है। इसका उपयोग केवल यह जाँचने के "
            "लिए करें कि जलसंकेत अलर्ट ईमेल आप तक पहुँचते हैं।"
        ),
        "intro": (
            "जलसंकेत के प्रोटोटाइप वर्षा मॉनिटर ने {area} के लिए {rainfall} मिमी "
            "वर्षा दर्ज की ({basis_text}), जो {level} श्रेणी में है।"
        ),
        "test_intro": (
            "यह सिम्युलेटेड परीक्षण संदेश {area} के लिए 42.0 मिमी की काल्पनिक "
            "24-घंटे वर्षा संख्या का उपयोग करता है ताकि आप अलर्ट ईमेल का लेआउट "
            "और डिलीवरी जाँच सकें।"
        ),
        "basis": {
            "last_24h": "पिछले 24 घंटों में देखी गई",
            "next_24h": "अगले 24 घंटों का पूर्वानुमान",
        },
        "label_level": "अलर्ट स्तर",
        "label_rainfall": "24-घंटे वर्षा",
        "label_basis": "वर्षा का आधार",
        "label_area": "क्षेत्र",
        "label_source": "डेटा स्रोत",
        "source_live": "लाइव Open-Meteo वर्षा स्नैपशॉट",
        "source_test": "सिम्युलेटेड परीक्षण (कोई लाइव डेटा नहीं)",
        "thresholds_note": (
            "अलर्ट श्रेणियाँ: कम < 15 मिमी, मध्यम 15-35 मिमी, उच्च 35-60 मिमी, "
            "गंभीर > 60 मिमी। स्वचालित ईमेल उच्च या गंभीर स्तर पर भेजे जाते हैं।"
        ),
        "tips_heading": "सुरक्षा सुझाव",
        "tips": {
            "high": [
                "दस्तावेज़ और कीमती सामान ऊँची अलमारियों या ऊपरी मंज़िल पर रखें।",
                "गो-बैग (ज़रूरी सामान) तैयार रखें और फ़ोन चार्ज रखें।",
                "निचले इलाकों और जलभराव वाले रास्तों से बचें।",
                "अपने परिवार सुरक्षा सर्कल के सदस्यों का हाल जानते रहें।",
                "स्थानीय अधिकारियों की चेतावनियों और निर्देशों का पालन करें।",
            ],
            "critical": [
                "पानी बढ़ रहा हो तो तुरंत ऊँची ज़मीन या ऊपरी मंज़िल पर जाएँ।",
                "बहते पानी में कभी पैदल, तैरकर या वाहन से न जाएँ।",
                "सुरक्षित हो तो बिजली का मुख्य स्विच बंद करें और खुले तारों से दूर रहें।",
                "तत्काल ख़तरे में 112 पर कॉल करें और मदद के लिए संकेत दें।",
                "स्थानीय अधिकारियों और आपातकालीन टीमों के निर्देशों का पालन करें।",
            ],
        },
        "disclaimer": (
            "यह जलसंकेत की ओर से प्रोटोटाइप वर्षा-सीमा आधारित अलर्ट है, कोई "
            "आधिकारिक सरकारी बाढ़ चेतावनी नहीं। स्थानीय अधिकारियों के निर्देशों का "
            "पालन करें। असली आपात स्थिति में 112 पर कॉल करें।"
        ),
        "test_disclaimer": (
            "यह जलसंकेत की ओर से सिम्युलेटेड परीक्षण संदेश है। यह आधिकारिक चेतावनी "
            "नहीं है और कोई वास्तविक बाढ़ अलर्ट सक्रिय नहीं है। असली आपात स्थिति में "
            "112 पर कॉल करें।"
        ),
        "footer": (
            "जलसंकेत · सामुदायिक बाढ़ जागरूकता प्रोटोटाइप · "
            "स्वचालित संदेश, कृपया उत्तर न दें।"
        ),
        "subject_auto": "[JalSanket] {area} के लिए {level} वर्षा अलर्ट",
        "subject_test": "[परीक्षण] [JalSanket] {area} के लिए सिम्युलेटेड {level} वर्षा अलर्ट",
    },
}


def _format_number(value: float) -> str:
    rounded = round(float(value), 1)
    if abs(rounded - round(rounded)) < 0.05:
        return f"{int(round(rounded))}"
    return f"{rounded:.1f}"


def build_alert_email(
    *,
    recipient_name: str,
    recipient_email: str,
    user_name: str,
    language: str,
    level: str,
    rainfall_mm: float,
    observed_24h_mm: float,
    forecast_24h_mm: float,
    rainfall_basis: str,
    area_name: str,
    is_test: bool = False,
) -> EmailContent:
    """Render one bilingual alert email (plain text + HTML)."""
    lang = "hi" if str(language).lower().startswith("hi") else "en"
    copy = _ALERT_COPY[lang]
    level_key = "critical" if level == "critical" else "high"
    level_label = _LEVEL_LABELS[lang][level_key]
    basis_text = copy["basis"][rainfall_basis]  # type: ignore[index]
    source_text = copy["source_test"] if is_test else copy["source_live"]
    rainfall_text = _format_number(rainfall_mm)

    subject_template = copy["subject_test"] if is_test else copy["subject_auto"]
    subject = str(subject_template).format(
        level=level_label, area=area_name
    )
    heading_template = copy["test_heading"] if is_test else copy["heading"]
    heading = str(heading_template).format(level=level_label, area=area_name)
    greeting = str(copy["greeting"]).format(name=recipient_name)
    intro_template = copy["test_intro"] if is_test else copy["intro"]
    intro = str(intro_template).format(
        rainfall=rainfall_text,
        basis_text=basis_text,
        area=area_name,
        level=level_label,
    )
    tips = list(copy["tips"][level_key])  # type: ignore[index]
    disclaimer = str(copy["test_disclaimer"] if is_test else copy["disclaimer"])
    footer = str(copy["footer"])
    test_banner = str(copy["test_banner"]) if is_test else ""

    # Plain text
    lines: list[str] = ["JalSanket", "", heading, ""]
    if is_test:
        lines.extend([test_banner, ""])
    lines.extend([greeting, "", intro, ""])
    if not is_test:
        lines.extend(
            [
                f"{copy['label_level']}: {level_label}",
                f"{copy['label_rainfall']}: {rainfall_text} mm",
                f"{copy['label_basis']}: {basis_text}",
            ]
        )
    else:
        lines.extend(
            [
                f"{copy['label_level']}: {level_label}",
                f"{copy['label_rainfall']}: {rainfall_text} mm",
            ]
        )
    lines.extend(
        [
            f"{copy['label_area']}: {area_name}",
            f"{copy['label_source']}: {source_text}",
            "",
            str(copy["thresholds_note"]),
            "",
            f"{copy['tips_heading']}:",
        ]
    )
    for index, tip in enumerate(tips, start=1):
        lines.append(f"{index}. {tip}")
    lines.extend(["", disclaimer, "", "—", footer])
    text_body = "\n".join(lines)

    # HTML
    accent = "#b45309" if level_key == "high" else "#b91c1c"
    accent_soft = "#fef3c7" if level_key == "high" else "#fee2e2"
    safe = {
        "recipient_name": html.escape(recipient_name),
        "heading": html.escape(heading),
        "greeting": html.escape(greeting),
        "intro": html.escape(intro),
        "test_banner": html.escape(test_banner),
        "disclaimer": html.escape(disclaimer),
        "footer": html.escape(footer),
        "level_label": html.escape(level_label),
        "rainfall": html.escape(f"{rainfall_text} mm"),
        "basis": html.escape(basis_text),
        "area": html.escape(area_name),
        "source": html.escape(source_text),
        "thresholds": html.escape(str(copy["thresholds_note"])),
        "tips_heading": html.escape(str(copy["tips_heading"])),
    }
    tips_html = "".join(
        f'<li style="margin:0 0 8px;font-size:14px;line-height:1.55;color:#3b423f;">{html.escape(tip)}</li>'
        for tip in tips
    )
    detail_rows = [
        (str(copy["label_level"]), level_label),
        (str(copy["label_rainfall"]), f"{rainfall_text} mm"),
        (str(copy["label_basis"]), basis_text),
        (str(copy["label_area"]), area_name),
        (str(copy["label_source"]), source_text),
    ]
    details_html = "".join(
        '<tr>'
        f'<td style="padding:5px 12px 5px 0;font-size:12px;color:#5b625f;white-space:nowrap;vertical-align:top;">{html.escape(label)}</td>'
        f'<td style="padding:5px 0;font-size:14px;font-weight:600;color:#141816;">{html.escape(value)}</td>'
        '</tr>'
        for label, value in detail_rows
    )
    test_block = (
        '<tr><td style="padding-top:14px;">'
        '<div style="background-color:#fef3c7;border:1px solid #d97706;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.55;color:#78350f;font-weight:600;">'
        f"{safe['test_banner']}</div></td></tr>"
        if is_test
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
            <tr><td style="padding-top:10px;"><span style="display:inline-block;background-color:{accent_soft};color:{accent};border-radius:999px;padding:5px 12px;font-size:12px;font-weight:700;">{safe['level_label']} · {safe['rainfall']}</span></td></tr>
            {test_block}
            <tr><td style="padding-top:16px;font-size:15px;line-height:1.65;color:#3b423f;">{safe['greeting']}<br>{safe['intro']}</td></tr>
            <tr><td style="padding-top:18px;"><table role="presentation" cellpadding="0" cellspacing="0">{details_html}</table></td></tr>
            <tr><td style="padding-top:14px;font-size:12px;line-height:1.6;color:#5b625f;">{safe['thresholds']}</td></tr>
            <tr><td style="padding-top:18px;font-size:15px;font-weight:700;color:#141816;">{safe['tips_heading']}</td></tr>
            <tr><td style="padding-top:8px;"><ul style="margin:0;padding-left:20px;">{tips_html}</ul></td></tr>
            <tr><td style="padding-top:16px;background-color:#f6f4ef;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.6;color:#4b5250;">{safe['disclaimer']}</td></tr>
            <tr><td style="padding-top:22px;border-top:1px solid #e4e0d6;font-size:11px;line-height:1.6;color:#6b716e;">{safe['footer']}</td></tr>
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


# ---------------------------------------------------------------------------
# Recipient selection, delivery and notification records
# ---------------------------------------------------------------------------
def select_alert_recipients(db: Session, user: User) -> list[dict[str, str]]:
    """Return self + verified circle contacts with an email address.

    Each item is ``{"role", "name", "email"}`` (raw email only in memory for
    delivery; notification rows store masked addresses). Duplicate addresses
    are skipped so a contact is never emailed twice for one alert.
    """
    recipients: list[dict[str, str]] = []
    seen: set[str] = set()
    own_email = normalize_email(user.email)
    if own_email:
        recipients.append(
            {"role": "self", "name": user.name, "email": own_email}
        )
        seen.add(own_email)

    members = db.scalars(
        select(CircleMember)
        .where(
            CircleMember.owner_user_id == user.id,
            CircleMember.email.is_not(None),
            CircleMember.email_verified.is_(True),
        )
        .order_by(CircleMember.created_at.asc(), CircleMember.id.asc())
    )
    for member in members:
        member_email = normalize_email(member.email)
        if not member_email or member_email in seen:
            continue
        recipients.append(
            {"role": "circle", "name": member.name, "email": member_email}
        )
        seen.add(member_email)
    return recipients


def _masked_recipient_list(recipients: list[dict[str, str]]) -> list[dict[str, str]]:
    return [
        {
            "role": item["role"],
            "name": item["name"],
            "email_masked": mask_email(item["email"]) or "***",
        }
        for item in recipients
    ]


def deliver_alert_emails(
    *,
    user: User,
    level: str,
    rainfall_mm: float,
    observed_24h_mm: float,
    forecast_24h_mm: float,
    rainfall_basis: str,
    area_name: str,
    is_test: bool,
    recipients: list[dict[str, str]],
) -> dict[str, object]:
    """Send one rendered email per recipient; never raises on delivery failure."""
    language = "hi" if (user.preferred_language or "en").lower() == "hi" else "en"
    masked_list = _masked_recipient_list(recipients)
    total = len(recipients)
    base_result: dict[str, object] = {
        "status": "failed",
        "provider": None,
        "configured": False,
        "recipients_total": total,
        "recipients_sent": 0,
        "recipients_failed": 0,
        "recipients": masked_list,
        "error": None,
        "is_test": bool(is_test),
    }
    if total == 0:
        base_result["error"] = "No verified email recipients were available."
        return base_result

    sender = get_email_sender()
    if sender is None:
        base_result["status"] = "unconfigured"
        base_result["error"] = (
            "Email delivery is not configured on this server; no email was sent."
        )
        return base_result

    base_result["configured"] = True
    base_result["provider"] = sender.provider_name
    sent = 0
    failed = 0
    last_error: str | None = None
    for recipient in recipients:
        content = build_alert_email(
            recipient_name=recipient["name"],
            recipient_email=recipient["email"],
            user_name=user.name,
            language=language,
            level=level,
            rainfall_mm=rainfall_mm,
            observed_24h_mm=observed_24h_mm,
            forecast_24h_mm=forecast_24h_mm,
            rainfall_basis=rainfall_basis,
            area_name=area_name,
            is_test=is_test,
        )
        try:
            deliver_email(sender, content)
            sent += 1
        except EmailDeliveryError as exc:
            failed += 1
            last_error = str(exc) or "Email delivery failed."
            logger.warning(
                "Alert email delivery to %s failed: %s",
                recipient["email"],
                last_error,
            )
        except Exception as exc:  # pragma: no cover - defensive boundary
            failed += 1
            last_error = "Unexpected email delivery error."
            logger.exception(
                "Unexpected alert email delivery error for %s: %s",
                recipient["email"],
                type(exc).__name__,
            )
    base_result["recipients_sent"] = sent
    base_result["recipients_failed"] = failed
    if sent == total:
        base_result["status"] = "sent"
    elif sent == 0:
        base_result["status"] = "failed"
        base_result["error"] = last_error or "Email delivery failed."
    else:
        base_result["status"] = "partial"
        base_result["error"] = last_error
    return base_result


def record_alert_notification(
    db: Session,
    *,
    user: User,
    alert_id: int | None,
    kind: str,
    area_key: str,
    area_name: str,
    level: str,
    delivery: dict[str, object],
) -> AlertNotification:
    """Persist a delivery record (used for cooldown and honest status)."""
    language = "hi" if (user.preferred_language or "en").lower() == "hi" else "en"
    recipients = delivery.get("recipients") or []
    row = AlertNotification(
        user_id=user.id,
        alert_id=alert_id,
        kind=kind,
        area_key=area_key,
        area_name=area_name,
        level=level,
        language=language,
        recipients_count=int(delivery.get("recipients_total") or 0),
        recipients_json=json.dumps(recipients, ensure_ascii=False),
        status=str(delivery.get("status") or "failed"),
        provider=delivery.get("provider") if isinstance(delivery.get("provider"), str) else None,
        error_message=(
            str(delivery.get("error"))[:500] if delivery.get("error") else None
        ),
        created_at=_utcnow(),
    )
    db.add(row)
    db.flush()
    return row


def cooldown_remaining_seconds(
    db: Session,
    *,
    user_id: int,
    kind: str,
    area_key: str | None = None,
) -> int:
    """Whole seconds until the next email of ``kind`` is allowed (0 = now)."""
    stmt = select(AlertNotification).where(
        AlertNotification.user_id == user_id,
        AlertNotification.kind == kind,
    )
    if kind == "automatic":
        if area_key is None:
            return 0
        stmt = stmt.where(AlertNotification.area_key == area_key)
    row = db.scalar(stmt.order_by(AlertNotification.created_at.desc(), AlertNotification.id.desc()).limit(1))
    if row is None:
        return 0
    if kind == "test":
        window = max(0, int(settings.alert_test_cooldown_seconds))
    else:
        window = max(0, int(settings.alert_email_cooldown_minutes) * 60)
    if window <= 0:
        return 0
    elapsed = (_utcnow() - _as_utc(row.created_at)).total_seconds()
    remaining = window - elapsed
    if remaining <= 0:
        return 0
    return int(math.ceil(remaining))
