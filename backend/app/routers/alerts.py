"""Alerts endpoints: live All-India alerts and simulated dispatch previews.

``GET /api/alerts/live`` serves live All-India alerts from the NDMA SACHET
public feed (cached in-process), falling back to labelled Open-Meteo rainfall
signals when SACHET is unreachable. Users can filter by severity and by a
location/keyword query.

Every "dispatch" only saves a preview for the signed-in user: no SMS is sent,
no call is placed and nothing is broadcast. The legacy seeded sample feed
(``GET /api/alerts``) and its dispatch route stay available for backward
compatibility, while the Alerts page uses the live feed.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.alert import Alert, AlertDispatch, LiveAlertDispatch
from app.models.circle import CircleMember
from app.models.user import User
from app.schemas.alert import (
    AlertDispatchCreate,
    AlertDispatchResponse,
    AlertResponse,
    DispatchRecipient,
    LiveAlertsResponse,
)
from app.services import live_alerts_service
from app.utils.phone import mask_phone, normalize_phone
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/alerts", tags=["Alerts"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

AlertSeverityFilter = Literal["all", "low", "moderate", "high"]

_SEVERITY_LABELS_HI = {"low": "कम", "moderate": "मध्यम", "high": "उच्च"}


def _safe_normalize_phone(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return normalize_phone(value)
    except ValueError:
        return None


def _build_preview_text(alert: Any, channel: str, language: str) -> str:
    """Compose the simulated message / call script shown in the preview."""

    if language == "hi":
        severity = _SEVERITY_LABELS_HI.get(alert.severity, alert.severity)
        if channel == "voice_call":
            return (
                "[सिम्युलेटेड वॉइस कॉल स्क्रिप्ट — कोई कॉल नहीं की गई] "
                f"\"नमस्ते, यह जलसंकेत प्रोटोटाइप की डेमो कॉल है। {alert.title}. "
                f"{alert.message} क्षेत्र: {alert.area_name}. "
                "यह एक सिम्युलेटेड अलर्ट है, कोई आधिकारिक सरकारी चेतावनी नहीं। "
                "वास्तविक आपात स्थिति में 112 पर कॉल करें।\""
            )
        return (
            f"[सिम्युलेटेड SMS — भेजा नहीं गया] जलसंकेत डेमो अलर्ट ({severity}): "
            f"{alert.title}. {alert.message} क्षेत्र: {alert.area_name}. "
            "यह एक प्रोटोटाइप सिमुलेशन है, कोई आधिकारिक चेतावनी नहीं। "
            "वास्तविक आपात स्थिति में 112 पर कॉल करें।"
        )

    if channel == "voice_call":
        return (
            "[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED] "
            f"\"Hello, this is a JalSanket prototype demo call. {alert.title}. "
            f"{alert.message} Area: {alert.area_name}. "
            "This is a simulated alert, not an official government warning. "
            "In a real emergency, call 112.\""
        )
    return (
        f"[SIMULATED SMS — NOT SENT] JalSanket demo alert ({alert.severity}): "
        f"{alert.title}. {alert.message} Area: {alert.area_name}. "
        "This is a prototype simulation, not an official warning. "
        "For a real emergency, call 112."
    )


def _dispatch_response(row: AlertDispatch, alert_title: str) -> AlertDispatchResponse:
    try:
        raw = json.loads(row.recipients_json or "[]")
    except (TypeError, ValueError):
        raw = []
    recipients: list[DispatchRecipient] = []
    if isinstance(raw, list):
        for item in raw:
            if not isinstance(item, dict):
                continue
            recipients.append(
                DispatchRecipient(
                    name=str(item.get("name") or "Recipient"),
                    masked_phone=str(item.get("masked_phone") or ""),
                    is_self=bool(item.get("is_self")),
                )
            )
    return AlertDispatchResponse(
        id=row.id,
        alert_id=row.alert_id,
        alert_ref=f"sample:{row.alert_id}",
        alert_title=alert_title,
        alert_source="Sample prototype",
        channel=row.channel,
        status=row.status,
        recipients=recipients,
        recipient_count=row.recipient_count,
        preview_text=row.preview_text,
        created_at=row.created_at,
    )


def _live_dispatch_response(row: LiveAlertDispatch) -> AlertDispatchResponse:
    try:
        raw = json.loads(row.recipients_json or "[]")
    except (TypeError, ValueError):
        raw = []
    recipients: list[DispatchRecipient] = []
    if isinstance(raw, list):
        for item in raw:
            if not isinstance(item, dict):
                continue
            recipients.append(
                DispatchRecipient(
                    name=str(item.get("name") or "Recipient"),
                    masked_phone=str(item.get("masked_phone") or ""),
                    is_self=bool(item.get("is_self")),
                )
            )
    return AlertDispatchResponse(
        id=row.id,
        alert_id=None,
        alert_ref=row.alert_ref,
        alert_title=row.alert_title,
        alert_source=row.alert_source,
        channel=row.channel,
        status=row.status,
        recipients=recipients,
        recipient_count=row.recipient_count,
        preview_text=row.preview_text,
        created_at=row.created_at,
    )


def _created_ts(value: datetime) -> float:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.timestamp()


def _collect_recipients(
    db: Session, current_user: User, payload: AlertDispatchCreate
) -> list[dict[str, object]]:
    recipients: list[dict[str, object]] = []
    if payload.include_self:
        own_phone = _safe_normalize_phone(current_user.phone)
        if not own_phone:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "Add a valid phone number to your profile before including "
                    "yourself in a simulated dispatch."
                ),
            )
        recipients.append(
            {
                "name": current_user.name,
                "masked_phone": mask_phone(own_phone),
                "is_self": True,
            }
        )

    if payload.include_circle:
        members = db.scalars(
            select(CircleMember)
            .where(
                CircleMember.owner_user_id == current_user.id,
                CircleMember.phone.is_not(None),
            )
            .order_by(CircleMember.name.asc(), CircleMember.id.asc())
        )
        for member in members:
            member_phone = _safe_normalize_phone(member.phone)
            if not member_phone:
                continue
            recipients.append(
                {
                    "name": member.name,
                    "masked_phone": mask_phone(member_phone),
                    "is_self": False,
                }
            )

    if not recipients:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "No phone numbers are available for this simulation. Add a phone "
                "number to your profile or add a circle member with a phone number."
            ),
        )
    return recipients


@router.get(
    "",
    response_model=list[AlertResponse],
    summary="List legacy seeded sample alerts (newest first, optional severity filter)",
)
def list_alerts(
    db: DbSession,
    current_user: CurrentUser,
    severity: Annotated[AlertSeverityFilter, Query()] = "all",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[AlertResponse]:
    stmt = select(Alert)
    if severity != "all":
        stmt = stmt.where(Alert.severity == severity)
    rows = db.scalars(
        stmt.order_by(Alert.issued_at.desc(), Alert.id.desc()).limit(limit)
    )
    return [AlertResponse.model_validate(row) for row in rows]


@router.get(
    "/live",
    response_model=LiveAlertsResponse,
    summary="Live All-India alerts (NDMA SACHET with Open-Meteo rainfall fallback)",
    description=(
        "Returns active All-India alerts from the public NDMA SACHET feed "
        "(cached in-process for 15 minutes by default). Each alert carries its "
        "source, issuing authority, area, severity (low/moderate/high), type, "
        "validity window and reference. Optional `severity` and `q` (location or "
        "keyword) filters are applied server-side. If SACHET is temporarily "
        "unreachable the last cached snapshot may be shown as stale; without a "
        "usable snapshot the response falls back to clearly labelled live "
        "Open-Meteo rainfall signals, or an explicit `unavailable` payload with "
        "no invented alerts. This is not an official warning service; in an "
        "emergency call 112 and follow NDMA SACHET / local authority guidance."
    ),
)
def list_live_alerts(
    current_user: CurrentUser,
    severity: Annotated[AlertSeverityFilter, Query()] = "all",
    q: Annotated[str | None, Query(max_length=80)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
    refresh: Annotated[bool, Query()] = False,
) -> LiveAlertsResponse:
    return live_alerts_service.get_live_alerts(
        severity=severity,
        q=q,
        limit=limit,
        force_refresh=refresh,
    )


@router.get(
    "/dispatches",
    response_model=list[AlertDispatchResponse],
    summary="List your saved simulated dispatch previews (newest first)",
)
def list_dispatches(
    db: DbSession,
    current_user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[AlertDispatchResponse]:
    sample_rows = db.execute(
        select(AlertDispatch, Alert.title)
        .join(Alert, Alert.id == AlertDispatch.alert_id)
        .where(AlertDispatch.user_id == current_user.id)
        .order_by(AlertDispatch.created_at.desc(), AlertDispatch.id.desc())
        .limit(limit)
    ).all()
    live_rows = db.scalars(
        select(LiveAlertDispatch)
        .where(LiveAlertDispatch.user_id == current_user.id)
        .order_by(LiveAlertDispatch.created_at.desc(), LiveAlertDispatch.id.desc())
        .limit(limit)
    ).all()
    items = [_dispatch_response(row, title) for row, title in sample_rows]
    items.extend(_live_dispatch_response(row) for row in live_rows)
    items.sort(key=lambda item: (_created_ts(item.created_at), item.id), reverse=True)
    return items[:limit]


@router.post(
    "/live/{alert_ref}/dispatch",
    response_model=AlertDispatchResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a simulated dispatch preview for a live alert (nothing is sent)",
)
def simulate_live_dispatch(
    alert_ref: Annotated[str, Path(min_length=3, max_length=80)],
    payload: AlertDispatchCreate,
    db: DbSession,
    current_user: CurrentUser,
) -> AlertDispatchResponse:
    live_alert = live_alerts_service.find_live_alert(alert_ref)
    if live_alert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Live alert not found or no longer active.",
        )

    recipients = _collect_recipients(db, current_user, payload)
    now = datetime.now(timezone.utc)
    preview_text = _build_preview_text(
        live_alert, payload.channel, (current_user.preferred_language or "en").lower()
    )
    dispatch = LiveAlertDispatch(
        user_id=current_user.id,
        alert_ref=live_alert.ref,
        alert_title=live_alert.title,
        alert_source=live_alert.alert_source,
        channel=payload.channel,
        recipients_json=json.dumps(recipients, ensure_ascii=False),
        recipient_count=len(recipients),
        preview_text=preview_text,
        status="simulated",
        created_at=now,
    )
    db.add(dispatch)
    db.commit()
    db.refresh(dispatch)
    return _live_dispatch_response(dispatch)


@router.post(
    "/{alert_id}/dispatch",
    response_model=AlertDispatchResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a simulated SMS / voice-call dispatch preview (nothing is sent)",
)
def simulate_dispatch(
    alert_id: int,
    payload: AlertDispatchCreate,
    db: DbSession,
    current_user: CurrentUser,
) -> AlertDispatchResponse:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found."
        )

    recipients = _collect_recipients(db, current_user, payload)
    now = datetime.now(timezone.utc)
    preview_text = _build_preview_text(
        alert, payload.channel, (current_user.preferred_language or "en").lower()
    )
    dispatch = AlertDispatch(
        alert_id=alert.id,
        user_id=current_user.id,
        channel=payload.channel,
        recipients_json=json.dumps(recipients, ensure_ascii=False),
        recipient_count=len(recipients),
        preview_text=preview_text,
        status="simulated",
        created_at=now,
    )
    db.add(dispatch)
    db.commit()
    db.refresh(dispatch)
    return _dispatch_response(dispatch, alert.title)
