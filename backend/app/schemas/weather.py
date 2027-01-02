"""Pydantic schemas for weather, prototype risk and AI analysis responses."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.report import AutomatedRiskSignal, FloodReportResponse
from app.schemas.shelter import ShelterResponse

LanguageCode = Literal["en", "hi"]
WeatherDataSource = Literal["live_open_meteo", "fallback_estimate"]
RiskLevel = Literal["Low", "Moderate", "Elevated"]
RiskLevelKey = Literal["low", "moderate", "elevated"]
FloodRiskSource = Literal["live_open_meteo", "mixed", "fallback_estimate"]
DistrictRiskLevel = Literal["Low", "Moderate", "High", "Critical"]
DistrictRiskLevelKey = Literal["low", "moderate", "high", "critical"]
AISourceLabel = Literal["ai_generated", "rule_based_fallback"]


class LocationInfo(BaseModel):
    """Where the weather snapshot was taken."""

    area_name: str | None = None
    lat: float
    lng: float
    timezone: str | None = None
    timezone_abbreviation: str | None = None


class CurrentWeather(BaseModel):
    temperature_c: float | None = None
    apparent_temperature_c: float | None = None
    humidity_pct: float | None = None
    precipitation_mm: float | None = None
    rain_mm: float | None = None
    wind_speed_kmh: float | None = None
    cloud_cover_pct: float | None = None
    weather_code: int | None = None
    # Stable key the frontend translates: clear, partly_cloudy, rain, ...
    condition_key: str = "unknown"
    condition_label: str = "Unknown"
    is_day: bool | None = None
    observed_at: str | None = None


class HourlyForecastPoint(BaseModel):
    # Local time at the requested location, e.g. "2026-12-26T15:00".
    time: str
    precipitation_mm: float = 0.0
    rain_mm: float | None = None
    probability_pct: float | None = None
    temperature_c: float | None = None


class DailyForecastPoint(BaseModel):
    """One local calendar day from the Open-Meteo daily forecast."""

    date: str
    weather_code: int | None = None
    condition_key: str = "unknown"
    condition_label: str = "Unknown"
    temperature_max_c: float | None = None
    temperature_min_c: float | None = None
    precipitation_mm: float | None = None
    precipitation_probability_pct: float | None = None
    wind_speed_max_kmh: float | None = None


class RainfallSummary(BaseModel):
    last_24h_mm: float = 0.0
    next_24h_mm: float = 0.0
    peak_hourly_next_24h_mm: float = 0.0
    max_probability_next_24h_pct: float | None = None


class WeatherSnapshot(BaseModel):
    data_source: WeatherDataSource
    current: CurrentWeather
    rainfall: RainfallSummary
    hourly: list[HourlyForecastPoint]
    daily: list[DailyForecastPoint] = Field(default_factory=list)
    elevation_m: float | None = None
    fetched_at: str
    fallback_reason: str | None = None


class RiskFactor(BaseModel):
    code: str
    value: str
    points: int = 0


class RiskIndicator(BaseModel):
    level: RiskLevel
    level_key: RiskLevelKey
    score: int
    max_score: int
    factors: list[RiskFactor]
    thresholds: dict[str, float]
    label: str = "Prototype risk indicator"
    disclaimer: str = (
        "Prototype indicator based on simple rainfall thresholds. "
        "It is not an official flood warning."
    )


class AIAnalysis(BaseModel):
    simple_summary: str
    risk_explanation: str
    preparedness_tips: list[str]
    source_label: AISourceLabel


class ReportsSummary(BaseModel):
    total: int
    active: int
    verified: int
    unverified: int
    rejected: int


class WeatherOverviewResponse(BaseModel):
    location: LocationInfo
    weather: WeatherSnapshot
    risk_indicator: RiskIndicator
    ai_analysis: AIAnalysis
    nearby_shelters: list[ShelterResponse]
    recent_reports: list[FloodReportResponse]
    reports_summary: ReportsSummary
    # Live automated flood/heavy-rain signals shown only when the selected
    # area has no real user-submitted community reports.
    automated_risk_signals: list[AutomatedRiskSignal] = Field(default_factory=list)
    generated_at: str


class LiveWeatherLocation(LocationInfo):
    """Where a live-weather snapshot was taken.

    ``is_default`` is true when the caller did not send coordinates and the
    backend used its default zone (Bhagalpur's Ganga riverside ward).
    """

    is_default: bool = False


class WeatherCacheInfo(BaseModel):
    """In-process cache metadata for a live-weather response."""

    hit: bool
    ttl_seconds: int
    age_seconds: float
    expires_in_seconds: float


class WeatherAttribution(BaseModel):
    """Source credit shown alongside live weather values."""

    name: str = "Open-Meteo"
    url: str = "https://open-meteo.com/"
    license: str = "CC BY 4.0"


class LiveWeatherResponse(BaseModel):
    """Compact live weather/rainfall payload for ``GET /api/weather/live``."""

    location: LiveWeatherLocation
    data_source: WeatherDataSource
    is_live: bool
    current: CurrentWeather
    rainfall: RainfallSummary
    hourly: list[HourlyForecastPoint]
    daily: list[DailyForecastPoint] = Field(default_factory=list)
    elevation_m: float | None = None
    fetched_at: str
    fallback_reason: str | None = None
    cache: WeatherCacheInfo
    attribution: WeatherAttribution


class WeatherCurrentResponse(BaseModel):
    """Clean current-conditions payload for ``GET /api/weather/current``."""

    location: LiveWeatherLocation
    data_source: WeatherDataSource
    is_live: bool
    current: CurrentWeather
    elevation_m: float | None = None
    fetched_at: str
    fallback_reason: str | None = None
    cache: WeatherCacheInfo
    attribution: WeatherAttribution


class WeatherForecastResponse(BaseModel):
    """Short-term hourly + daily forecast for ``GET /api/weather/forecast``."""

    location: LiveWeatherLocation
    data_source: WeatherDataSource
    is_live: bool
    rainfall: RainfallSummary
    hourly: list[HourlyForecastPoint]
    daily: list[DailyForecastPoint] = Field(default_factory=list)
    fetched_at: str
    fallback_reason: str | None = None
    cache: WeatherCacheInfo
    attribution: WeatherAttribution


class DistrictRiskAssessment(BaseModel):
    """Four-level district flood-risk band derived from rainfall thresholds."""

    level: DistrictRiskLevel
    level_key: DistrictRiskLevelKey
    score: int
    max_score: int
    factors: list[RiskFactor]


class FloodRiskDistrict(BaseModel):
    """One Bihar district's risk band and the weather numbers behind it."""

    id: str
    name: str
    name_hi: str
    lat: float
    lng: float
    risk: DistrictRiskAssessment
    current: CurrentWeather
    rainfall: RainfallSummary
    data_source: WeatherDataSource
    is_live: bool
    fetched_at: str
    fallback_reason: str | None = None


class FloodRiskResponse(BaseModel):
    """Payload for ``GET /api/flood-risk/districts``."""

    generated_at: str
    data_source: FloodRiskSource
    live_count: int
    total_count: int
    cache_ttl_seconds: int
    thresholds: dict[str, float]
    districts: list[FloodRiskDistrict]
    attribution: WeatherAttribution


PlaceSource = Literal["openstreetmap", "photon", "open_meteo"]


class PlaceResult(BaseModel):
    """One India-biased place suggestion (village, locality, town or city)."""

    place_id: str | None = None
    name: str
    region: str | None = None
    state: str | None = None
    district: str | None = None
    block: str | None = None
    country: str | None = None
    country_code: str | None = None
    postcode: str | None = None
    category: str | None = None
    type: str | None = None
    source: PlaceSource | None = None
    lat: float
    lng: float
    label: str


class GeocodeResponse(BaseModel):
    query: str
    results: list[PlaceResult]
    sources: list[str] = Field(default_factory=list)
    degraded: bool = False


class ReverseGeocodeResponse(BaseModel):
    lat: float
    lng: float
    place: PlaceResult | None = None


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
