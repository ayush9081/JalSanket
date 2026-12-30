"""Feature 3 Emergency SOS / "I'm Safe" check-in service.

Creates a persisted event, updates the user's own safety status (the same
``user_safety_status`` row shown on the Family Circle page), emails the account
holder and verified Family Circle contacts, and enforces a short per-kind
cooldown so accidental double taps do not send duplicate emails.
"""

from __future__ import annotations

import json
import math
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.circle import UserSafetyStatus
from app.models.sos import SosEvent
from app.models.user import User
from app.schemas.sos import (
    SafetyStatusValue,
    SosActionResponse,
    SosEmailDeliveryResponse,
    SosEmailRecipient,
    SosEventResponse,
    SosSafetyStatusResponse,
    SosStatusResponse,
)
from app.services.alert_notifications import select_alert_recipients
from app.services.email_verification import as_utc, utcnow
from app.services.sos_notifications import (
    create_delivery_result,
    deliver_sos_emails,
)
from app.utils.contact import mask_email

ACTION_NOTE = (
    "SOS and check-ins are saved to your account and emailed only to your "
    "account and verified Family Circle contacts. No police, NDRF, ambulance "
    "or other emergency responder is contacted. Call 112 in immediate danger."
)
STATUS_NOTE = (
    "This panel shows self-reported SOS and I'm Safe check-ins. Nothing is "
    "dispatched to emergency responders. Call 112 in immediate danger."
)
DEFAULT_SAFETY_NOTES = {
    "sos": "Emergency SOS sent via JalSanket.",
    "safe": "Marked safe via JalSanket.",
}
RECENT_EVENTS_LIMIT = 5


class SosCooldownError(RuntimeError):
    """Raised when an SOS or I'm Safe action is repeated within its cooldown."""

    def __init__(self, event_type: str, retry_after_seconds: int) -> None:
        self.event_type = event_type
        self.retry_after_seconds = max(1, int(retry_after_seconds))
        label = "Emergency SOS" if event_type == "sos" else "I'm Safe check-in"
        super().__init__(
            f"{label} was just sent. Please wait {self.retry_after_seconds} "
            "seconds before sending another."
        )


def cooldown_window_seconds(event_type: str) -> int:
    """Configured cooldown window in whole seconds for an event type."""
    if event_type == "sos":
        return max(0, int(settings.sos_cooldown_seconds))
    return max(0, int(settings.sos_safe_cooldown_seconds))


def _latest_event(
    db: Session, user_id: int, event_type: str
) -> SosEvent | None:
    return db.scalar(
        select(SosEvent)
        .where(SosEvent.user_id == user_id, SosEvent.event_type == event_type)
        .order_by(SosEvent.created_at.desc(), SosEvent.id.desc())
        .limit(1)
    )


def cooldown_remaining_seconds(
    db: Session,
    *,
    user_id: int,
    event_type: str,
    now: datetime | None = None,
) -> int:
    """Whole seconds until the next check-in of ``event_type`` is allowed."""
    window = cooldown_window_seconds(event_type)
    if window <= 0:
        return 0
    row = _latest_event(db, user_id, event_type)
    if row is None:
        return 0
    moment = now or utcnow()
    elapsed = (moment - as_utc(row.created_at)).total_seconds()
    remaining = window - elapsed
    if remaining <= 0:
        return 0
    return int(math.ceil(remaining))


def _event_recipients(row: SosEvent) -> list[SosEmailRecipient]:
    try:
        raw = json.loads(row.recipients_json or "[]")
    except (TypeError, ValueError):
        raw = []
    recipients: list[SosEmailRecipient] = []
    if not isinstance(raw, list):
        return recipients
    for item in raw:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        if role not in ("self", "circle"):
            continue
        recipients.append(
            SosEmailRecipient(
                role=role,
                name=str(item.get("name") or ""),
                email_masked=str(item.get("email_masked") or "***"),
            )
        )
    return recipients


def event_response(row: SosEvent) -> SosEventResponse:
    return SosEventResponse(
        id=row.id,
        event_type=row.event_type,
        message=row.message,
        lat=row.lat,
        lng=row.lng,
        location_status=row.location_status,
        location_available=row.location_status == "captured"
        and row.lat is not None
        and row.lng is not None,
        email_status=row.email_status,
        email_provider=row.email_provider,
        recipients_total=row.recipients_total,
        recipients_sent=row.recipients_sent,
        recipients_failed=row.recipients_failed,
        recipients=_event_recipients(row),
        email_error=row.email_error,
        created_at=row.created_at,
    )


def delivery_response(delivery: dict[str, object]) -> SosEmailDeliveryResponse:
    recipients: list[SosEmailRecipient] = []
    raw_recipients = delivery.get("recipients")
    if isinstance(raw_recipients, list):
        for item in raw_recipients:
            if not isinstance(item, dict):
                continue
            role = item.get("role")
            if role not in ("self", "circle"):
                continue
            recipients.append(
                SosEmailRecipient(
                    role=role,
                    name=str(item.get("name") or ""),
                    email_masked=str(item.get("email_masked") or "***"),
                )
            )
    status = str(delivery.get("status") or "failed")
    if status not in ("sent", "partial", "failed", "unconfigured"):
        status = "failed"
    provider = delivery.get("provider")
    return SosEmailDeliveryResponse(
        status=status,  # type: ignore[arg-type]
        provider=provider if isinstance(provider, str) and provider else None,
        configured=bool(delivery.get("configured")),
        recipients_total=int(delivery.get("recipients_total") or 0),
        recipients_sent=int(delivery.get("recipients_sent") or 0),
        recipients_failed=int(delivery.get("recipients_failed") or 0),
        recipients=recipients,
        error=(
            str(delivery.get("error"))[:500]
            if delivery.get("error")
            else None
        ),
    )


