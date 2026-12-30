"""Structured help requests for the requester's own tracking (Phase 4).

Requests are private to the account that created them. Nothing is dispatched
to rescue teams or authorities, and statuses only reflect what the requester
themselves has marked.
"""

from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.help_request import HelpRequest
from app.models.user import User
from app.schemas.help_request import (
    HelpRequestCreate,
    HelpRequestResponse,
    HelpRequestStatusUpdate,
)
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/help-requests", tags=["Help Requests"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

HelpStatusFilter = Literal["all", "open", "resolved", "cancelled"]


def _get_owned_request(db: Session, user: User, request_id: int) -> HelpRequest:
    row = db.scalar(
        select(HelpRequest).where(
            HelpRequest.id == request_id,
            HelpRequest.user_id == user.id,
        )
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Help request not found."
        )
    return row


@router.get(
    "",
    response_model=list[HelpRequestResponse],
    summary="List your help requests (newest first, optional status filter)",
)
def list_help_requests(
    db: DbSession,
    current_user: CurrentUser,
    status_filter: Annotated[HelpStatusFilter, Query(alias="status")] = "all",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> list[HelpRequestResponse]:
    stmt = select(HelpRequest).where(HelpRequest.user_id == current_user.id)
    if status_filter != "all":
        stmt = stmt.where(HelpRequest.status == status_filter)
    rows = db.scalars(
        stmt.order_by(HelpRequest.created_at.desc(), HelpRequest.id.desc()).limit(limit)
    )
    return [HelpRequestResponse.model_validate(row) for row in rows]


@router.post(
    "",
    response_model=HelpRequestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a structured help request for your own tracking (not transmitted)",
)
def create_help_request(
    payload: HelpRequestCreate, db: DbSession, current_user: CurrentUser
) -> HelpRequestResponse:
    now = datetime.now(timezone.utc)
    row = HelpRequest(
        user_id=current_user.id,
        need_type=payload.need_type,
        severity=payload.severity,
        people_count=payload.people_count,
        area_name=payload.area_name,
        location_note=payload.location_note,
        details=payload.details,
        status="open",
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return HelpRequestResponse.model_validate(row)


@router.patch(
    "/{request_id}",
    response_model=HelpRequestResponse,
    summary="Update the status of your own help request (open / resolved / cancelled)",
)
def update_help_request_status(
    request_id: int,
    payload: HelpRequestStatusUpdate,
    db: DbSession,
    current_user: CurrentUser,
) -> HelpRequestResponse:
    row = _get_owned_request(db, current_user, request_id)
    row.status = payload.status
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return HelpRequestResponse.model_validate(row)
