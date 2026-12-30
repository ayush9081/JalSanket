"""Weather overview, place search and saved-location endpoints."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.location import SavedLocation
from app.models.report import FloodReport
from app.models.shelter import Shelter
from app.models.user import User
from app.schemas.location import (
    SavedLocationCreate,
    SavedLocationResponse,
    SavedLocationUpdate,
)
from app.schemas.report import FloodReportResponse
from app.schemas.shelter import ShelterResponse
from app.schemas.weather import (
    AIAnalysis,
    CurrentWeather,
    GeocodeResponse,
    HourlyForecastPoint,
    LiveWeatherLocation,
    LiveWeatherResponse,
    LocationInfo,
    PlaceResult,
    RainfallSummary,
    ReportsSummary,
    RiskIndicator,
    WeatherAttribution,
    WeatherCacheInfo,
    WeatherOverviewResponse,
    WeatherSnapshot,
)
from app.services.ai_service import generate_analysis
from app.services.geo import haversine_km
from app.services.weather_service import (
    WeatherServiceError,
    compute_risk_indicator,
    fetch_weather,
    fetch_weather_with_meta,
    search_places,
)
from app.utils.security import get_current_verified_user

router = APIRouter(tags=["Weather & Locations"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]
LanguageQuery = Annotated[Literal["en", "hi"] | None, Query(description="Response language: en or hi")]

MAX_SAVED_LOCATIONS = 20
NEARBY_SHELTER_LIMIT = 4
NEARBY_REPORT_LIMIT = 6


def _clean_area_name(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.split())
    return cleaned[:120] or None


def _with_distance(item, lat: float, lng: float, item_lat: float, item_lng: float) -> None:
    item.distance_km = round(haversine_km(lat, lng, item_lat, item_lng), 2)


# ---------------------------------------------------------------------------
# Live weather (Open-Meteo) — public, compact, cached 10 minutes
# ---------------------------------------------------------------------------
@router.get(
    "/weather/live",
    response_model=LiveWeatherResponse,
    summary="Live rainfall, temperature, wind and 24 h forecast (Open-Meteo)",
    description=(
        "Returns real-time Open-Meteo conditions (temperature, apparent "
        "temperature, humidity, rainfall, wind, cloud cover, weather code) plus "
        "24 h rainfall history, 24 h rainfall forecast and hourly forecast for "
        "the requested coordinates. When no coordinates are sent it defaults to "
        "Bhagalpur's Ganga riverside ward. Live snapshots are cached in-process "
        "for WEATHER_CACHE_TTL_SECONDS (10 minutes by default). If Open-Meteo is "
        "unreachable, a clearly labelled fallback estimate is returned with "
        "is_live=false and fallback_reason set. No account is required; this "
        "endpoint exposes no user data. It is not an official flood warning."
    ),
)
def live_weather(
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> LiveWeatherResponse:
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "incomplete_coordinates",
                "message": (
                    "Provide both lat and lng, or neither to use the default "
                    "location (Bhagalpur's Ganga riverside ward)."
                ),
            },
        )

    using_default = lat is None and lng is None
    if using_default:
        lat = float(settings.live_weather_default_lat)
        lng = float(settings.live_weather_default_lng)
    clean_area = _clean_area_name(area_name)
    if using_default:
        clean_area = clean_area or settings.live_weather_default_area_name

    snapshot, cache_meta = fetch_weather_with_meta(float(lat), float(lng))
    is_live = snapshot.get("data_source") == "live_open_meteo"

    return LiveWeatherResponse(
        location=LiveWeatherLocation(
            area_name=clean_area,
            lat=float(lat),
            lng=float(lng),
            timezone=snapshot.get("timezone"),
            timezone_abbreviation=snapshot.get("timezone_abbreviation"),
            is_default=using_default,
        ),
        data_source=snapshot["data_source"],
        is_live=is_live,
        current=CurrentWeather(**snapshot["current"]),
        rainfall=RainfallSummary(**snapshot["rainfall"]),
        hourly=[HourlyForecastPoint(**point) for point in snapshot["hourly"]],
        fetched_at=snapshot["fetched_at"],
        fallback_reason=snapshot.get("fallback_reason"),
        cache=WeatherCacheInfo(**cache_meta),
        attribution=WeatherAttribution(),
    )


# ---------------------------------------------------------------------------
# Weather overview
# ---------------------------------------------------------------------------
@router.get(
    "/weather/overview",
    response_model=WeatherOverviewResponse,
    summary="Weather, prototype risk, AI analysis, nearby shelters and recent reports",
    description=(
        "Returns live Open-Meteo weather (or a clearly labelled seasonal estimate "
        "when Open-Meteo is unreachable), a transparent prototype risk indicator, "
        "a bilingual plain-language analysis, the nearest operational shelters and "
        "the nearest active community reports. None of this is an official flood warning."
    ),
)
def weather_overview(
    db: DbSession,
    current_user: CurrentUser,
    lat: Annotated[float, Query(ge=-90, le=90, description="Latitude (WGS84)")],
    lng: Annotated[float, Query(ge=-180, le=180, description="Longitude (WGS84)")],
    area_name: Annotated[str | None, Query(max_length=120)] = None,
    lang: LanguageQuery = None,
) -> WeatherOverviewResponse:
    clean_area = _clean_area_name(area_name)
    language = lang or (
        current_user.preferred_language
        if current_user.preferred_language in ("en", "hi")
        else "en"
    )

    weather = fetch_weather(lat, lng)
    risk = compute_risk_indicator(weather)
    analysis = generate_analysis(
        location={"area_name": clean_area, "lat": lat, "lng": lng},
        weather=weather,
        risk=risk,
        language=language,
    )

    # Nearby shelters: operational ones first, then by distance.
    shelter_items: list[ShelterResponse] = []
    for row in db.scalars(select(Shelter)):
        item = ShelterResponse.model_validate(row)
        _with_distance(item, lat, lng, row.lat, row.lng)
        shelter_items.append(item)
    shelter_items.sort(
        key=lambda s: (not s.is_operational, s.distance_km if s.distance_km is not None else 1e9)
    )
    nearby_shelters = shelter_items[:NEARBY_SHELTER_LIMIT]

    # Community reports: recent + nearest non-rejected reports, with honest counts.
    reports = list(db.scalars(select(FloodReport)))
    summary = ReportsSummary(
        total=len(reports),
        active=sum(1 for r in reports if r.status in ("verified", "unverified")),
        verified=sum(1 for r in reports if r.status == "verified"),
        unverified=sum(1 for r in reports if r.status == "unverified"),
        rejected=sum(1 for r in reports if r.status == "rejected"),
    )
    report_items: list[FloodReportResponse] = []
    for row in reports:
        if row.status == "rejected":
            continue
        item = FloodReportResponse.model_validate(row)
        _with_distance(item, lat, lng, row.lat, row.lng)
        report_items.append(item)
    report_items.sort(
        key=lambda r: (r.distance_km if r.distance_km is not None else 1e9, r.created_at.timestamp() * -1)
    )
    recent_reports = report_items[:NEARBY_REPORT_LIMIT]

    return WeatherOverviewResponse(
        location=LocationInfo(
            area_name=clean_area,
            lat=lat,
            lng=lng,
            timezone=weather.get("timezone"),
            timezone_abbreviation=weather.get("timezone_abbreviation"),
        ),
        weather=WeatherSnapshot(**weather),
        risk_indicator=RiskIndicator(**risk),
        ai_analysis=AIAnalysis(**analysis),
        nearby_shelters=nearby_shelters,
        recent_reports=recent_reports,
        reports_summary=summary,
        generated_at=weather["fetched_at"],
    )


# ---------------------------------------------------------------------------
# Place search (for "searched locations" in the location bar)
# ---------------------------------------------------------------------------
@router.get(
    "/weather/geocode",
    response_model=GeocodeResponse,
    summary="Search places by name (Open-Meteo geocoding proxy)",
)
def geocode_places(
    current_user: CurrentUser,
    q: Annotated[str, Query(min_length=2, max_length=80)],
    lang: LanguageQuery = None,
) -> GeocodeResponse:
    # Place names are proper nouns; English labels keep results consistent in EN/HI.
    try:
        rows = search_places(q, count=5, language="en")
    except WeatherServiceError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Place search is temporarily unavailable. Pick a preset or try again.",
        ) from None
    return GeocodeResponse(
        query=" ".join(q.split()),
        results=[PlaceResult(**row) for row in rows],
    )


# ---------------------------------------------------------------------------
# Saved locations (per authenticated user)
# ---------------------------------------------------------------------------
def _get_owned_location(db: Session, user_id: int, location_id: int) -> SavedLocation:
    location = db.scalar(
        select(SavedLocation).where(
            SavedLocation.id == location_id,
            SavedLocation.user_id == user_id,
        )
    )
    if location is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved location not found.",
        )
    return location


def _ordered_locations_stmt(user_id: int):
    return (
        select(SavedLocation)
        .where(SavedLocation.user_id == user_id)
        .order_by(
            SavedLocation.is_primary.desc(),
            SavedLocation.created_at.asc(),
            SavedLocation.id.asc(),
        )
    )


@router.get(
    "/locations",
    response_model=list[SavedLocationResponse],
    summary="List the current user's saved locations",
)
def list_locations(db: DbSession, current_user: CurrentUser) -> list[SavedLocation]:
    return list(db.scalars(_ordered_locations_stmt(current_user.id)))


@router.post(
    "/locations",
    response_model=SavedLocationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a location for the current user",
)
def create_location(
    payload: SavedLocationCreate, db: DbSession, current_user: CurrentUser
) -> SavedLocation:
    count = (
        db.scalar(
            select(func.count())
            .select_from(SavedLocation)
            .where(SavedLocation.user_id == current_user.id)
        )
        or 0
    )
    if count >= MAX_SAVED_LOCATIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can save up to {MAX_SAVED_LOCATIONS} locations. Remove one first.",
        )

    # The very first saved location always becomes the primary one.
    make_primary = bool(payload.is_primary) or count == 0
    if make_primary:
        db.execute(
            update(SavedLocation)
            .where(SavedLocation.user_id == current_user.id)
            .values(is_primary=False)
        )

    location = SavedLocation(
        user_id=current_user.id,
        label=payload.label,
        area_name=payload.area_name,
        lat=round(payload.lat, 5),
        lng=round(payload.lng, 5),
        is_primary=make_primary,
    )
    db.add(location)
    db.commit()
    db.refresh(location)
    return location


@router.patch(
    "/locations/{location_id}",
    response_model=SavedLocationResponse,
    summary="Rename a saved location or make it the primary one",
)
def update_location(
    location_id: int,
    payload: SavedLocationUpdate,
    db: DbSession,
    current_user: CurrentUser,
) -> SavedLocation:
    location = _get_owned_location(db, current_user.id, location_id)
    data = payload.model_dump(exclude_unset=True)

    if data.get("label") is not None:
        location.label = data["label"]
    if data.get("area_name") is not None:
        location.area_name = data["area_name"]
    if data.get("is_primary") is True:
        db.execute(
            update(SavedLocation)
            .where(
                SavedLocation.user_id == current_user.id,
                SavedLocation.id != location.id,
            )
            .values(is_primary=False)
        )
        location.is_primary = True
    elif data.get("is_primary") is False:
        location.is_primary = False

    db.commit()
    db.refresh(location)
    return location


@router.delete(
    "/locations/{location_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a saved location",
)
def delete_location(
    location_id: int, db: DbSession, current_user: CurrentUser
) -> Response:
    location = _get_owned_location(db, current_user.id, location_id)
    was_primary = location.is_primary
    db.delete(location)
    db.flush()

    # If the primary location was removed, promote the oldest remaining one.
    if was_primary:
        replacement = db.scalar(
            select(SavedLocation)
            .where(SavedLocation.user_id == current_user.id)
            .order_by(SavedLocation.created_at.asc(), SavedLocation.id.asc())
            .limit(1)
        )
        if replacement is not None:
            replacement.is_primary = True

    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
