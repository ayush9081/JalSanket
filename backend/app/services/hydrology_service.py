"""River discharge and coastal/sea-level context from keyless Open-Meteo APIs.

Feature 4 extends JalSanket's live environment picture beyond rainfall:

* **River discharge** — the Open-Meteo Flood API
  (``https://flood-api.open-meteo.com``) returns *modelled* daily river
  discharge in m³/s for the grid cell nearest a coordinate. It is not an
  official gauge reading and never a measured water level. Values are labelled
  ``live_open_meteo_flood`` only after a real fetch succeeds; on failure the
  response is ``data_source="unavailable"`` with every numeric field ``None`` —
  no numbers are invented.
* **Coastal context** — only points within
  ``COAST_DISTANCE_THRESHOLD_KM`` of the coarse India coastline reference
  polyline are treated as coastal and queried against the Open-Meteo Marine
  API (``https://marine-api.open-meteo.com``). Inland points (such as Patna or
  Bhagalpur) return ``data_source="not_applicable_inland"`` with an approximate
  straight-line distance to the coast and no sea-level numbers. Points outside
  India's bounding box return ``outside_coverage``.

Both calls use a short in-process cache, an explicit timeout and the same
browser-style User-Agent as the weather service. No API key is required.
"""

from __future__ import annotations

import json
import logging
import math
import threading
import time
from datetime import datetime, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings

logger = logging.getLogger("jalsanket.hydrology")

MAX_CACHE_ENTRIES = 128

# Coarse mainland India coastline reference polyline (lat, lng), ordered from
# the Kutch coast south along the west coast, around Kanyakumari, then north
# along the east coast to the Sundarbans. Deliberately approximate: it is only
# used to distinguish coastal from inland points (25 km threshold by default).
INDIA_COASTLINE: list[tuple[float, float]] = [
    (23.85, 68.95),
    (23.00, 68.80),
    (22.60, 69.05),
    (22.24, 69.08),  # Dwarka
    (21.75, 69.65),  # Porbandar
    (21.25, 70.20),  # Veraval
    (20.90, 70.80),  # Diu
    (21.10, 71.80),  # Mahuva
    (21.15, 72.10),
    (21.00, 72.60),  # Surat
    (20.30, 72.80),  # Daman / Vapi
    (19.90, 72.75),  # Palghar
    (19.30, 72.78),
    (19.07, 72.87),  # Mumbai
    (18.95, 72.82),
    (18.60, 72.90),  # Alibaug
    (18.00, 73.00),  # Murud
    (17.55, 73.15),  # Dapoli
    (16.98, 73.30),  # Ratnagiri
    (16.00, 73.50),  # Malvan
    (15.50, 73.75),  # Panaji / Goa
    (15.00, 73.90),  # Karwar
    (14.40, 74.40),  # Gokarna
    (13.75, 74.65),  # Bhatkal
    (13.30, 74.75),  # Udupi
    (12.85, 74.80),  # Mangaluru
    (12.20, 75.15),  # Kasaragod
    (11.80, 75.40),  # Kannur
    (11.25, 75.75),  # Kozhikode
    (10.60, 76.00),  # Thrissur coast
    (10.00, 76.20),  # Kochi
    (9.30, 76.35),  # Alappuzha
    (8.85, 76.70),  # Kollam
    (8.50, 76.95),  # Thiruvananthapuram
    (8.08, 77.55),  # Kanyakumari
    (8.25, 77.80),  # Tirunelveli coast
    (8.80, 78.15),  # Thoothukudi
    (9.30, 78.70),  # Ramanathapuram
    (9.30, 79.20),  # Rameswaram
    (10.00, 79.30),  # Pudukkottai coast
    (10.30, 79.85),  # Nagapattinam
    (10.80, 79.85),  # Karaikal
    (11.50, 79.80),  # Cuddalore
    (12.00, 79.92),  # Puducherry
    (12.60, 80.00),  # Mamallapuram
    (13.08, 80.27),  # Chennai
    (13.50, 80.15),
    (14.00, 80.15),  # Krishnapatnam
    (14.50, 80.10),  # Nellore
    (15.00, 80.05),  # Kavali
    (15.50, 80.10),  # Ongole
    (15.75, 80.95),  # Nizampatnam
    (16.00, 81.30),  # Machilipatnam
    (16.20, 81.40),
    (16.50, 81.90),  # Yanam
    (16.95, 82.25),  # Kakinada
    (17.30, 82.70),  # Tuni
    (17.70, 83.30),  # Visakhapatnam
    (18.10, 83.80),  # Bheemunipatnam
    (18.30, 84.10),  # Srikakulam coast
    (18.80, 84.60),  # Palasa
    (19.10, 84.80),
    (19.30, 84.95),  # Gopalpur
    (19.80, 85.85),  # Puri
    (20.30, 86.70),  # Paradip
    (20.80, 87.00),  # Bhadrak coast
    (21.30, 87.20),  # Balasore
    (21.60, 87.50),  # Digha
    (21.80, 88.00),  # Sundarbans west
    (21.90, 88.60),  # Sundarbans
    (22.00, 88.90),  # Sundarbans east
]

