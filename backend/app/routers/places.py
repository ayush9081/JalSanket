"""Unified India-wide place search and reverse geocoding.

The frontend uses these endpoints for every place input (shared location
picker, safe-route endpoints, timeline area filter, reports, family circle and
help requests). Search uses Photon (fuzzy, India-bbox biased, landmark-ready)
first and automatically falls back to merged OpenStreetMap Nominatim and
Open-Meteo geocoding with India-only results and small-settlement support.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.models.user import User
from app.schemas.weather import (
    GeocodeResponse,
    PlaceResult,
    ReverseGeocodeResponse,
)
from app.services import geocode_service
from app.services.geocode_service import GeocodeServiceError
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/places", tags=["Places"])

CurrentUser = Annotated[User, Depends(get_current_verified_user)]
LanguageQuery = Annotated[
    Literal["en", "hi"] | None, Query(description="Label language: en or hi")
]


def _resolve_language(lang: str | None, current_user: User) -> str:
    if lang in ("en", "hi"):
        return lang
    preferred = getattr(current_user, "preferred_language", None)
    return preferred if preferred in ("en", "hi") else "en"


@router.get(
    "/search",
    response_model=GeocodeResponse,
    summary="Search Indian places (villages, localities, landmarks, towns and cities)",
    description=(
        "Uses Photon (OpenStreetMap-based, fuzzy/typo-tolerant and India-bbox "
        "biased) for India-wide suggestions including landmarks, sectors, "
        "chowks, colleges, villages and cities. Falls back automatically to "
        "merged OpenStreetMap Nominatim and Open-Meteo geocoding when Photon "
        "is empty or unavailable. Results are cached and deduplicated; when "
        "every source fails the endpoint returns 503 instead of inventing "
        "places. Data © OpenStreetMap contributors, Photon and Open-Meteo."
    ),
)
def search_places(
    current_user: CurrentUser,
    q: Annotated[str, Query(min_length=2, max_length=120)],
    lang: LanguageQuery = None,
    limit: Annotated[int, Query(ge=1, le=10)] = 8,
) -> GeocodeResponse:
    language = _resolve_language(lang, current_user)
    try:
        rows, meta = geocode_service.search_places_with_meta(
            q, count=limit, language=language
        )
    except GeocodeServiceError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Place search is temporarily unavailable. Pick a quick location, "
                "click the map, or try again."
            ),
        ) from None
    return GeocodeResponse(
        query=" ".join(q.split()),
        results=[PlaceResult(**row) for row in rows],
        sources=list(meta.get("sources") or []),
        degraded=bool(meta.get("degraded")),
    )


@router.get(
    "/reverse",
    response_model=ReverseGeocodeResponse,
    summary="Resolve coordinates to a nearby Indian village, locality or town",
    description=(
        "Converts GPS coordinates or a map pin into a human-readable area name "
        "using OpenStreetMap Nominatim reverse geocoding. Returns ``place=null`` "
        "when no Indian settlement is found; returns 503 only when the upstream "
        "reverse service is unreachable."
    ),
)
def reverse_place(
    current_user: CurrentUser,
    lat: Annotated[float, Query(ge=-90, le=90, description="Latitude (WGS84)")],
    lng: Annotated[float, Query(ge=-180, le=180, description="Longitude (WGS84)")],
    lang: LanguageQuery = None,
) -> ReverseGeocodeResponse:
    language = _resolve_language(lang, current_user)
    try:
        row = geocode_service.reverse_place(lat, lng, language=language)
    except GeocodeServiceError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Reverse place lookup is temporarily unavailable.",
        ) from None
    return ReverseGeocodeResponse(
        lat=round(float(lat), 5),
        lng=round(float(lng), 5),
        place=PlaceResult(**row) if row else None,
    )
