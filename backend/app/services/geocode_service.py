"""Free-text place search for the safe-route planner (OpenStreetMap Nominatim).

The public Nominatim service asks API consumers to:

* identify the application with a descriptive ``User-Agent``,
* stay at or below one request per second, and
* cache results instead of repeating identical lookups.

This module follows those rules in-process: outbound calls are serialised with
at least ``nominatim_min_interval_seconds`` between them and responses are
cached for ``nominatim_cache_ttl_seconds``. The frontend also debounces typing
so a lookup is only sent once the user pauses.

Results are real OpenStreetMap suggestions (Data © OpenStreetMap contributors)
limited to India, matching JalSanket's Indian location presets. When Nominatim
fails, :class:`GeocodeServiceError` is raised so the UI can say place search is
unavailable instead of inventing places.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings

logger = logging.getLogger("jalsanket.geocode")

MAX_CACHE_ENTRIES = 256
MAX_RESULTS = 6


class GeocodeServiceError(Exception):
    """Raised when Nominatim cannot be reached or returns an unusable reply."""


_cache_lock = threading.Lock()
_cache: dict[tuple[str, str, int], tuple[float, list[dict[str, Any]]]] = {}

_throttle_lock = threading.Lock()
_last_outbound_call = 0.0


def clear_geocode_cache() -> None:
    """Drop cached place suggestions and reset throttling (used by tests)."""
    global _last_outbound_call
    with _cache_lock:
        _cache.clear()
    with _throttle_lock:
        _last_outbound_call = 0.0


def _wait_for_rate_limit() -> None:
    """Space outbound calls so we stay under Nominatim's ~1 request/second limit."""
    global _last_outbound_call
    min_interval = max(0.0, float(settings.nominatim_min_interval_seconds))
    with _throttle_lock:
        now = time.monotonic()
        wait = min_interval - (now - _last_outbound_call)
        if wait > 0:
            time.sleep(min(wait, min_interval))
        _last_outbound_call = time.monotonic()


def _clean_result(row: Any) -> dict[str, Any] | None:
    if not isinstance(row, dict):
        return None
    try:
        lat = float(row.get("lat"))
        lng = float(row.get("lon"))
    except (TypeError, ValueError):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
        return None

    display = " ".join(str(row.get("display_name") or "").split())
    name = " ".join(str(row.get("name") or "").split())
    if not display and not name:
        return None
    if not name:
        name = display.split(",")[0].strip()
    if not display:
        display = name

    place_id = row.get("place_id")
    category = str(row.get("category") or row.get("class") or "").strip() or None
    place_type = str(row.get("type") or "").strip() or None
    return {
        "place_id": str(place_id) if place_id is not None else f"{lat:.5f},{lng:.5f}",
        "name": name[:120],
        "label": display[:240],
        "lat": round(lat, 5),
        "lng": round(lng, 5),
        "category": category,
        "type": place_type,
    }


def search_route_places(
    query: str, *, count: int = MAX_RESULTS, language: str = "en"
) -> list[dict[str, Any]]:
    """Search Indian villages, towns and cities by free text (cached)."""
    cleaned = " ".join(str(query or "").split())[:120]
    if len(cleaned) < 2:
        return []
    lang = "hi" if str(language or "").lower().startswith("hi") else "en"
    limit = max(1, min(int(count), MAX_RESULTS))
    key = (cleaned.casefold(), lang, limit)
    now = time.monotonic()

    with _cache_lock:
        cached = _cache.get(key)
    if cached is not None and now < cached[0]:
        return [dict(item) for item in cached[1]]

    params = {
        "format": "jsonv2",
        "q": cleaned,
        "limit": limit,
        "addressdetails": 1,
        "countrycodes": "in",
    }
    url = f"{settings.nominatim_search_url}?{urlencode(params)}"
    request = Request(
        url,
        headers={
            "User-Agent": settings.nominatim_user_agent,
            "Accept": "application/json",
            "Accept-Language": "hi,en;q=0.6" if lang == "hi" else "en",
        },
    )
    try:
        _wait_for_rate_limit()
        with urlopen(request, timeout=settings.nominatim_timeout_seconds) as response:  # noqa: S310
            payload = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        logger.warning("Nominatim returned HTTP %s for %r", exc.code, cleaned)
        raise GeocodeServiceError("Place search is temporarily unavailable.") from exc
    except (URLError, TimeoutError, OSError) as exc:
        reason = getattr(exc, "reason", exc)
        logger.warning("Nominatim could not be reached for %r: %s", cleaned, reason)
        raise GeocodeServiceError("Place search is temporarily unavailable.") from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        logger.warning("Nominatim returned an unreadable response for %r", cleaned)
        raise GeocodeServiceError("Place search is temporarily unavailable.") from exc

    if not isinstance(payload, list):
        raise GeocodeServiceError("Place search returned an unexpected response.")

    results: list[dict[str, Any]] = []
    seen: set[tuple[str, int, int]] = set()
    for row in payload:
        place = _clean_result(row)
        if place is None:
            continue
        fingerprint = (
            place["name"].casefold(),
            round(place["lat"] * 1000),
            round(place["lng"] * 1000),
        )
        if fingerprint in seen:
            continue
        seen.add(fingerprint)
        results.append(place)
        if len(results) >= limit:
            break

    with _cache_lock:
        if len(_cache) >= MAX_CACHE_ENTRIES:
            _cache.clear()
        _cache[key] = (
            time.monotonic() + max(1, settings.nominatim_cache_ttl_seconds),
            results,
        )
    return [dict(item) for item in results]
