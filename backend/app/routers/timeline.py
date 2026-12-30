"""Chronological community timeline (newest first)."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.timeline import TimelineEvent
from app.models.user import User
from app.schemas.timeline import TimelineEventResponse
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/timeline", tags=["Timeline"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

TimelineEventFilter = Literal[
    "all", "alert", "rainfall", "report", "risk_change", "admin_update"
]


@router.get(
    "",
    response_model=list[TimelineEventResponse],
    summary="List timeline events (newest first, optional area / event_type filters)",
)
def list_timeline(
    db: DbSession,
    current_user: CurrentUser,
    area: Annotated[str | None, Query(max_length=120)] = None,
    event_type: Annotated[TimelineEventFilter, Query()] = "all",
    limit: Annotated[int, Query(ge=1, le=200)] = 60,
) -> list[TimelineEventResponse]:
    stmt = select(TimelineEvent)
    if event_type != "all":
        stmt = stmt.where(TimelineEvent.event_type == event_type)
    cleaned_area = " ".join((area or "").split())
    if cleaned_area:
        stmt = stmt.where(TimelineEvent.area_name.ilike(f"%{cleaned_area}%"))

    rows = db.scalars(
        stmt.order_by(TimelineEvent.timestamp.desc(), TimelineEvent.id.desc()).limit(limit)
    )
    return [TimelineEventResponse.model_validate(row) for row in rows]
