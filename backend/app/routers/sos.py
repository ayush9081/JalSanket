"""Feature 3 Emergency SOS and "I'm Safe" check-in endpoints.

* ``POST /api/sos/trigger`` records an Emergency SOS (status, optional message,
  optional GPS coordinates), updates the user's own safety status and emails a
  copy to the account holder plus verified Family Circle contacts.
* ``POST /api/sos/safe`` records an "I'm Safe" check-in the same way.
* ``GET /api/sos/status`` returns the latest check-ins, own safety status and
  live cooldown countdowns.

Nothing here contacts police, NDRF, ambulances or any emergency responder, and
both endpoints require a signed-in account with a verified email address.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.sos import (
    SosActionResponse,
    SosSafeRequest,
    SosStatusResponse,
    SosTriggerRequest,
)
from app.services import sos_service
from app.services.sos_service import SosCooldownError
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/sos", tags=["Emergency SOS (Feature 3)"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

_COOLDOWN_RESPONSES = {
    429: {
        "description": "SOS or I'm Safe cooldown is active (duplicate-tap guard)",
    }
}


def _cooldown_http_error(exc: SosCooldownError) -> HTTPException:
    code = "sos_cooldown" if exc.event_type == "sos" else "safe_cooldown"
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail={
            "code": code,
            "message": str(exc),
            "retry_after_seconds": exc.retry_after_seconds,
        },
        headers={"Retry-After": str(exc.retry_after_seconds)},
    )


@router.get(
    "/status",
    response_model=SosStatusResponse,
    summary="Latest SOS / I'm Safe check-ins, safety status and cooldowns",
    description=(
        "Returns the signed-in user's own safety status, their latest SOS and "
        "I'm Safe check-ins, the five most recent check-in events, the configured "
        "cooldown windows and any remaining cooldown seconds. Honest delivery "
        "fields show whether email was sent, partially sent, failed or not "
        "configured. Nothing is dispatched to emergency responders."
    ),
)
def sos_status(db: DbSession, current_user: CurrentUser) -> SosStatusResponse:
    return sos_service.get_status(db, current_user)


@router.post(
    "/trigger",
    response_model=SosActionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Trigger an Emergency SOS (saved + emailed to verified contacts)",
    description=(
        "Saves an Emergency SOS event with an optional message and optional GPS "
        "coordinates (when GPS is unavailable omit both coordinates; the event "
        "is still saved with location_status='unavailable'). Updates the user's "
        "own safety status to 'need_help' and emails the account holder plus "
        "verified Family Circle contacts through the configured email provider. "
        "Delivery status is reported honestly (sent / partial / failed / "
        "unconfigured). A short per-user cooldown guards against accidental "
        "duplicate taps and returns HTTP 429 with Retry-After. This prototype "
        "does NOT dispatch police, NDRF, ambulances or any emergency responder "
        "- call 112 in immediate danger."
    ),
    responses=_COOLDOWN_RESPONSES,
)
def trigger_sos(
    payload: SosTriggerRequest,
    db: DbSession,
    current_user: CurrentUser,
) -> SosActionResponse:
    try:
        return sos_service.create_checkin(
            db,
            current_user,
            event_type="sos",
            message=payload.message,
            lat=payload.lat,
            lng=payload.lng,
        )
    except SosCooldownError as exc:
        raise _cooldown_http_error(exc) from None


@router.post(
    "/safe",
    response_model=SosActionResponse,
    status_code=status.HTTP_201_CREATED,
    summary='Send an "I\'m Safe" check-in (saved + emailed to verified contacts)',
    description=(
        "Saves an \"I'm Safe\" check-in with an optional message and optional GPS "
        "coordinates (gracefully stored with location_status='unavailable' when "
        "GPS is not available). Updates the user's own safety status to 'safe' "
        "and emails the account holder plus verified Family Circle contacts, "
        "reporting delivery status honestly. Uses its own short cooldown, "
        "separate from the Emergency SOS cooldown, so marking yourself safe right "
        "after an SOS works. Nothing is sent to emergency responders."
    ),
    responses=_COOLDOWN_RESPONSES,
)
def send_safe_checkin(
    payload: SosSafeRequest,
    db: DbSession,
    current_user: CurrentUser,
) -> SosActionResponse:
    try:
        return sos_service.create_checkin(
            db,
            current_user,
            event_type="safe",
            message=payload.message,
            lat=payload.lat,
            lng=payload.lng,
        )
    except SosCooldownError as exc:
        raise _cooldown_http_error(exc) from None
