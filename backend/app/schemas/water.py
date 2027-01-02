"""Pydantic schemas for Feature 4 river-discharge and coastal context."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.weather import (
    LiveWeatherLocation,
    WeatherAttribution,
    WeatherCacheInfo,
)

RiverWaterSource = Literal["live_open_meteo_flood", "unavailable"]
CoastalWaterSource = Literal[
    "live_open_meteo_marine",
    "not_applicable_inland",
    "outside_coverage",
    "unavailable",
]
CoastalStatus = Literal["coastal", "inland", "outside_coverage"]

RIVER_NOTE = (
    "Modelled daily river discharge from the Open-Meteo Flood API — not an "
    "official gauge reading, water-level measurement or flood warning."
)
COASTAL_NOTE_INLAND = (
    "Inland location — sea-level not applicable. Sea-level and wave readings "
    "are never shown for inland locations."
)
COASTAL_NOTE_OUTSIDE = (
    "Coastal and sea-level context is currently modelled only for locations "
    "in India. No sea-level readings are shown for this location."
)
COASTAL_NOTE_LIVE = (
    "Modelled sea level and wave conditions from the Open-Meteo Marine API — "
    "not an official coastal or tsunami warning."
)
COASTAL_NOTE_UNAVAILABLE = (
    "The Open-Meteo Marine API could not be reached. No sea-level reading is "
    "shown."
)


class RiverDischargeDay(BaseModel):
    """One modelled daily river-discharge value (m³/s) for the nearest cell."""

    date: str
    river_discharge_m3s: float | None = None
    mean_m3s: float | None = None
    median_m3s: float | None = None
    max_m3s: float | None = None
    min_m3s: float | None = None


class RiverDischargeResponse(BaseModel):
    """Payload for ``GET /api/water/river``."""

    location: LiveWeatherLocation
    data_source: RiverWaterSource
    is_live: bool
    unit: str = "m³/s"
    today: RiverDischargeDay | None = None
    daily: list[RiverDischargeDay] = Field(default_factory=list)
    peak_discharge_m3s: float | None = None
    peak_date: str | None = None
    elevation_m: float | None = None
    fetched_at: str
    fallback_reason: str | None = None
    note: str = RIVER_NOTE
    cache: WeatherCacheInfo
    attribution: WeatherAttribution


class CoastalWaterResponse(BaseModel):
    """Payload for ``GET /api/water/coastal``."""

    location: LiveWeatherLocation
    data_source: CoastalWaterSource
    status: CoastalStatus
    is_live: bool
    sea_level_applicable: bool
    distance_to_coast_km: float | None = None
    elevation_m: float | None = None
    sea_level_height_msl_m: float | None = None
    wave_height_m: float | None = None
    wave_direction_deg: float | None = None
    wave_period_s: float | None = None
    observed_at: str | None = None
    fetched_at: str
    fallback_reason: str | None = None
    note: str = COASTAL_NOTE_INLAND
    cache: WeatherCacheInfo
    attribution: WeatherAttribution
