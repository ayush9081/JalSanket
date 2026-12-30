"""Real-time rainfall alert engine endpoints (Feature 2).

Thresholds (24-hour rainfall): Low < 15 mm, Moderate 15-35 mm, High 35-60 mm,
Critical > 60 mm. Automatic alerts are created only at High or Critical from a
live Open-Meteo snapshot; manual Test Alerts are clearly simulated. All
endpoints require a signed-in account with a verified email address.

These routes are intentionally separate from the Phase 4 simulated ``/alerts``
table and its dispatch previews.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.alert_engine import (
    ActiveAlertsResponse,
    AlertEvaluateRequest,
    AlertEvaluationResponse,
    TestAlertRequest,
    TestAlertResponse,
)
from app.services import alert_engine as engine
from app.services.alert_engine import TestAlertCooldownError
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/alert-engine", tags=["Live alert engine (Feature 2)"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]


@router.get(
    "/active",
    response_model=ActiveAlertsResponse,
    summary="List active rainfall alerts for the signed-in user",
    description=(
        "Returns non-expired High/Critical rainfall alerts generated from live "
        "Open-Meteo snapshots for the signed-in user. Optionally filter by the "
        "selected area (lat + lng) or area_name. Expired alerts are swept "
        "lazily and never returned. Prototype indicator, not an official warning."
    ),
)
def active_alerts(
    db: DbSession,
    current_user: CurrentUser,
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> ActiveAlertsResponse:
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide both lat and lng, or neither.",
        )
    return engine.list_active_alerts(
        db, current_user, area_name=area_name, lat=lat, lng=lng
    )


@router.post(
    "/evaluate",
    response_model=AlertEvaluationResponse,
    summary="Evaluate live rainfall for an area and trigger/refresh alerts",
    description=(
        "Fetches the live Open-Meteo snapshot for the supplied area and "
        "classifies 24-hour rainfall into Low (<15 mm), Moderate (15-35 mm), "
        "High (35-60 mm) or Critical (>60 mm), using the larger of observed "
        "last-24h and forecast next-24h totals (recorded in rainfall_basis). "
        "At High or Critical a live alert is created/refreshed and an email is "
        "sent to the account plus verified Family Circle contacts, rate-limited "
        "by a per-area cooldown. If Open-Meteo is unreachable the labelled "
        "fallback estimate is returned but never creates or resolves an alert. "
        "This is a transparent rainfall-threshold prototype, not an official "
        "warning."
    ),
)
def evaluate_area(
    payload: AlertEvaluateRequest,
    db: DbSession,
    current_user: CurrentUser,
) -> AlertEvaluationResponse:
    return engine.evaluate_area(
        db,
        current_user,
        area_name=payload.area_name,
        lat=payload.lat,
        lng=payload.lng,
        force_refresh=payload.force_refresh,
    )


@router.post(
    "/test",
    response_model=TestAlertResponse,
    summary="Send a clearly labelled simulated Test Alert email",
    description=(
        "Sends a simulated High-level Test Alert email to the signed-in account "
        "and verified Family Circle contacts so users can check the alert email "
        "flow. No live weather is used, no real alert is created, and the email "
        "is clearly marked as a test. Rate-limited by alert_test_cooldown_seconds."
    ),
    responses={
        429: {
            "description": "Test Alert cooldown is active",
        }
    },
)
def send_test_alert(
    payload: TestAlertRequest,
    db: DbSession,
    current_user: CurrentUser,
) -> TestAlertResponse:
    try:
        return engine.send_test_alert(
            db,
            current_user,
            area_name=payload.area_name,
            lat=payload.lat,
            lng=payload.lng,
        )
    except TestAlertCooldownError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "test_alert_cooldown",
                "message": str(exc),
                "retry_after_seconds": exc.retry_after_seconds,
            },
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from None
