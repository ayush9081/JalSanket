"""Live weather & rainfall from Open-Meteo, with a clearly labelled fallback.

Design goals
------------
* No API key required — Open-Meteo is free for non-commercial use.
* Every response states where the numbers came from via ``data_source``:
  ``live_open_meteo`` (a real fetch just succeeded) or ``fallback_estimate``
  (Open-Meteo was unreachable, so a labelled seasonal planning estimate is
  returned instead — it is never presented as live weather).
* The risk indicator is a transparent, rule-based prototype score. It is
  never described as an official flood warning.
* Results are cached briefly in-process to avoid hammering Open-Meteo.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings

logger = logging.getLogger("jalsanket.weather")


class WeatherServiceError(RuntimeError):
    """Raised when a supplementary lookup (e.g. place search) fails."""


# WMO weather interpretation codes used by Open-Meteo.
# code -> (stable translation key, English label)
WEATHER_CODES: dict[int, tuple[str, str]] = {
    0: ("clear", "Clear sky"),
    1: ("mainly_clear", "Mainly clear"),
    2: ("partly_cloudy", "Partly cloudy"),
    3: ("overcast", "Overcast"),
    45: ("fog", "Fog"),
    48: ("fog", "Rime fog"),
    51: ("drizzle", "Light drizzle"),
    53: ("drizzle", "Moderate drizzle"),
    55: ("drizzle", "Dense drizzle"),
    56: ("drizzle", "Light freezing drizzle"),
    57: ("drizzle", "Dense freezing drizzle"),
    61: ("light_rain", "Slight rain"),
    63: ("rain", "Moderate rain"),
    65: ("heavy_rain", "Heavy rain"),
    66: ("light_rain", "Light freezing rain"),
    67: ("heavy_rain", "Heavy freezing rain"),
    71: ("snow", "Slight snowfall"),
    73: ("snow", "Moderate snowfall"),
    75: ("snow", "Heavy snowfall"),
    77: ("snow", "Snow grains"),
    80: ("rain_showers", "Slight rain showers"),
    81: ("rain_showers", "Moderate rain showers"),
    82: ("heavy_rain", "Violent rain showers"),
    85: ("snow", "Slight snow showers"),
    86: ("snow", "Heavy snow showers"),
    95: ("thunderstorm", "Thunderstorm"),
    96: ("thunderstorm", "Thunderstorm with slight hail"),
    99: ("thunderstorm", "Thunderstorm with heavy hail"),
}

THUNDERSTORM_CODES = {95, 96, 99}

# 24-hour rainfall bands (mm) loosely based on India Meteorological Department
# categories: moderate 15.6+, heavy 64.5+, very heavy 115.6+.
RISK_THRESHOLDS: dict[str, float] = {
    "moderate_24h_mm": 15.6,
    "heavy_24h_mm": 64.5,
    "very_heavy_24h_mm": 115.6,
    "heavy_hourly_mm": 7.5,
    "intense_hourly_mm": 20.0,
    "moderate_score": 2,
    "elevated_score": 4,
    "max_score": 9,
}

_RISK_LEVEL_BY_KEY = {
    "low": "Low",
    "moderate": "Moderate",
    "elevated": "Elevated",
}

_cache_lock = threading.Lock()
_weather_cache: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
_geocode_cache: dict[tuple[str, str, int], tuple[float, list[dict[str, Any]]]] = {}

MAX_CACHE_ENTRIES = 128


def clear_caches() -> None:
    """Drop cached weather / geocoding results (used by tests)."""
    with _cache_lock:
        _weather_cache.clear()
        _geocode_cache.clear()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _as_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _round(value: float | None, digits: int = 1) -> float | None:
    if value is None:
        return None
    return round(float(value), digits)


def _http_get_json(url: str, timeout: float) -> Any:
    """GET a JSON document with a browser-style User-Agent and timeout."""
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "JalSanketPrototype/0.2 (local development)",
        },
    )
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 (fixed hosts)
        charset = response.headers.get_content_charset() or "utf-8"
        body = response.read().decode(charset)
    return json.loads(body)


# ---------------------------------------------------------------------------
# Weather fetch (live) + fallback
# ---------------------------------------------------------------------------
def _open_meteo_url(lat: float, lng: float) -> str:
    params = {
        "latitude": f"{lat:.4f}",
        "longitude": f"{lng:.4f}",
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,"
            "precipitation,rain,weather_code,cloud_cover,wind_speed_10m,is_day"
        ),
        "hourly": "precipitation,rain,precipitation_probability,temperature_2m",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_sum,precipitation_probability_max,wind_speed_10m_max"
        ),
        "timezone": "auto",
        "past_days": "1",
        "forecast_days": "7",
    }
    return f"{settings.open_meteo_base_url}?{urlencode(params)}"


def _condition_for(code: int | None) -> tuple[str, str]:
    if code is None:
        return "unknown", "Unknown"
    return WEATHER_CODES.get(code, ("unknown", "Unknown"))


def _parse_live_weather(payload: dict[str, Any], lat: float, lng: float) -> dict[str, Any]:
    """Turn an Open-Meteo response into our compact snapshot structure."""
    if not isinstance(payload, dict) or "current" not in payload or "hourly" not in payload:
        raise ValueError("Unexpected Open-Meteo response shape.")

    current = payload.get("current") or {}
    hourly = payload.get("hourly") or {}
    times = list(hourly.get("time") or [])
    precip = list(hourly.get("precipitation") or [])
    rain = list(hourly.get("rain") or [])
    prob = list(hourly.get("precipitation_probability") or [])
    temps = list(hourly.get("temperature_2m") or [])

    current_time = str(current.get("time") or "")

    def value_at(series: list[Any], index: int) -> float | None:
        if 0 <= index < len(series):
            return _as_float(series[index])
        return None

    # Index of the latest hourly slot at or before the current observation.
    now_index = 0
    if current_time and times:
        prefix = current_time[:13]
        now_index = 0
        for idx, stamp in enumerate(times):
            if str(stamp)[:13] <= prefix:
                now_index = idx
            else:
                break

    past_indices = list(range(max(0, now_index - 23), now_index + 1))
    if not times:
        past_indices = []
    upcoming_indices = list(range(now_index + 1, min(len(times), now_index + 25)))

    last_24h = sum(value_at(precip, i) or 0.0 for i in past_indices)
    next_points: list[dict[str, Any]] = []
    for i in upcoming_indices[:24]:
        next_points.append(
            {
                "time": str(times[i]),
                "precipitation_mm": _round(value_at(precip, i) or 0.0) or 0.0,
                "rain_mm": _round(value_at(rain, i)),
                "probability_pct": _round(value_at(prob, i), 0),
                "temperature_c": _round(value_at(temps, i)),
            }
        )
    next_24h = sum(point["precipitation_mm"] for point in next_points)
    peak_hourly = max((point["precipitation_mm"] for point in next_points), default=0.0)
    probabilities = [
        point["probability_pct"]
        for point in next_points
        if point["probability_pct"] is not None
    ]

    code_raw = _as_float(current.get("weather_code"))
    weather_code = int(code_raw) if code_raw is not None else None
    condition_key, condition_label = _condition_for(weather_code)
    is_day_raw = _as_float(current.get("is_day"))

    # Daily outlook (today onwards). Optional in the payload so sparse test or
    # upstream responses without a `daily` block still parse as live weather.
    daily_raw = payload.get("daily") if isinstance(payload.get("daily"), dict) else {}
    daily_dates = list(daily_raw.get("time") or [])
    daily_codes = list(daily_raw.get("weather_code") or [])
    daily_high = list(daily_raw.get("temperature_2m_max") or [])
    daily_low = list(daily_raw.get("temperature_2m_min") or [])
    daily_precip = list(daily_raw.get("precipitation_sum") or [])
    daily_prob = list(daily_raw.get("precipitation_probability_max") or [])
    daily_wind = list(daily_raw.get("wind_speed_10m_max") or [])

    def series_value(series: list[Any], index: int) -> float | None:
        if 0 <= index < len(series):
            return _as_float(series[index])
        return None

    today_prefix = (
        current_time[:10]
        if current_time
        else (str(times[now_index])[:10] if times else "")
    )
    daily_points: list[dict[str, Any]] = []
    for idx, date_value in enumerate(daily_dates):
        date_text = str(date_value)
        if today_prefix and date_text < today_prefix:
            continue
        day_code_raw = series_value(daily_codes, idx)
        day_code = int(day_code_raw) if day_code_raw is not None else None
        day_key, day_label = _condition_for(day_code)
        daily_points.append(
            {
                "date": date_text,
                "weather_code": day_code,
                "condition_key": day_key,
                "condition_label": day_label,
                "temperature_max_c": _round(series_value(daily_high, idx)),
                "temperature_min_c": _round(series_value(daily_low, idx)),
                "precipitation_mm": _round(series_value(daily_precip, idx)),
                "precipitation_probability_pct": _round(series_value(daily_prob, idx), 0),
                "wind_speed_max_kmh": _round(series_value(daily_wind, idx)),
            }
        )

    return {
        "data_source": "live_open_meteo",
        "elevation_m": _round(_as_float(payload.get("elevation"))),
        "daily": daily_points,
        "current": {
            "temperature_c": _round(_as_float(current.get("temperature_2m"))),
            "apparent_temperature_c": _round(
                _as_float(current.get("apparent_temperature"))
            ),
            "humidity_pct": _round(_as_float(current.get("relative_humidity_2m")), 0),
            "precipitation_mm": _round(_as_float(current.get("precipitation")), 2),
            "rain_mm": _round(_as_float(current.get("rain")), 2),
            "wind_speed_kmh": _round(_as_float(current.get("wind_speed_10m"))),
            "cloud_cover_pct": _round(_as_float(current.get("cloud_cover")), 0),
            "weather_code": weather_code,
            "condition_key": condition_key,
            "condition_label": condition_label,
            "is_day": None if is_day_raw is None else bool(int(is_day_raw)),
            "observed_at": current_time or None,
        },
        "rainfall": {
            "last_24h_mm": round(last_24h, 1),
            "next_24h_mm": round(next_24h, 1),
            "peak_hourly_next_24h_mm": round(peak_hourly, 1),
            "max_probability_next_24h_pct": (
                round(max(probabilities), 0) if probabilities else None
            ),
        },
        "hourly": next_points,
        "timezone": payload.get("timezone"),
        "timezone_abbreviation": payload.get("timezone_abbreviation"),
        "fetched_at": _now_iso(),
        "fallback_reason": None,
    }


def _build_fallback_weather(
    lat: float, lng: float, reason: str
) -> dict[str, Any]:
    """Seasonal planning estimate used only when Open-Meteo is unreachable.

    This is deliberately simple and flat, and is always returned with
    ``data_source="fallback_estimate"`` so the UI labels it as NOT live weather.
    """
    now_local = datetime.now()
    is_monsoon = now_local.month in (6, 7, 8, 9)

    if is_monsoon:
        hourly_rate = 1.0  # ~24 mm over the next 24 hours, a seasonal placeholder
        last_24h = 22.0
        temperature, apparent, humidity = 29.0, 34.0, 78.0
        wind, cloud, probability = 12.0, 85.0, 45.0
        weather_code = 61  # slight rain
    else:
        hourly_rate = 0.0
        last_24h = 0.0
        temperature, apparent, humidity = 24.0, 24.0, 48.0
        wind, cloud, probability = 8.0, 20.0, 5.0
        weather_code = 1  # mainly clear

    condition_key, condition_label = _condition_for(weather_code)
    start = (now_local + timedelta(hours=1)).replace(minute=0, second=0, microsecond=0)
    next_points = [
        {
            "time": (start + timedelta(hours=offset)).strftime("%Y-%m-%dT%H:%M"),
            "precipitation_mm": hourly_rate,
            "rain_mm": hourly_rate,
            "probability_pct": probability,
            "temperature_c": temperature,
        }
        for offset in range(24)
    ]
    next_24h = round(sum(point["precipitation_mm"] for point in next_points), 1)

    fallback_daily: list[dict[str, Any]] = []
    day_start = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    for offset in range(7):
        day_code = weather_code
        day_key, day_label = _condition_for(day_code)
        fallback_daily.append(
            {
                "date": (day_start + timedelta(days=offset)).strftime("%Y-%m-%d"),
                "weather_code": day_code,
                "condition_key": day_key,
                "condition_label": day_label,
                "temperature_max_c": round(temperature + 3.0, 1),
                "temperature_min_c": round(temperature - 3.0, 1),
                "precipitation_mm": round(hourly_rate * 24.0, 1),
                "precipitation_probability_pct": probability,
                "wind_speed_max_kmh": round(wind + 3.0, 1),
            }
        )

    return {
        "data_source": "fallback_estimate",
        "elevation_m": None,
        "daily": fallback_daily,
        "current": {
            "temperature_c": temperature,
            "apparent_temperature_c": apparent,
            "humidity_pct": humidity,
            "precipitation_mm": 0.0 if not is_monsoon else 0.4,
            "rain_mm": 0.0 if not is_monsoon else 0.4,
            "wind_speed_kmh": wind,
            "cloud_cover_pct": cloud,
            "weather_code": weather_code,
            "condition_key": condition_key,
            "condition_label": condition_label,
            "is_day": None,
            "observed_at": None,
        },
        "rainfall": {
            "last_24h_mm": last_24h,
            "next_24h_mm": next_24h,
            "peak_hourly_next_24h_mm": hourly_rate,
            "max_probability_next_24h_pct": probability,
        },
        "hourly": next_points,
        "timezone": None,
        "timezone_abbreviation": None,
        "fetched_at": _now_iso(),
        "fallback_reason": reason,
    }


def _weather_cache_ttl(snapshot: dict[str, Any]) -> int:
    """Live snapshots are cached for the configured TTL; fallbacks for 60 s."""
    if snapshot.get("data_source") == "live_open_meteo":
        return max(1, int(settings.weather_cache_ttl_seconds))
    return min(60, max(1, int(settings.weather_cache_ttl_seconds)))


def fetch_weather_with_meta(
    lat: float, lng: float, *, force_refresh: bool = False
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return ``(snapshot, cache_meta)`` for ``lat``/``lng``.

    Never raises for upstream outages: on any failure a labelled
    ``fallback_estimate`` snapshot is returned instead, with its
    ``fallback_reason`` set. Live results are cached for
    ``WEATHER_CACHE_TTL_SECONDS`` (10 minutes by default); fallback results for
    at most 60 seconds so the real feed is retried soon.
    """
    key = (round(float(lat), 3), round(float(lng), 3))
    now = time.monotonic()

    if not force_refresh:
        with _cache_lock:
            cached = _weather_cache.get(key)
        if cached is not None:
            cached_at, snapshot = cached
            ttl = _weather_cache_ttl(snapshot)
            age = now - cached_at
            if age < ttl:
                return snapshot, {
                    "hit": True,
                    "ttl_seconds": ttl,
                    "age_seconds": round(age, 1),
                    "expires_in_seconds": round(max(0.0, ttl - age), 1),
                }

    try:
        payload = _http_get_json(
            _open_meteo_url(lat, lng), timeout=settings.weather_timeout_seconds
        )
        snapshot = _parse_live_weather(payload, lat, lng)
    except (
        HTTPError,
        URLError,
        TimeoutError,
        OSError,
        ValueError,
        KeyError,
        TypeError,
        json.JSONDecodeError,
    ) as exc:
        reason = f"{type(exc).__name__}: weather service unavailable"
        logger.warning("Open-Meteo request failed (%s); serving fallback estimate.", exc)
        snapshot = _build_fallback_weather(lat, lng, reason)

    with _cache_lock:
        if len(_weather_cache) >= MAX_CACHE_ENTRIES:
            _weather_cache.clear()
        _weather_cache[key] = (now, snapshot)
    ttl = _weather_cache_ttl(snapshot)
    return snapshot, {
        "hit": False,
        "ttl_seconds": ttl,
        "age_seconds": 0.0,
        "expires_in_seconds": float(ttl),
    }


