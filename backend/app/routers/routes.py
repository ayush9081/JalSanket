"""Route-awareness endpoints (OSRM driving alternatives + hazard flags) and
free-text place search for the route planner (OpenStreetMap Nominatim proxy)."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.report import FloodReport
from app.models.user import User
from app.schemas.routes import (
    RouteFindRequest,
    RouteFindResponse,
    RouteGeocodeResponse,
    RoutePlace,
)
from app.services import geocode_service, routing_service
from app.services.geocode_service import GeocodeServiceError
from app.services.routing_service import HAZARD_CATEGORIES
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/routes", tags=["Safe Routes"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]
LanguageQuery = Annotated[
    Literal["en", "hi"] | None, Query(description="Label language: en or hi")
]


@router.get(
    "/geocode",
    response_model=RouteGeocodeResponse,
    summary="Search places by free text for route start/destination (OSM Nominatim proxy)",
    description=(
        "Returns up to six OpenStreetMap place suggestions in India for a free-text "
        "query (village, town, city or locality). Results are suggestions only and "
        "come from the public Nominatim service (Data © OpenStreetMap contributors). "
        "When Nominatim is unreachable the endpoint returns 503 so the UI can tell "
        "the user instead of inventing places."
    ),
)
def geocode_route_places(
    current_user: CurrentUser,
    q: Annotated[str, Query(min_length=2, max_length=120)],
    lang: LanguageQuery = None,
) -> RouteGeocodeResponse:
    language = lang or (
        current_user.preferred_language
        if current_user.preferred_language in ("en", "hi")
        else "en"
    )
    try:
        rows = geocode_service.search_route_places(q, language=language)
    except GeocodeServiceError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Place search is temporarily unavailable. Pick a quick location, "
                "click the map, or try again."
            ),
        ) from None
    return RouteGeocodeResponse(
        query=" ".join(q.split()),
        results=[RoutePlace(**row) for row in rows],
    )


@router.post(
    "/find",
    response_model=RouteFindResponse,
    summary="Find driving route alternatives and flag nearby reported hazards",
)
def find_routes(
    payload: RouteFindRequest,
    db: DbSession,
    current_user: CurrentUser,
) -> RouteFindResponse:
    # "Active" hazard pins = anything not rejected, in a road-hazard category.
    hazards = list(
        db.scalars(
            select(FloodReport)
            .where(
                FloodReport.status != "rejected",
                FloodReport.category.in_(HAZARD_CATEGORIES),
            )
            .order_by(FloodReport.created_at.desc(), FloodReport.id.desc())
        )
    )
    result = routing_service.find_routes(
        payload.start.model_dump(),
        payload.destination.model_dump(),
        hazards,
    )
    return RouteFindResponse(**result)
