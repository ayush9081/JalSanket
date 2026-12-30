"""Feature 3 Bihar relief-camp / safe-shelter directory and helplines.

This is a transparent static reference directory kept deliberately separate
from the existing ``/api/shelters`` locator contract (its 18 sample prototype
rows stay untouched). It lists well-known public buildings and open grounds in
major and flood-prone Bihar districts with district, coordinates and honest
capacity/operational fields, plus published national and Bihar helpline
numbers for ``tel:`` quick-call links.

Nothing here is an official or live government camp list, and the endpoints
require a signed-in account with a verified email address.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.models.user import User
from app.schemas.safety_directory import HelplinesResponse, ReliefCampsResponse
from app.services import safety_directory as directory
from app.utils.security import get_current_verified_user

router = APIRouter(
    prefix="/safety-directory",
    tags=["Relief camps & helplines (Feature 3)"],
)

CurrentUser = Annotated[User, Depends(get_current_verified_user)]


@router.get(
    "",
    response_model=ReliefCampsResponse,
    summary="List Bihar relief camps / safe shelters and published helplines",
    description=(
        "Returns the transparent reference directory of public buildings and "
        "open grounds in major and flood-prone Bihar districts that may be used "
        "as relief camps or safe shelters, together with published national and "
        "Bihar emergency helpline numbers. Filter with ``district`` (name or "
        "slug) and optionally supply ``lat`` + ``lng`` to attach ``distance_km`` "
        "and sort nearest-first. Capacity is reported only when published "
        "(otherwise null / not_published) and operational status is never "
        "invented (always not_verified). This is not an official or live "
        "government camp list - confirm with the district administration or "
        "call 1070 before travelling."
    ),
)
def list_safety_directory(
    current_user: CurrentUser,
    district: Annotated[
        str | None, Query(max_length=60, description="Bihar district name or slug")
    ] = None,
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
) -> ReliefCampsResponse:
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide both lat and lng, or neither.",
        )
    return directory.camps_payload(district=district, lat=lat, lng=lng)


@router.get(
    "/camps",
    response_model=ReliefCampsResponse,
    summary="List Bihar relief camps / safe shelters (district filter + distance)",
    description=(
        "Same payload as GET /api/safety-directory: reference camps and safe "
        "shelters, district summaries, published helplines and the honest "
        "capacity/operational status labels. Optional ``district`` filter and "
        "``lat`` + ``lng`` for distance_km and nearest-first ordering."
    ),
)
def list_relief_camps(
    current_user: CurrentUser,
    district: Annotated[
        str | None, Query(max_length=60, description="Bihar district name or slug")
    ] = None,
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
) -> ReliefCampsResponse:
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide both lat and lng, or neither.",
        )
    return directory.camps_payload(district=district, lat=lat, lng=lng)


@router.get(
    "/helplines",
    response_model=HelplinesResponse,
    summary="Published national and Bihar emergency helpline numbers",
    description=(
        "Returns published Government of India and Government of Bihar helpline "
        "numbers for convenience, each with its official source URL and a "
        "``dial`` value suitable for a tel: link where a verified public number "
        "exists. The SDRF reference row carries no number because no clean "
        "statewide public Bihar SDRF helpline could be verified."
    ),
)
def list_helplines(current_user: CurrentUser) -> HelplinesResponse:
    return directory.helplines_payload()