def fetch_weather(
    lat: float, lng: float, *, force_refresh: bool = False
) -> dict[str, Any]:
    """Return a weather snapshot for ``lat``/``lng`` with a ``data_source`` label.

    Thin wrapper around :func:`fetch_weather_with_meta` for callers that only
    need the snapshot (e.g. the weather overview endpoint).
    """
    snapshot, _meta = fetch_weather_with_meta(lat, lng, force_refresh=force_refresh)
    return snapshot


# ---------------------------------------------------------------------------
# Transparent prototype risk indicator
# ---------------------------------------------------------------------------
def _band_points(value_24h_mm: float) -> int:
    if value_24h_mm >= RISK_THRESHOLDS["very_heavy_24h_mm"]:
        return 3
    if value_24h_mm >= RISK_THRESHOLDS["heavy_24h_mm"]:
        return 2
    if value_24h_mm >= RISK_THRESHOLDS["moderate_24h_mm"]:
        return 1
    return 0


def compute_risk_indicator(weather: dict[str, Any]) -> dict[str, Any]:
    """Score rainfall/weather metrics into Low / Moderate / Elevated.

    Rules (all thresholds in ``RISK_THRESHOLDS``):
      * last 24 h rainfall: moderate +1, heavy +2, very heavy +3
      * next 24 h forecast rainfall: moderate +1, heavy +2, very heavy +3
      * peak hourly intensity in next 24 h: >=7.5 mm/h +1, >=20 mm/h +2
      * thunderstorm reported right now: +1
    Level: Elevated when score >= 4 or either 24 h total is very heavy (>=115.6 mm),
    Moderate when score >= 2, otherwise Low.
    """
    rainfall = weather.get("rainfall") or {}
    current = weather.get("current") or {}

    last_24h = float(rainfall.get("last_24h_mm") or 0.0)
    next_24h = float(rainfall.get("next_24h_mm") or 0.0)
    peak_hourly = float(rainfall.get("peak_hourly_next_24h_mm") or 0.0)
    weather_code = current.get("weather_code")
    thunderstorm = isinstance(weather_code, (int, float)) and int(weather_code) in THUNDERSTORM_CODES

    factors = [
        {
            "code": "rain_last_24h",
            "value": f"{last_24h:.1f} mm",
            "points": _band_points(last_24h),
        },
        {
            "code": "rain_next_24h",
            "value": f"{next_24h:.1f} mm",
            "points": _band_points(next_24h),
        },
        {
            "code": "peak_hourly_rain",
            "value": f"{peak_hourly:.1f} mm/h",
            "points": (
                2
                if peak_hourly >= RISK_THRESHOLDS["intense_hourly_mm"]
                else 1
                if peak_hourly >= RISK_THRESHOLDS["heavy_hourly_mm"]
                else 0
            ),
        },
    ]
    if thunderstorm:
        factors.append({"code": "thunderstorm", "value": "active", "points": 1})

    score = sum(int(factor["points"]) for factor in factors)
    very_heavy = (
        last_24h >= RISK_THRESHOLDS["very_heavy_24h_mm"]
        or next_24h >= RISK_THRESHOLDS["very_heavy_24h_mm"]
    )

    if very_heavy or score >= RISK_THRESHOLDS["elevated_score"]:
        level_key = "elevated"
    elif score >= RISK_THRESHOLDS["moderate_score"]:
        level_key = "moderate"
    else:
        level_key = "low"

    return {
        "level": _RISK_LEVEL_BY_KEY[level_key],
        "level_key": level_key,
        "score": score,
        "max_score": int(RISK_THRESHOLDS["max_score"]),
        "factors": factors,
        "thresholds": dict(RISK_THRESHOLDS),
        "label": "Prototype risk indicator",
        "disclaimer": (
            "Prototype indicator based on simple rainfall thresholds. "
            "It is not an official flood warning."
        ),
    }


