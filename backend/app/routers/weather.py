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
    DailyForecastPoint,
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
    WeatherCurrentResponse,
    WeatherForecastResponse,
    WeatherOverviewResponse,
    WeatherSnapshot,
)
from app.services import geocode_service
from app.services.ai_service import generate_analysis
from app.services.automated_risk_service import (
    build_automated_risk_signals,
    text_areas_match,
)
from app.services.geo import haversine_km
from app.services.geocode_service import GeocodeServiceError
from app.services.weather_service import (
    WeatherServiceError,
    compute_risk_indicator,
    fetch_weather,
    fetch_weather_with_meta,
)
from app.utils.security import get_current_verified_user

router = APIRouter(tags=["Weather & Locations"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]
LanguageQuery = Annotated[Literal["en", "hi"] | None, Query(description="Response language: en or hi")]

MAX_SAVED_LOCATIONS = 20
NEARBY_SHELTER_LIMIT = 4
NEARBY_REPORT_LIMIT = 6
NEARBY_REPORT_RADIUS_KM = 100.0


def _clean_area_name(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.split())
    return cleaned[:120] or None


def _with_distance(item, lat: float, lng: float, item_lat: float, item_lng: float) -> None:
    item.distance_km = round(haversine_km(lat, lng, item_lat, item_lng), 2)


def _resolve_live_request(
    lat: float | None,
    lng: float | None,
    area_name: str | None,
    *,
    endpoint_label: str = "live weather",
) -> tuple[float, float, str | None, bool]:
    """Validate optional coordinates and apply the default live-weather zone.

    Returns ``(lat, lng, clean_area_name, using_default)``. Passing only one
    of ``lat``/``lng`` is rejected with the same structured 422 detail across
    all public live-weather endpoints.
    """
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "incomplete_coordinates",
                "message": (
                    f"Provide both lat and lng for {endpoint_label}, or neither "
                    "to use the default location (Bhagalpur's Ganga riverside "
                    "ward)."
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
    return float(lat), float(lng), clean_area, using_default


def _live_location(
    lat: float, lng: float, clean_area: str | None, using_default: bool, snapshot: dict
) -> LiveWeatherLocation:
    return LiveWeatherLocation(
        area_name=clean_area,
        lat=lat,
        lng=lng,
        timezone=snapshot.get("timezone"),
        timezone_abbreviation=snapshot.get("timezone_abbreviation"),
        is_default=using_default,
    )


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
    lat_value, lng_value, clean_area, using_default = _resolve_live_request(
        lat, lng, area_name
    )
    snapshot, cache_meta = fetch_weather_with_meta(lat_value, lng_value)
    is_live = snapshot.get("data_source") == "live_open_meteo"

    return LiveWeatherResponse(
        location=_live_location(
            lat_value, lng_value, clean_area, using_default, snapshot
        ),
        data_source=snapshot["data_source"],
        is_live=is_live,
        current=CurrentWeather(**snapshot["current"]),
        rainfall=RainfallSummary(**snapshot["rainfall"]),
        hourly=[HourlyForecastPoint(**point) for point in snapshot["hourly"]],
        daily=[DailyForecastPoint(**point) for point in snapshot.get("daily") or []],
        elevation_m=snapshot.get("elevation_m"),
        fetched_at=snapshot["fetched_at"],
        fallback_reason=snapshot.get("fallback_reason"),
        cache=WeatherCacheInfo(**cache_meta),
        attribution=WeatherAttribution(),
    )


@router.get(
    "/weather/current",
    response_model=WeatherCurrentResponse,
    summary="Current weather conditions at a location (Open-Meteo, no key)",
    description=(
        "Clean public current-conditions endpoint: temperature, apparent "
        "temperature, humidity, rainfall, wind, cloud cover and condition for "
        "the requested coordinates, or Bhagalpur's Ganga riverside ward when "
        "no coordinates are sent. Shares the Open-Meteo live snapshot and "
        "10-minute in-process cache with /api/weather/live. If Open-Meteo is "
        "unreachable, a clearly labelled fallback estimate is returned with "
        "is_live=false and fallback_reason set. Not an official weather or "
        "flood warning."
    ),
)
def weather_current(
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> WeatherCurrentResponse:
    lat_value, lng_value, clean_area, using_default = _resolve_live_request(
        lat, lng, area_name, endpoint_label="current weather"
    )
    snapshot, cache_meta = fetch_weather_with_meta(lat_value, lng_value)
    is_live = snapshot.get("data_source") == "live_open_meteo"
    return WeatherCurrentResponse(
        location=_live_location(
            lat_value, lng_value, clean_area, using_default, snapshot
        ),
        data_source=snapshot["data_source"],
        is_live=is_live,
        current=CurrentWeather(**snapshot["current"]),
        elevation_m=snapshot.get("elevation_m"),
        fetched_at=snapshot["fetched_at"],
        fallback_reason=snapshot.get("fallback_reason"),
        cache=WeatherCacheInfo(**cache_meta),
        attribution=WeatherAttribution(),
    )


@router.get(
    "/weather/forecast",
    response_model=WeatherForecastResponse,
    summary="Hourly and daily short-term forecast (Open-Meteo, no key)",
    description=(
        "Clean public forecast endpoint: 24 h rainfall summary, up to 24 "
        "hourly precipitation/temperature points and up to 7 local daily "
        "forecast days (condition, high/low temperature, precipitation total "
        "and chance, max wind) for the requested coordinates, or Bhagalpur's "
        "Ganga riverside ward when no coordinates are sent. Shares the "
        "Open-Meteo live snapshot and 10-minute in-process cache with "
        "/api/weather/live. If Open-Meteo is unreachable, a clearly labelled "
        "fallback estimate is returned with is_live=false and fallback_reason "
        "set. Not an official weather or flood warning."
    ),
)
def weather_forecast(
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> WeatherForecastResponse:
    lat_value, lng_value, clean_area, using_default = _resolve_live_request(
        lat, lng, area_name, endpoint_label="weather forecast"
    )
    snapshot, cache_meta = fetch_weather_with_meta(lat_value, lng_value)
    is_live = snapshot.get("data_source") == "live_open_meteo"
    return WeatherForecastResponse(
        location=_live_location(
            lat_value, lng_value, clean_area, using_default, snapshot
        ),
        data_source=snapshot["data_source"],
        is_live=is_live,
        rainfall=RainfallSummary(**snapshot["rainfall"]),
        hourly=[HourlyForecastPoint(**point) for point in snapshot["hourly"]],
        daily=[DailyForecastPoint(**point) for point in snapshot.get("daily") or []],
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

    # Real community reports only: seeded sample_prototype rows are hidden,
    # and reports must belong to the selected area (nearby or matching name).
    real_reports = list(
        db.scalars(
            select(FloodReport).where(FloodReport.data_label == "user_submitted")
        )
    )
    area_reports: list[tuple[FloodReport, float]] = []
    for row in real_reports:
        distance = haversine_km(lat, lng, row.lat, row.lng)
        if distance <= NEARBY_REPORT_RADIUS_KM or text_areas_match(
            clean_area, row.area_name, row.title
        ):
            area_reports.append((row, distance))

    summary = ReportsSummary(
        total=len(area_reports),
        active=sum(1 for row, _ in area_reports if row.status in ("verified", "unverified")),
        verified=sum(1 for row, _ in area_reports if row.status == "verified"),
        unverified=sum(1 for row, _ in area_reports if row.status == "unverified"),
        rejected=sum(1 for row, _ in area_reports if row.status == "rejected"),
    )
    report_items: list[FloodReportResponse] = []
    for row, distance in area_reports:
        if row.status == "rejected":
            continue
        item = FloodReportResponse.model_validate(row)
        item.distance_km = round(distance, 2)
        report_items.append(item)
    report_items.sort(
        key=lambda r: (r.created_at.timestamp() * -1, r.id),
    )
    recent_reports = report_items[:NEARBY_REPORT_LIMIT]

    # No real community reports in this area -> surface clearly labelled live
    # automated flood/heavy-rain risk signals (never seeded sample reports).
    automated_risk_signals = []
    if not recent_reports:
        automated_risk_signals = build_automated_risk_signals(
            snapshot=weather,
            lat=lat,
            lng=lng,
            area_name=clean_area,
        )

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
        automated_risk_signals=automated_risk_signals,
        generated_at=weather["fetched_at"],
    )


# ---------------------------------------------------------------------------
# Place search (for "searched locations" in the location bar)
# ---------------------------------------------------------------------------
@router.get(
    "/weather/geocode",
    response_model=GeocodeResponse,
    summary="Search places by name (India-wide Nominatim + Open-Meteo proxy)",
    description=(
        "Backward-compatible alias of GET /api/places/search used by older "
        "clients. Combines OpenStreetMap Nominatim and Open-Meteo for Indian "
        "villages, hamlets, localities, towns and cities."
    ),
)
def geocode_places(
    current_user: CurrentUser,
    q: Annotated[str, Query(min_length=2, max_length=120)],
    lang: LanguageQuery = None,
) -> GeocodeResponse:
    language = lang or (
        current_user.preferred_language
        if current_user.preferred_language in ("en", "hi")
        else "en"
    )
    try:
        rows, meta = geocode_service.search_places_with_meta(
            q, count=8, language=language
        )
    except GeocodeServiceError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Place search is temporarily unavailable. Pick a preset or try again.",
        ) from None
    return GeocodeResponse(
        query=" ".join(q.split()),
        results=[PlaceResult(**row) for row in rows],
        sources=list(meta.get("sources") or []),
        degraded=bool(meta.get("degraded")),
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