# Rough bounding box used to decide whether a point is in the area the coarse
# India coastline reference can speak for.
INDIA_COVERAGE_BOUNDS = {
    "min_lat": 6.0,
    "max_lat": 38.0,
    "min_lng": 67.0,
    "max_lng": 98.0,
}

_cache_lock = threading.Lock()
_river_cache: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}
_coastal_cache: dict[tuple[float, float], tuple[float, dict[str, Any]]] = {}


def clear_caches() -> None:
    """Drop cached river and coastal results (used by tests)."""
    with _cache_lock:
        _river_cache.clear()
        _coastal_cache.clear()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _as_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _round(value: float | None, digits: int = 2) -> float | None:
    if value is None:
        return None
    return round(float(value), digits)


def _http_get_json(url: str, timeout: float) -> Any:
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "JalSanketPrototype/0.4 (local development)",
        },
    )
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 (fixed hosts)
        charset = response.headers.get_content_charset() or "utf-8"
        body = response.read().decode(charset)
    return json.loads(body)


# ---------------------------------------------------------------------------
# Distance to the coast (approximate, for inland vs coastal classification)
# ---------------------------------------------------------------------------
def _point_to_segment_km(
    lat: float,
    lng: float,
    lat1: float,
    lng1: float,
    lat2: float,
    lng2: float,
) -> float:
    """Distance from (lat, lng) to a short lat/lng segment in km.

    Uses a local equirectangular projection centred on the query point; at the
    scale of a few hundred kilometres (and for a deliberately coarse reference
    coastline) this is accurate enough to answer "inland or coastal?".
    """
    km_per_deg_lat = 110.574
    km_per_deg_lng = 111.320 * max(0.1, math.cos(math.radians(lat)))
    ax = (lng1 - lng) * km_per_deg_lng
    ay = (lat1 - lat) * km_per_deg_lat
    bx = (lng2 - lng) * km_per_deg_lng
    by = (lat2 - lat) * km_per_deg_lat
    dx = bx - ax
    dy = by - ay
    if dx == 0.0 and dy == 0.0:
        return math.hypot(ax, ay)
    t = -(ax * dx + ay * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    cx = ax + t * dx
    cy = ay + t * dy
    return math.hypot(cx, cy)


def distance_to_india_coast_km(lat: float, lng: float) -> float:
    """Approximate straight-line distance to the nearest reference coastline."""
    best = float("inf")
    for index in range(len(INDIA_COASTLINE) - 1):
        lat1, lng1 = INDIA_COASTLINE[index]
        lat2, lng2 = INDIA_COASTLINE[index + 1]
        distance = _point_to_segment_km(lat, lng, lat1, lng1, lat2, lng2)
        if distance < best:
            best = distance
    return round(best, 1)


def _inside_india_coverage(lat: float, lng: float) -> bool:
    return (
        INDIA_COVERAGE_BOUNDS["min_lat"] <= lat <= INDIA_COVERAGE_BOUNDS["max_lat"]
        and INDIA_COVERAGE_BOUNDS["min_lng"] <= lng <= INDIA_COVERAGE_BOUNDS["max_lng"]
    )


# ---------------------------------------------------------------------------
# River discharge (Open-Meteo Flood API)
# ---------------------------------------------------------------------------
def _river_url(lat: float, lng: float) -> str:
    days = max(1, min(int(settings.flood_forecast_days), 16))
    params = {
        "latitude": f"{lat:.4f}",
        "longitude": f"{lng:.4f}",
        "daily": (
            "river_discharge,river_discharge_mean,river_discharge_median,"
            "river_discharge_max,river_discharge_min"
        ),
        "forecast_days": str(days),
        "timezone": "auto",
    }
    return f"{settings.open_meteo_flood_url}?{urlencode(params)}"


_RIVER_SERIES = {
    "river_discharge_m3s": "river_discharge",
    "mean_m3s": "river_discharge_mean",
    "median_m3s": "river_discharge_median",
    "max_m3s": "river_discharge_max",
    "min_m3s": "river_discharge_min",
}


def _parse_live_river(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("Unexpected Open-Meteo Flood response shape.")
    daily = payload.get("daily")
    if not isinstance(daily, dict):
        raise ValueError("Open-Meteo Flood response has no daily block.")
    dates = list(daily.get("time") or [])
    series = {
        target: list(daily.get(source) or [])
        for target, source in _RIVER_SERIES.items()
    }

    days: list[dict[str, Any]] = []
    for index, date_value in enumerate(dates):
        values: dict[str, float | None] = {}
        for target, source_values in series.items():
            raw = source_values[index] if index < len(source_values) else None
            values[target] = _round(_as_float(raw), 2)
        if all(value is None for value in values.values()):
            continue
        days.append({"date": str(date_value), **values})

    if not days:
        raise ValueError("Open-Meteo Flood response had no usable river discharge values.")

    peak_day = max(
        days,
        key=lambda day: (
            day["max_m3s"]
            if day["max_m3s"] is not None
            else day["river_discharge_m3s"]
            if day["river_discharge_m3s"] is not None
            else float("-inf")
        ),
    )
    peak_value = (
        peak_day["max_m3s"]
        if peak_day["max_m3s"] is not None
        else peak_day["river_discharge_m3s"]
    )

    return {
        "data_source": "live_open_meteo_flood",
        "is_live": True,
        "unit": "m³/s",
        "today": dict(days[0]),
        "daily": days,
        "peak_discharge_m3s": peak_value,
        "peak_date": peak_day["date"] if peak_value is not None else None,
        "elevation_m": _round(_as_float(payload.get("elevation")), 1),
        "timezone": payload.get("timezone"),
        "timezone_abbreviation": payload.get("timezone_abbreviation"),
        "fetched_at": _now_iso(),
        "fallback_reason": None,
    }


def _unavailable_river(reason: str) -> dict[str, Any]:
    return {
        "data_source": "unavailable",
        "is_live": False,
        "unit": "m³/s",
        "today": None,
        "daily": [],
        "peak_discharge_m3s": None,
        "peak_date": None,
        "elevation_m": None,
        "timezone": None,
        "timezone_abbreviation": None,
        "fetched_at": _now_iso(),
        "fallback_reason": reason,
    }


def _river_ttl(payload: dict[str, Any]) -> int:
    configured = max(1, int(settings.river_cache_ttl_seconds))
    if payload.get("data_source") == "live_open_meteo_flood":
        return configured
    return min(60, configured)


def fetch_river_discharge(
    lat: float, lng: float, *, force_refresh: bool = False
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return ``(payload, cache_meta)`` for modelled river discharge.

    Never raises for upstream outages: an ``unavailable`` payload with all
    numeric fields ``None`` is returned instead of an invented estimate.
    """
    key = (round(float(lat), 3), round(float(lng), 3))
    now = time.monotonic()

    if not force_refresh:
        with _cache_lock:
            cached = _river_cache.get(key)
        if cached is not None:
            cached_at, payload = cached
            ttl = _river_ttl(payload)
            age = now - cached_at
            if age < ttl:
                return payload, {
                    "hit": True,
                    "ttl_seconds": ttl,
                    "age_seconds": round(age, 1),
                    "expires_in_seconds": round(max(0.0, ttl - age), 1),
                }

    try:
        raw = _http_get_json(
            _river_url(lat, lng), timeout=settings.hydrology_timeout_seconds
        )
        payload = _parse_live_river(raw)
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
        reason = f"{type(exc).__name__}: river discharge service unavailable"
        logger.warning("Open-Meteo Flood request failed (%s); no estimate invented.", exc)
        payload = _unavailable_river(reason)

    with _cache_lock:
        if len(_river_cache) >= MAX_CACHE_ENTRIES:
            _river_cache.clear()
        _river_cache[key] = (now, payload)
    ttl = _river_ttl(payload)
    return payload, {
        "hit": False,
        "ttl_seconds": ttl,
        "age_seconds": 0.0,
        "expires_in_seconds": float(ttl),
    }


# ---------------------------------------------------------------------------
# Coastal / sea-level context (Open-Meteo Marine API, coastal points only)
# ---------------------------------------------------------------------------
def _marine_url(lat: float, lng: float) -> str:
    params = {
        "latitude": f"{lat:.4f}",
        "longitude": f"{lng:.4f}",
        "current": "sea_level_height_msl,wave_height,wave_direction,wave_period",
        "timezone": "auto",
    }
    return f"{settings.open_meteo_marine_url}?{urlencode(params)}"


def _parse_live_marine(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict) or not isinstance(payload.get("current"), dict):
        raise ValueError("Unexpected Open-Meteo Marine response shape.")
    current = payload["current"]
    values = {
        "sea_level_height_msl_m": _round(_as_float(current.get("sea_level_height_msl")), 2),
        "wave_height_m": _round(_as_float(current.get("wave_height")), 2),
        "wave_direction_deg": _round(_as_float(current.get("wave_direction")), 0),
        "wave_period_s": _round(_as_float(current.get("wave_period")), 1),
    }
    if all(value is None for value in values.values()):
        raise ValueError("Open-Meteo Marine response had no current values.")
    observed = current.get("time")
    return {
        **values,
        "observed_at": str(observed) if observed else None,
        "elevation_m": _round(_as_float(payload.get("elevation")), 1),
        "timezone": payload.get("timezone"),
        "timezone_abbreviation": payload.get("timezone_abbreviation"),
    }


_NO_MARINE_VALUES: dict[str, Any] = {
    "sea_level_height_msl_m": None,
    "wave_height_m": None,
    "wave_direction_deg": None,
    "wave_period_s": None,
    "observed_at": None,
    "elevation_m": None,
    "timezone": None,
    "timezone_abbreviation": None,
}


def _coastal_ttl(payload: dict[str, Any]) -> int:
    configured = max(1, int(settings.coastal_cache_ttl_seconds))
    if payload.get("status") == "coastal" and not payload.get("is_live"):
        return min(60, configured)
    return configured


def fetch_coastal_context(
    lat: float, lng: float, *, force_refresh: bool = False
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return ``(payload, cache_meta)`` for coastal / sea-level context.

    Only points near the reference coastline trigger an Open-Meteo Marine
    request. Inland points never receive sea-level numbers.
    """
    key = (round(float(lat), 3), round(float(lng), 3))
    now = time.monotonic()

    if not force_refresh:
        with _cache_lock:
            cached = _coastal_cache.get(key)
        if cached is not None:
            cached_at, payload = cached
            ttl = _coastal_ttl(payload)
            age = now - cached_at
            if age < ttl:
                return payload, {
                    "hit": True,
                    "ttl_seconds": ttl,
                    "age_seconds": round(age, 1),
                    "expires_in_seconds": round(max(0.0, ttl - age), 1),
                }

    if not _inside_india_coverage(float(lat), float(lng)):
        payload: dict[str, Any] = {
            "data_source": "outside_coverage",
            "status": "outside_coverage",
            "is_live": False,
            "sea_level_applicable": False,
            "distance_to_coast_km": None,
            **_NO_MARINE_VALUES,
            "fetched_at": _now_iso(),
            "fallback_reason": None,
        }
    else:
        distance_km = distance_to_india_coast_km(float(lat), float(lng))
        threshold = float(settings.coast_distance_threshold_km)
        if distance_km > threshold:
            payload = {
                "data_source": "not_applicable_inland",
                "status": "inland",
                "is_live": False,
                "sea_level_applicable": False,
                "distance_to_coast_km": distance_km,
                **_NO_MARINE_VALUES,
                "fetched_at": _now_iso(),
                "fallback_reason": None,
            }
        else:
            try:
                raw = _http_get_json(
                    _marine_url(lat, lng), timeout=settings.hydrology_timeout_seconds
                )
                parsed = _parse_live_marine(raw)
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
                reason = f"{type(exc).__name__}: marine service unavailable"
                logger.warning(
                    "Open-Meteo Marine request failed (%s); no sea-level estimate invented.",
                    exc,
                )
                payload = {
                    "data_source": "unavailable",
                    "status": "coastal",
                    "is_live": False,
                    "sea_level_applicable": True,
                    "distance_to_coast_km": distance_km,
                    **_NO_MARINE_VALUES,
                    "fetched_at": _now_iso(),
                    "fallback_reason": reason,
                }
            else:
                payload = {
                    "data_source": "live_open_meteo_marine",
                    "status": "coastal",
                    "is_live": True,
                    "sea_level_applicable": True,
                    "distance_to_coast_km": distance_km,
                    **parsed,
                    "fetched_at": _now_iso(),
                    "fallback_reason": None,
                }

    with _cache_lock:
        if len(_coastal_cache) >= MAX_CACHE_ENTRIES:
            _coastal_cache.clear()
        _coastal_cache[key] = (now, payload)
    ttl = _coastal_ttl(payload)
    return payload, {
        "hit": False,
        "ttl_seconds": ttl,
        "age_seconds": 0.0,
        "expires_in_seconds": float(ttl),
    }