# ---------------------------------------------------------------------------
# Place search (Open-Meteo geocoding) for "searched locations"
# ---------------------------------------------------------------------------
def _clean_place(row: dict[str, Any]) -> dict[str, Any] | None:
    name = str(row.get("name") or "").strip()
    lat = _as_float(row.get("latitude"))
    lng = _as_float(row.get("longitude"))
    if not name or lat is None or lng is None:
        return None
    region = str(row.get("admin1") or "").strip() or None
    country = str(row.get("country") or "").strip() or None
    parts = [name, region, country]
    label = ", ".join(part for part in parts if part)
    return {
        "name": name,
        "region": region,
        "country": country,
        "country_code": (str(row.get("country_code") or "").strip() or None),
        "lat": round(lat, 4),
        "lng": round(lng, 4),
        "label": label,
    }


def search_places(query: str, *, count: int = 5, language: str = "en") -> list[dict[str, Any]]:
    """Search Indian places via the unified multi-source geocoder.

    Kept as a compatibility wrapper for older callers; Nominatim + Open-Meteo
    results are merged, India-biased and cached in ``geocode_service``.
    """
    from app.services import geocode_service

    try:
        return geocode_service.search_places(
            query, count=count, language=language
        )
    except geocode_service.GeocodeServiceError as exc:
        raise WeatherServiceError("Place search is temporarily unavailable.") from exc
