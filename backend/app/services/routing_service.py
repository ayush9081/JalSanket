"""Route awareness helper: OSRM driving routes + nearby flood-hazard flags.

Important honesty note
----------------------
Routes are fetched from the free public OSRM demo server and checked against
*reported* hazard pins (unverified or verified community reports in the
``waterlogging``, ``flooded_road`` and ``blocked_route`` categories). Passing
this check does **not** mean a route is safe: reports can be missing, delayed
or wrong, and conditions change quickly. Every response carries a disclaimer
saying so. When OSRM cannot be reached, a clearly labelled straight-line
distance estimate is returned instead of pretending to have road directions.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from datetime import datetime, timezone
from math import cos, hypot, radians
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.config import settings
from app.services.geo import haversine_km

logger = logging.getLogger("jalsanket.routes")

ROUTE_DISCLAIMER = (
    "Route information is for awareness only — JalSanket cannot guarantee any "
    "route is safe. Always follow official emergency instructions."
)
HAZARD_CATEGORIES = ("waterlogging", "flooded_road", "blocked_route")
FALLBACK_SPEED_KMH = 24.0

_OSRM_USER_AGENT = "JalSanket-Prototype/0.3 (flood awareness prototype; OSRM demo)"
_cache_lock = threading.Lock()
_osrm_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_MAX_CACHE_ENTRIES = 128
_cache_calls = 0


class RoutingServiceError(Exception):
    """Raised when OSRM cannot provide usable driving routes."""


def clear_route_cache() -> None:
    """Drop all cached OSRM responses (used by tests)."""
    with _cache_lock:
        _osrm_cache.clear()


def _cache_set(key: str, value: dict[str, Any]) -> None:
    global _cache_calls
    now = time.monotonic()
    with _cache_lock:
        _cache_calls += 1
        if _cache_calls % 32 == 0:
            expired = [k for k, (expires, _) in _osrm_cache.items() if expires <= now]
            for k in expired:
                _osrm_cache.pop(k, None)
        while len(_osrm_cache) >= _MAX_CACHE_ENTRIES:
            _osrm_cache.pop(next(iter(_osrm_cache)))
        _osrm_cache[key] = (now + max(1, settings.route_cache_ttl_seconds), value)


def _cache_get(key: str) -> dict[str, Any] | None:
    with _cache_lock:
        entry = _osrm_cache.get(key)
        if entry is None:
            return None
        expires, value = entry
        if expires <= time.monotonic():
            _osrm_cache.pop(key, None)
            return None
        return value


def _cache_key(start: dict[str, Any], destination: dict[str, Any]) -> str:
    return (
        f"{float(start['lat']):.5f},{float(start['lng']):.5f};"
        f"{float(destination['lat']):.5f},{float(destination['lng']):.5f}"
    )


def _parse_osrm_route(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    try:
        distance_m = float(raw.get("distance"))
        duration_s = float(raw.get("duration"))
        coordinates = raw.get("geometry", {}).get("coordinates")
    except (TypeError, ValueError, AttributeError):
        return None
    if not isinstance(coordinates, list) or len(coordinates) < 2:
        return None
    geometry: list[dict[str, float]] = []
    for pair in coordinates:
        if not isinstance(pair, (list, tuple)) or len(pair) < 2:
            continue
        try:
            lng = float(pair[0])
            lat = float(pair[1])
        except (TypeError, ValueError):
            continue
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            continue
        geometry.append({"lat": round(lat, 6), "lng": round(lng, 6)})
    if len(geometry) < 2:
        return None
    return {
        "distance_km": round(max(0.0, distance_m) / 1000.0, 2),
        "duration_minutes": round(max(0.0, duration_s) / 60.0, 1),
        "geometry": geometry,
    }


def fetch_osrm_routes(
    start: dict[str, Any], destination: dict[str, Any]
) -> list[dict[str, Any]]:
    """Fetch up to three driving alternatives from the public OSRM server."""
    key = _cache_key(start, destination)
    cached = _cache_get(key)
    if cached is not None:
        return cached["routes"]  # type: ignore[return-value]

    coordinates = (
        f"{float(start['lng']):.6f},{float(start['lat']):.6f};"
        f"{float(destination['lng']):.6f},{float(destination['lat']):.6f}"
    )
    url = (
        f"{settings.osrm_base_url.rstrip('/')}/route/v1/driving/{coordinates}"
        "?alternatives=3&overview=full&geometries=geojson&steps=false"
    )
    request = Request(
        url,
        headers={"User-Agent": _OSRM_USER_AGENT, "Accept": "application/json"},
    )
    try:
        with urlopen(request, timeout=settings.osrm_timeout_seconds) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        raise RoutingServiceError(f"OSRM returned HTTP {exc.code}.") from exc
    except (URLError, TimeoutError, OSError) as exc:
        reason = getattr(exc, "reason", exc)
        raise RoutingServiceError(f"OSRM could not be reached ({reason}).") from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RoutingServiceError("OSRM returned an unreadable response.") from exc

    if not isinstance(payload, dict) or payload.get("code") != "Ok":
        code = payload.get("code") if isinstance(payload, dict) else "unknown"
        raise RoutingServiceError(f"OSRM could not find a driving route ({code}).")

    routes: list[dict[str, Any]] = []
    for raw_route in payload.get("routes") or []:
        parsed = _parse_osrm_route(raw_route)
        if parsed is not None:
            routes.append(parsed)
    if not routes:
        raise RoutingServiceError("OSRM returned no usable routes.")

    _cache_set(key, {"routes": routes})
    return routes


def _point_to_segment_distance_m(
    plat: float,
    plng: float,
    alat: float,
    alng: float,
    blat: float,
    blng: float,
) -> float:
    """Approximate metres from point P to segment A→B (local flat projection)."""
    lat0 = radians((alat + blat + plat) / 3.0)
    kx = 111_320.0 * max(0.1, cos(lat0))
    ky = 110_540.0
    ax = (alng - plng) * kx
    ay = (alat - plat) * ky
    bx = (blng - plng) * kx
    by = (blat - plat) * ky
    dx = bx - ax
    dy = by - ay
    denom = dx * dx + dy * dy
    if denom == 0:
        return hypot(ax, ay)
    t = max(0.0, min(1.0, -(ax * dx + ay * dy) / denom))
    return hypot(ax + t * dx, ay + t * dy)


def _geometry_bbox(geometry: list[dict[str, float]]) -> tuple[float, float, float, float]:
    lats = [point["lat"] for point in geometry]
    lngs = [point["lng"] for point in geometry]
    return min(lats), max(lats), min(lngs), max(lngs)


def _min_distance_m(
    geometry: list[dict[str, float]], lat: float, lng: float
) -> float:
    best = float("inf")
    for index in range(len(geometry) - 1):
        a = geometry[index]
        b = geometry[index + 1]
        candidate = _point_to_segment_distance_m(
            lat, lng, a["lat"], a["lng"], b["lat"], b["lng"]
        )
        if candidate < best:
            best = candidate
            if best <= 1.0:
                break
    return best


def find_hazards_near_geometry(
    geometry: list[dict[str, float]],
    hazards: list[Any],
    radius_m: float,
) -> list[dict[str, Any]]:
    """Hazard reports within ``radius_m`` of the route polyline, nearest first."""
    if len(geometry) < 2 or not hazards:
        return []
    min_lat, max_lat, min_lng, max_lng = _geometry_bbox(geometry)
    margin_lat = (radius_m / 110_540.0) * 1.5 + 0.001
    margin_lng = (radius_m / (111_320.0 * 0.2)) * 1.5 + 0.001

    flagged: list[tuple[float, Any]] = []
    for hazard in hazards:
        h_lat = float(hazard.lat)
        h_lng = float(hazard.lng)
        if not (min_lat - margin_lat <= h_lat <= max_lat + margin_lat):
            continue
        if not (min_lng - margin_lng <= h_lng <= max_lng + margin_lng):
            continue
        distance = _min_distance_m(geometry, h_lat, h_lng)
        if distance <= radius_m:
            flagged.append((distance, hazard))
    flagged.sort(key=lambda item: (item[0], item[1].id))

    results: list[dict[str, Any]] = []
    for distance, hazard in flagged:
        results.append(
            {
                "id": int(hazard.id),
                "title": str(hazard.title),
                "category": str(hazard.category),
                "severity": str(hazard.severity),
                "status": str(hazard.status),
                "data_label": str(hazard.data_label),
                "area_name": str(hazard.area_name),
                "lat": float(hazard.lat),
                "lng": float(hazard.lng),
                "distance_m": int(round(distance)),
                "distance_km": round(distance / 1000.0, 2),
            }
        )
    return results


def _fallback_alternative(
    start: dict[str, Any], destination: dict[str, Any]
) -> dict[str, Any]:
    distance_km = haversine_km(
        float(start["lat"]), float(start["lng"]),
        float(destination["lat"]), float(destination["lng"]),
    )
    duration_minutes = max(1.0, (distance_km / FALLBACK_SPEED_KMH) * 60.0)
    return {
        "distance_km": round(distance_km, 2),
        "duration_minutes": round(duration_minutes, 1),
        "geometry": [
            {"lat": round(float(start["lat"]), 6), "lng": round(float(start["lng"]), 6)},
            {
                "lat": round(float(destination["lat"]), 6),
                "lng": round(float(destination["lng"]), 6),
            },
        ],
    }


def find_routes(
    start: dict[str, Any],
    destination: dict[str, Any],
    hazards: list[Any],
    *,
    radius_m: int | None = None,
) -> dict[str, Any]:
    """Return route alternatives, flagged hazards, fallback info and disclaimer."""
    radius = int(radius_m if radius_m is not None else settings.route_hazard_radius_m)
    generated_at = datetime.now(timezone.utc)

    data_source = "osrm_live"
    fallback_reason: str | None = None
    try:
        raw_routes = fetch_osrm_routes(start, destination)
    except RoutingServiceError as exc:
        logger.info("Routing fallback in use: %s", exc)
        data_source = "fallback_estimate"
        fallback_reason = (
            f"{exc} Showing a labelled straight-line distance estimate instead "
            "of driving directions; it does not follow real roads and may miss "
            "blocked streets and waterlogged stretches."
        )
        raw_routes = [_fallback_alternative(start, destination)]

    alternatives: list[dict[str, Any]] = []
    for index, raw in enumerate(raw_routes):
        geometry = raw["geometry"]
        flagged = find_hazards_near_geometry(geometry, hazards, float(radius))
        alternatives.append(
            {
                "index": index,
                "distance_km": raw["distance_km"],
                "duration_minutes": raw["duration_minutes"],
                "geometry": geometry,
                "passes_near_hazard": bool(flagged),
                "hazards": flagged,
            }
        )

    recommended_index: int | None = None
    if alternatives:
        best = min(
            alternatives,
            key=lambda item: (
                1 if item["passes_near_hazard"] else 0,
                len(item["hazards"]),
                float(item["duration_minutes"]),
                float(item["distance_km"]),
                item["index"],
            ),
        )
        recommended_index = int(best["index"])

    start_point = {
        "lat": float(start["lat"]),
        "lng": float(start["lng"]),
        "label": start.get("label") or None,
    }
    destination_point = {
        "lat": float(destination["lat"]),
        "lng": float(destination["lng"]),
        "label": destination.get("label") or None,
    }

    return {
        "start": start_point,
        "destination": destination_point,
        "data_source": data_source,
        "fallback_reason": fallback_reason,
        "disclaimer": ROUTE_DISCLAIMER,
        "hazard_radius_m": radius,
        "hazards_considered": len(hazards),
        "alternatives": alternatives,
        "recommended_index": recommended_index,
        "generated_at": generated_at,
    }
