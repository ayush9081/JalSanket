"""Feature 2 real-time alert engine.

Evaluates live Open-Meteo rainfall for a user's selected area and creates an
automatic alert at High or Critical rainfall:

    Low       < 15 mm
    Moderate  15 - 35 mm   (15 <= value < 35)
    High      35 - 60 mm   (35 <= value <= 60)
    Critical  > 60 mm

The evaluated value is the larger of the last-24h observed rainfall and the
next-24h forecast rainfall, and the response records which basis won so the UI
can be honest about observed vs forecast. Alerts are created only from a live
Open-Meteo snapshot (``data_source == "live_open_meteo"``); a labelled
``fallback_estimate`` never creates, updates or resolves a real alert.

Automatic High/Critical alert emails go to the account holder and verified
Family Circle contacts, and are rate-limited per user + area by a cooldown.
Manual Test Alerts use a clearly simulated High level and their own cooldown.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.alert_engine import RainfallAlert
from app.models.user import User
from app.schemas.alert_engine import (
    ActiveAlertResponse,
    ActiveAlertsResponse,
    AlertEmailDeliveryResponse,
    AlertEvaluationResponse,
    AlertLevel,
    AreaFilter,
    TestAlertResponse,
)
from app.services.alert_notifications import (
    cooldown_remaining_seconds,
    deliver_alert_emails,
    record_alert_notification,
    select_alert_recipients,
)
from app.services.email_verification import as_utc, utcnow
from app.services.weather_service import fetch_weather_with_meta

# Rainfall thresholds (24-hour total, mm). See module docstring for bands.
ALERT_THRESHOLDS: dict[str, float] = {
    "moderate_min_mm": 15.0,
    "high_min_mm": 35.0,
    "critical_min_mm": 60.0,
}
AUTO_ALERT_LEVELS: tuple[str, ...] = ("high", "critical")
LEVEL_ORDER: dict[str, int] = {
    "low": 0,
    "moderate": 1,
    "high": 2,
    "critical": 3,
}

TEST_ALERT_LEVEL = "high"
TEST_ALERT_RAINFALL_MM = 42.0
TEST_ALERT_NOTE = (
    "Simulated test alert for checking the alert panel and email delivery. "
    "No real alert is active and no live weather data is used."
)


class TestAlertCooldownError(RuntimeError):
    """Raised when the manual Test Alert button is clicked too soon again."""

    def __init__(self, retry_after_seconds: int) -> None:
        self.retry_after_seconds = max(1, int(retry_after_seconds))
        super().__init__(
            f"Please wait {self.retry_after_seconds} seconds before sending "
            "another Test Alert."
        )


def area_key_for(lat: float, lng: float) -> str:
    """Stable coordinate key matching the weather cache rounding."""
    return f"{round(float(lat), 3):.3f},{round(float(lng), 3):.3f}"


def classify_rainfall_mm(value: float) -> AlertLevel:
    """Classify a 24-hour rainfall total (mm) into the four alert bands."""
    amount = max(0.0, float(value))
    if amount < ALERT_THRESHOLDS["moderate_min_mm"]:
        return "low"
    if amount < ALERT_THRESHOLDS["high_min_mm"]:
        return "moderate"
    if amount <= ALERT_THRESHOLDS["critical_min_mm"]:
        return "high"
    return "critical"


def thresholds_payload() -> dict[str, float]:
    return dict(ALERT_THRESHOLDS)


def evaluate_weather_snapshot(snapshot: dict) -> dict[str, object]:
    """Turn a weather snapshot into rainfall / level evaluation fields."""
    rainfall = snapshot.get("rainfall") or {}
    observed = round(max(0.0, float(rainfall.get("last_24h_mm") or 0.0)), 1)
    forecast = round(max(0.0, float(rainfall.get("next_24h_mm") or 0.0)), 1)
    if forecast > observed:
        basis = "next_24h"
        value = forecast
    else:
        basis = "last_24h"
        value = observed
    level = classify_rainfall_mm(value)
    data_source = str(snapshot.get("data_source") or "fallback_estimate")
    return {
        "level": level,
        "rainfall_mm": round(float(value), 1),
        "observed_24h_mm": observed,
        "forecast_24h_mm": forecast,
        "rainfall_basis": basis,
        "data_source": data_source,
        "is_live": data_source == "live_open_meteo",
        "fetched_at": str(snapshot.get("fetched_at") or utcnow().isoformat()),
        "fallback_reason": snapshot.get("fallback_reason"),
    }


def _sweep_expired_alerts(db: Session, user_id: int, now: datetime) -> None:
    rows = list(
        db.scalars(
            select(RainfallAlert).where(
                RainfallAlert.user_id == user_id,
                RainfallAlert.status == "active",
            )
        )
    )
    changed = False
    for row in rows:
        if as_utc(row.expires_at) <= now:
            row.status = "expired"
            row.updated_at = now
            changed = True
    if changed:
        db.flush()


def _active_alerts_for_user(
    db: Session,
    user_id: int,
    *,
    area_name: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    now: datetime | None = None,
) -> list[RainfallAlert]:
    moment = now or utcnow()
    _sweep_expired_alerts(db, user_id, moment)
    rows = list(
        db.scalars(
            select(RainfallAlert)
            .where(
                RainfallAlert.user_id == user_id,
                RainfallAlert.status == "active",
            )
            .order_by(RainfallAlert.triggered_at.desc(), RainfallAlert.id.desc())
        )
    )
    if lat is not None and lng is not None:
        key = area_key_for(lat, lng)
        rows = [row for row in rows if row.area_key == key]
    elif area_name:
        cleaned = " ".join(str(area_name).split()).lower()
        rows = [row for row in rows if row.area_name.strip().lower() == cleaned]
    return rows


def list_active_alerts(
    db: Session,
    user: User,
    *,
    area_name: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> ActiveAlertsResponse:
    now = utcnow()
    rows = _active_alerts_for_user(
        db, user.id, area_name=area_name, lat=lat, lng=lng, now=now
    )
    db.commit()
    area_filter = None
    if area_name or (lat is not None and lng is not None):
        area_filter = AreaFilter(
            area_name=" ".join(area_name.split()) if area_name else None,
            lat=lat,
            lng=lng,
        )
    return ActiveAlertsResponse(
        generated_at=now,
        count=len(rows),
        alerts=[ActiveAlertResponse.model_validate(row) for row in rows],
        area_filter=area_filter,
        thresholds=thresholds_payload(),
        auto_alert_levels=list(AUTO_ALERT_LEVELS),
        active_window_minutes=max(1, int(settings.alert_active_window_minutes)),
        cooldown_minutes=max(0, int(settings.alert_email_cooldown_minutes)),
    )


def _attempt_automatic_email(
    db: Session,
    *,
    user: User,
    alert_row: RainfallAlert,
    area_key: str,
    area_name: str,
    level: str,
    rainfall_mm: float,
    observed_24h_mm: float,
    forecast_24h_mm: float,
    rainfall_basis: str,
    now: datetime,
) -> tuple[dict[str, object] | None, str | None, int]:
    """Send one automatic alert email if cooldown allows.

    Returns ``(delivery_result, skipped_reason, cooldown_remaining)``.
    """
    remaining = cooldown_remaining_seconds(
        db, user_id=user.id, kind="automatic", area_key=area_key
    )
    if remaining > 0:
        return None, "cooldown", remaining

    recipients = select_alert_recipients(db, user)
    delivery = deliver_alert_emails(
        user=user,
        level=level,
        rainfall_mm=rainfall_mm,
        observed_24h_mm=observed_24h_mm,
        forecast_24h_mm=forecast_24h_mm,
        rainfall_basis=rainfall_basis,
        area_name=area_name,
        is_test=False,
        recipients=recipients,
    )
    record_alert_notification(
        db,
        user=user,
        alert_id=alert_row.id,
        kind="automatic",
        area_key=area_key,
        area_name=area_name,
        level=level,
        delivery=delivery,
    )
    alert_row.last_email_status = str(delivery.get("status") or "failed")
    if delivery.get("status") in ("sent", "partial"):
        alert_row.last_notified_at = now
    return delivery, None, 0


def evaluate_area(
    db: Session,
    user: User,
    *,
    area_name: str,
    lat: float,
    lng: float,
    force_refresh: bool = False,
) -> AlertEvaluationResponse:
    """Evaluate live rainfall for ``user`` + area, creating/resolving alerts."""
    now = utcnow()
    cleaned_area = " ".join(str(area_name).split())
    lat_f = float(lat)
    lng_f = float(lng)
    key = area_key_for(lat_f, lng_f)

    snapshot, _cache_meta = fetch_weather_with_meta(
        lat_f, lng_f, force_refresh=force_refresh
    )
    metrics = evaluate_weather_snapshot(snapshot)
    level = str(metrics["level"])
    is_live = bool(metrics["is_live"])

    _sweep_expired_alerts(db, user.id, now)
    active_for_key = list(
        db.scalars(
            select(RainfallAlert)
            .where(
                RainfallAlert.user_id == user.id,
                RainfallAlert.area_key == key,
                RainfallAlert.status == "active",
            )
            .order_by(RainfallAlert.triggered_at.desc(), RainfallAlert.id.desc())
        )
    )
    existing = active_for_key[0] if active_for_key else None
    # Defensive: keep at most one active row per user + coordinate key.
    for duplicate in active_for_key[1:]:
        duplicate.status = "resolved"
        duplicate.resolved_at = now
        duplicate.updated_at = now

    alert_created = False
    alert_resolved = False
    email_result: dict[str, object] | None = None
    skipped_reason: str | None = None
    cooldown_remaining = 0
    alert_row: RainfallAlert | None = existing

    if not is_live:
        # A fallback estimate is never presented as live weather and must not
        # create, update or resolve an alert.
        skipped_reason = None
        alert_row = existing
    elif level in ("low", "moderate"):
        if existing is not None:
            existing.status = "resolved"
            existing.resolved_at = now
            existing.updated_at = now
            alert_resolved = True
            alert_row = None
        else:
            alert_row = None
    else:
        expiry = now + timedelta(
            minutes=max(1, int(settings.alert_active_window_minutes))
        )
        if existing is not None:
            previous_level = existing.level
            existing.area_name = cleaned_area
            existing.lat = lat_f
            existing.lng = lng_f
            existing.level = level
            existing.rainfall_mm = float(metrics["rainfall_mm"])
            existing.observed_24h_mm = float(metrics["observed_24h_mm"])
            existing.forecast_24h_mm = float(metrics["forecast_24h_mm"])
            existing.rainfall_basis = str(metrics["rainfall_basis"])
            existing.data_source = str(metrics["data_source"])
            existing.is_live = True
            existing.updated_at = now
            existing.expires_at = expiry
            existing.resolved_at = None
            alert_row = existing
            escalated = LEVEL_ORDER[level] > LEVEL_ORDER.get(previous_level, 0)
            if not escalated:
                skipped_reason = "not_required"
        else:
            alert_row = RainfallAlert(
                user_id=user.id,
                area_key=key,
                area_name=cleaned_area,
                lat=lat_f,
                lng=lng_f,
                level=level,
                rainfall_mm=float(metrics["rainfall_mm"]),
                observed_24h_mm=float(metrics["observed_24h_mm"]),
                forecast_24h_mm=float(metrics["forecast_24h_mm"]),
                rainfall_basis=str(metrics["rainfall_basis"]),
                data_source=str(metrics["data_source"]),
                is_live=True,
                status="active",
                triggered_at=now,
                updated_at=now,
                expires_at=expiry,
                created_at=now,
            )
            db.add(alert_row)
            db.flush()
            alert_created = True

        if alert_row is not None and skipped_reason != "not_required":
            (
                email_result,
                skipped_reason,
                cooldown_remaining,
            ) = _attempt_automatic_email(
                db,
                user=user,
                alert_row=alert_row,
                area_key=key,
                area_name=cleaned_area,
                level=level,
                rainfall_mm=float(metrics["rainfall_mm"]),
                observed_24h_mm=float(metrics["observed_24h_mm"]),
                forecast_24h_mm=float(metrics["forecast_24h_mm"]),
                rainfall_basis=str(metrics["rainfall_basis"]),
                now=now,
            )

    db.commit()
    if alert_row is not None:
        db.refresh(alert_row)
    active_rows = _active_alerts_for_user(
        db, user.id, lat=lat_f, lng=lng_f, now=now
    )

    return AlertEvaluationResponse(
        evaluated_at=now,
        area_name=cleaned_area,
        lat=lat_f,
        lng=lng_f,
        level=level,  # type: ignore[arg-type]
        rainfall_mm=float(metrics["rainfall_mm"]),
        observed_24h_mm=float(metrics["observed_24h_mm"]),
        forecast_24h_mm=float(metrics["forecast_24h_mm"]),
        rainfall_basis=str(metrics["rainfall_basis"]),  # type: ignore[arg-type]
        thresholds=thresholds_payload(),
        data_source=str(metrics["data_source"]),
        is_live=is_live,
        fetched_at=str(metrics["fetched_at"]),
        fallback_reason=(
            str(metrics["fallback_reason"])
            if metrics["fallback_reason"] is not None
            else None
        ),
        auto_alert_eligible=is_live and level in AUTO_ALERT_LEVELS,
        alert_created=alert_created,
        alert_resolved=alert_resolved,
        alert=(
            ActiveAlertResponse.model_validate(alert_row)
            if alert_row is not None and alert_row.status == "active"
            else None
        ),
        active_alerts=[
            ActiveAlertResponse.model_validate(row) for row in active_rows
        ],
        email=(
            AlertEmailDeliveryResponse(**email_result)  # type: ignore[arg-type]
            if email_result is not None
            else None
        ),
        email_skipped_reason=skipped_reason,  # type: ignore[arg-type]
        cooldown_remaining_seconds=cooldown_remaining,
    )


def send_test_alert(
    db: Session,
    user: User,
    *,
    area_name: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> TestAlertResponse:
    """Send a clearly labelled simulated Test Alert email (rate-limited)."""
    now = utcnow()
    remaining = cooldown_remaining_seconds(db, user_id=user.id, kind="test")
    if remaining > 0:
        raise TestAlertCooldownError(remaining)

    cleaned_area = " ".join(str(area_name or "").split()) or settings.default_city_name
    lat_f = float(lat) if lat is not None else float(settings.default_lat)
    lng_f = float(lng) if lng is not None else float(settings.default_lng)
    key = area_key_for(lat_f, lng_f)

    recipients = select_alert_recipients(db, user)
    delivery = deliver_alert_emails(
        user=user,
        level=TEST_ALERT_LEVEL,
        rainfall_mm=TEST_ALERT_RAINFALL_MM,
        observed_24h_mm=TEST_ALERT_RAINFALL_MM,
        forecast_24h_mm=0.0,
        rainfall_basis="last_24h",
        area_name=cleaned_area,
        is_test=True,
        recipients=recipients,
    )
    record_alert_notification(
        db,
        user=user,
        alert_id=None,
        kind="test",
        area_key=key,
        area_name=cleaned_area,
        level=TEST_ALERT_LEVEL,
        delivery=delivery,
    )
    db.commit()
    return TestAlertResponse(
        generated_at=now,
        area_name=cleaned_area,
        rainfall_mm=TEST_ALERT_RAINFALL_MM,
        thresholds=thresholds_payload(),
        note=TEST_ALERT_NOTE,
        test_cooldown_seconds=max(0, int(settings.alert_test_cooldown_seconds)),
        email=AlertEmailDeliveryResponse(**delivery),  # type: ignore[arg-type]
    )