def safety_status_response(row: UserSafetyStatus | None) -> SosSafetyStatusResponse:
    if row is None:
        return SosSafetyStatusResponse(status="unknown", note=None, updated_at=None)
    status = row.status
    if status not in ("safe", "need_help", "evacuating", "unknown"):
        status = "unknown"
    return SosSafetyStatusResponse(
        status=status,  # type: ignore[arg-type]
        note=row.note,
        updated_at=row.updated_at,
    )


def _upsert_safety_status(
    db: Session,
    *,
    user_id: int,
    event_type: str,
    message: str | None,
    now: datetime,
) -> UserSafetyStatus:
    status_value: SafetyStatusValue = "need_help" if event_type == "sos" else "safe"
    # user_safety_status.note is VARCHAR(240); keep the latest message within it.
    note = (message or DEFAULT_SAFETY_NOTES[event_type])[:240]
    row = db.get(UserSafetyStatus, user_id)
    if row is None:
        row = UserSafetyStatus(
            user_id=user_id, status=status_value, note=note, updated_at=now
        )
        db.add(row)
    else:
        row.status = status_value
        row.note = note
        row.updated_at = now
    return row


def create_checkin(
    db: Session,
    user: User,
    *,
    event_type: str,
    message: str | None,
    lat: float | None,
    lng: float | None,
) -> SosActionResponse:
    """Save an SOS or I'm Safe check-in, email recipients and return status."""
    if event_type not in ("sos", "safe"):
        raise ValueError("event_type must be 'sos' or 'safe'")
    now = utcnow()
    remaining = cooldown_remaining_seconds(
        db, user_id=user.id, event_type=event_type, now=now
    )
    if remaining > 0:
        raise SosCooldownError(event_type, remaining)

    has_coords = lat is not None and lng is not None
    location_status = "captured" if has_coords else "unavailable"
    recipients = select_alert_recipients(db, user)
    try:
        delivery = deliver_sos_emails(
            user=user,
            event_type=event_type,
            message=message,
            lat=float(lat) if has_coords else None,
            lng=float(lng) if has_coords else None,
            occurred_at=now,
            recipients=recipients,
        )
    except Exception:  # pragma: no cover - defensive boundary
        delivery = create_delivery_result(recipients)
        delivery["status"] = "failed"
        delivery["error"] = "Unexpected email delivery error."

    row = SosEvent(
        user_id=user.id,
        event_type=event_type,
        message=message,
        lat=float(lat) if has_coords else None,
        lng=float(lng) if has_coords else None,
        location_status=location_status,
        email_status=str(delivery.get("status") or "failed"),
        email_provider=(
            str(delivery["provider"])
            if isinstance(delivery.get("provider"), str) and delivery.get("provider")
            else None
        ),
        recipients_total=int(delivery.get("recipients_total") or 0),
        recipients_sent=int(delivery.get("recipients_sent") or 0),
        recipients_failed=int(delivery.get("recipients_failed") or 0),
        recipients_json=json.dumps(
            delivery.get("recipients") or [], ensure_ascii=False
        ),
        email_error=(
            str(delivery.get("error"))[:500] if delivery.get("error") else None
        ),
        created_at=now,
    )
    db.add(row)
    safety_row = _upsert_safety_status(
        db, user_id=user.id, event_type=event_type, message=message, now=now
    )
    db.commit()
    db.refresh(row)
    db.refresh(safety_row)

    return SosActionResponse(
        event=event_response(row),
        email=delivery_response(delivery),
        safety_status=safety_status_response(safety_row),
        cooldown_seconds=cooldown_window_seconds(event_type),
        cooldown_remaining_seconds=cooldown_remaining_seconds(
            db, user_id=user.id, event_type=event_type, now=utcnow()
        ),
        note=ACTION_NOTE,
    )


def get_status(db: Session, user: User) -> SosStatusResponse:
    """Return latest check-ins, own safety status and live cooldown values."""
    now = utcnow()
    safety_row = db.get(UserSafetyStatus, user.id)
    recent = list(
        db.scalars(
            select(SosEvent)
            .where(SosEvent.user_id == user.id)
            .order_by(SosEvent.created_at.desc(), SosEvent.id.desc())
            .limit(RECENT_EVENTS_LIMIT)
        )
    )
    last_sos = _latest_event(db, user.id, "sos")
    last_safe = _latest_event(db, user.id, "safe")
    preview = [
        SosEmailRecipient(
            role=item["role"],
            name=item["name"],
            email_masked=mask_email(item["email"]) or "***",
        )
        for item in select_alert_recipients(db, user)
    ]
    return SosStatusResponse(
        generated_at=now,
        safety_status=safety_status_response(safety_row),
        last_sos=event_response(last_sos) if last_sos is not None else None,
        last_safe=event_response(last_safe) if last_safe is not None else None,
        recent_events=[event_response(row) for row in recent],
        cooldown_seconds=cooldown_window_seconds("sos"),
        safe_cooldown_seconds=cooldown_window_seconds("safe"),
        sos_cooldown_remaining_seconds=cooldown_remaining_seconds(
            db, user_id=user.id, event_type="sos", now=now
        ),
        safe_cooldown_remaining_seconds=cooldown_remaining_seconds(
            db, user_id=user.id, event_type="safe", now=now
        ),
        email_configured=bool(settings.email_delivery_configured),
        recipients=preview,
        note=STATUS_NOTE,
    )
