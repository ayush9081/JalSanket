"""Public river-discharge and coastal/sea-level context endpoints (Feature 4)."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.config import settings
from app.schemas.water import (
    COASTAL_NOTE_INLAND,
    COASTAL_NOTE_LIVE,
    COASTAL_NOTE_OUTSIDE,
    COASTAL_NOTE_UNAVAILABLE,
    RIVER_NOTE,
    CoastalWaterResponse,
    RiverDischargeDay,
    RiverDischargeResponse,
)
from app.schemas.weather import (
    LiveWeatherLocation,
    WeatherAttribution,
    WeatherCacheInfo,
)
from app.services.hydrology_service import (
    fetch_coastal_context,
    fetch_river_discharge,
)

router = APIRouter(tags=["Water & coast"])


def _resolve_location(
    lat: float | None,
    lng: float | None,
    area_name: str | None,
    *,
    endpoint_label: str,
) -> tuple[float, float, str | None, bool]:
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
    clean_area = " ".join(area_name.split())[:120] or None if area_name else None
    if using_default:
        clean_area = clean_area or settings.live_weather_default_area_name
    return float(lat), float(lng), clean_area, using_default


@router.get(
    "/water/river",
    response_model=RiverDischargeResponse,
    summary="Modelled daily river discharge (Open-Meteo Flood API, no key)",
    description=(
        "Returns a 7-day modelled daily river-discharge outlook in m³/s for "
        "the grid cell nearest the requested coordinates (defaults to "
        "Bhagalpur's Ganga riverside ward). Values come from the keyless "
        "Open-Meteo Flood API and are cached in-process for "
        "RIVER_CACHE_TTL_SECONDS (15 minutes by default). They are modelled "
        "discharge, not an official river-gauge reading, water-level "
        "measurement or flood warning. If the upstream service is unreachable "
        "the response is data_source='unavailable' with no numeric values — "
        "no reading is invented. Public and exposes no user data."
    ),
)
def river_discharge(
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> RiverDischargeResponse:
    lat_value, lng_value, clean_area, using_default = _resolve_location(
        lat, lng, area_name, endpoint_label="river discharge"
    )
    payload, cache_meta = fetch_river_discharge(lat_value, lng_value)
    return RiverDischargeResponse(
        location=LiveWeatherLocation(
            area_name=clean_area,
            lat=lat_value,
            lng=lng_value,
            timezone=payload.get("timezone"),
            timezone_abbreviation=payload.get("timezone_abbreviation"),
            is_default=using_default,
        ),
        data_source=payload["data_source"],
        is_live=bool(payload["is_live"]),
        unit=payload.get("unit") or "m³/s",
        today=(
            RiverDischargeDay(**payload["today"])
            if payload.get("today") is not None
            else None
        ),
        daily=[RiverDischargeDay(**day) for day in payload.get("daily") or []],
        peak_discharge_m3s=payload.get("peak_discharge_m3s"),
        peak_date=payload.get("peak_date"),
        elevation_m=payload.get("elevation_m"),
        fetched_at=payload["fetched_at"],
        fallback_reason=payload.get("fallback_reason"),
        note=RIVER_NOTE,
        cache=WeatherCacheInfo(**cache_meta),
        attribution=WeatherAttribution(),
    )


_COASTAL_NOTES = {
    "not_applicable_inland": COASTAL_NOTE_INLAND,
    "outside_coverage": COASTAL_NOTE_OUTSIDE,
    "live_open_meteo_marine": COASTAL_NOTE_LIVE,
    "unavailable": COASTAL_NOTE_UNAVAILABLE,
}


@router.get(
    "/water/coastal",
    response_model=CoastalWaterResponse,
    summary="Coastal and sea-level context (coastal points only, no key)",
    description=(
        "Explains whether the requested coordinates are coastal or inland "
        "using a coarse India coastline reference polyline and "
        "COAST_DISTANCE_THRESHOLD_KM (25 km by default). Only coastal points "
        "call the keyless Open-Meteo Marine API for modelled sea level, wave "
        "height, period and direction (cached for COASTAL_CACHE_TTL_SECONDS, "
        "30 minutes by default). Inland points such as Patna or Bhagalpur "
        "return status='inland', data_source='not_applicable_inland', an "
        "approximate straight-line distance to the coast and no sea-level "
        "numbers — sea-level readings are never faked for inland cities. "
        "Points outside India return status='outside_coverage'. If the marine "
        "call fails for a coastal point the response is "
        "data_source='unavailable' with no numeric values. Public and exposes "
        "no user data; not an official coastal or tsunami warning."
    ),
)
def coastal_context(
    lat: Annotated[
        float | None, Query(ge=-90, le=90, description="Latitude (WGS84)")
    ] = None,
    lng: Annotated[
        float | None, Query(ge=-180, le=180, description="Longitude (WGS84)")
    ] = None,
    area_name: Annotated[str | None, Query(max_length=120)] = None,
) -> CoastalWaterResponse:
    lat_value, lng_value, clean_area, using_default = _resolve_location(
        lat, lng, area_name, endpoint_label="coastal context"
    )
    payload, cache_meta = fetch_coastal_context(lat_value, lng_value)
    source = payload["data_source"]
    return CoastalWaterResponse(
        location=LiveWeatherLocation(
            area_name=clean_area,
            lat=lat_value,
            lng=lng_value,
            timezone=payload.get("timezone"),
            timezone_abbreviation=payload.get("timezone_abbreviation"),
            is_default=using_default,
        ),
        data_source=source,
        status=payload["status"],
        is_live=bool(payload["is_live"]),
        sea_level_applicable=bool(payload["sea_level_applicable"]),
        distance_to_coast_km=payload.get("distance_to_coast_km"),
        elevation_m=payload.get("elevation_m"),
        sea_level_height_msl_m=payload.get("sea_level_height_msl_m"),
        wave_height_m=payload.get("wave_height_m"),
        wave_direction_deg=payload.get("wave_direction_deg"),
        wave_period_s=payload.get("wave_period_s"),
        observed_at=payload.get("observed_at"),
        fetched_at=payload["fetched_at"],
        fallback_reason=payload.get("fallback_reason"),
        note=_COASTAL_NOTES.get(source, COASTAL_NOTE_INLAND),
        cache=WeatherCacheInfo(**cache_meta),
        attribution=WeatherAttribution(),
    )
