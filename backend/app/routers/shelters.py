"""Relief shelter listing (searchable / filterable) and admin updates."""

from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.shelter import Shelter
from app.models.user import User
from app.schemas.shelter import ShelterResponse, ShelterUpdateRequest
from app.services.geo import haversine_km
from app.utils.security import get_current_verified_user, require_admin

router = APIRouter(prefix="/shelters", tags=["Shelters"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]
CurrentAdmin = Annotated[User, Depends(require_admin)]

ShelterStatusFilter = Literal["all", "operational", "non_operational"]


@router.get(
    "",
    response_model=list[ShelterResponse],
    summary="List relief shelters (search by name/address, filter by status)",
)
def list_shelters(
    db: DbSession,
    current_user: CurrentUser,
    search: Annotated[str | None, Query(max_length=120)] = None,
    status_filter: Annotated[
        ShelterStatusFilter, Query(alias="status")
    ] = "all",
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
) -> list[ShelterResponse]:
    stmt = select(Shelter)
    if status_filter == "operational":
        stmt = stmt.where(Shelter.is_operational.is_(True))
    elif status_filter == "non_operational":
        stmt = stmt.where(Shelter.is_operational.is_(False))

    term = " ".join((search or "").split()).lower()
    if term:
        pattern = f"%{term}%"
        stmt = stmt.where(
            or_(
                func.lower(Shelter.name).like(pattern),
                func.lower(Shelter.address).like(pattern),
            )
        )

    rows = list(db.scalars(stmt.order_by(Shelter.name.asc(), Shelter.id.asc())))
    items: list[ShelterResponse] = []
    has_reference = lat is not None and lng is not None
    for row in rows:
        item = ShelterResponse.model_validate(row)
        if has_reference:
            item.distance_km = round(haversine_km(lat, lng, row.lat, row.lng), 2)
        items.append(item)

    if has_reference:
        items.sort(
            key=lambda s: (
                s.distance_km if s.distance_km is not None else 1e9,
                s.name.lower(),
            )
        )
    return items


@router.patch(
    "/{shelter_id}",
    response_model=ShelterResponse,
    summary="Update a shelter's status, capacity or available spaces (admin only)",
)
def update_shelter(
    shelter_id: int,
    payload: ShelterUpdateRequest,
    db: DbSession,
    current_admin: CurrentAdmin,
) -> ShelterResponse:
    """Persist live status/capacity changes and refresh `updated_at`.

    Status is stored through the existing columns (no schema change needed):
    `standby` => `is_operational=False`, `full` => `is_operational=True` and
    `available_spots=0`, `operational` => `is_operational=True` with spaces
    left positive or unknown.

    Only accounts with the `admin` role may call this endpoint; regular users
    receive `403 Forbidden`.
    """
    _ = current_admin  # dependency enforces the admin role
    row = db.get(Shelter, shelter_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Shelter not found."
        )

    provided = payload.model_fields_set
    if "capacity" in provided:
        row.capacity = payload.capacity
    if "available_spots" in provided:
        row.available_spots = payload.available_spots

    if payload.status is not None:
        if payload.status == "standby":
            row.is_operational = False
        elif payload.status == "full":
            row.is_operational = True
            row.available_spots = 0
        else:  # operational
            row.is_operational = True
            if row.available_spots == 0:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail={
                        "code": "shelter_operational_needs_space",
                        "message": (
                            "An operational shelter needs available spaces "
                            "greater than zero (or unknown availability). Enter "
                            "spaces or choose Full."
                        ),
                    },
                )

    if (
        row.capacity is not None
        and row.available_spots is not None
        and row.available_spots > row.capacity
    ):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "shelter_capacity_conflict",
                "message": "Available spaces cannot exceed total capacity.",
            },
        )

    # Explicit assignment guarantees updated_at moves even when the same
    # values are re-saved (SQLAlchemy onupdate only fires on real UPDATEs).
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return ShelterResponse.model_validate(row)
