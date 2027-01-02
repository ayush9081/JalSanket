"""Live All-India alerts from the NDMA SACHET public feed, with a labelled
Open-Meteo rainfall fallback.

The SACHET website feed (``FetchAllAlertDetails``) is a keyless public JSON
list of active Indian disaster alerts with severity, area, issuing authority,
validity window and warning text. Responses are cached in-process for
``SACHET_CACHE_TTL_SECONDS`` (15 minutes by default), forced refreshes are
throttled, and a temporary SACHET outage reuses the last good snapshot for a
limited time.

If SACHET is unreachable and no usable cached snapshot exists, the service
derives clearly labelled rainfall alert signals from live Open-Meteo data for
a spread of Indian cities. These are prototype rainfall-threshold signals, not
official warnings. If Open-Meteo is also unreachable, the response is an
explicit ``unavailable`` payload with no invented alerts.
"""

from __future__ import annotations

import json
import logging
import re
import ssl
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings
from app.schemas.alert import (
    LiveAlertResponse,
    LiveAlertsCacheInfo,
    LiveAlertsResponse,
)
from app.services.weather_service import fetch_weather_with_meta

logger = logging.getLogger("jalsanket.live_alerts")

IST = timezone(timedelta(hours=5, minutes=30), name="IST")
_CACHE_LOCK = threading.Lock()
_SACHET_CACHE: dict[str, Any] = {
    "alerts": None,
    "monotonic": 0.0,
    "fetched_at": None,
}

# Major Indian cities spread across states/regions, used only for the
# labelled Open-Meteo rainfall fallback when SACHET is unavailable.
INDIA_FALLBACK_CITIES: tuple[dict[str, Any], ...] = (
    {"id": "patna", "name": "Patna", "state": "Bihar", "lat": 25.5941, "lng": 85.1376},
    {"id": "bhagalpur", "name": "Bhagalpur", "state": "Bihar", "lat": 25.2425, "lng": 86.9842},
    {"id": "new-delhi", "name": "New Delhi", "state": "Delhi", "lat": 28.6139, "lng": 77.2090},
    {"id": "mumbai", "name": "Mumbai", "state": "Maharashtra", "lat": 19.0760, "lng": 72.8777},
    {"id": "kolkata", "name": "Kolkata", "state": "West Bengal", "lat": 22.5726, "lng": 88.3639},
    {"id": "chennai", "name": "Chennai", "state": "Tamil Nadu", "lat": 13.0827, "lng": 80.2707},
    {"id": "bengaluru", "name": "Bengaluru", "state": "Karnataka", "lat": 12.9716, "lng": 77.5946},
    {"id": "hyderabad", "name": "Hyderabad", "state": "Telangana", "lat": 17.3850, "lng": 78.4867},
    {"id": "ahmedabad", "name": "Ahmedabad", "state": "Gujarat", "lat": 23.0225, "lng": 72.5714},
    {"id": "jaipur", "name": "Jaipur", "state": "Rajasthan", "lat": 26.9124, "lng": 75.7873},
    {"id": "lucknow", "name": "Lucknow", "state": "Uttar Pradesh", "lat": 26.8467, "lng": 80.9462},
    {"id": "bhopal", "name": "Bhopal", "state": "Madhya Pradesh", "lat": 23.2599, "lng": 77.4126},
    {"id": "ranchi", "name": "Ranchi", "state": "Jharkhand", "lat": 23.3441, "lng": 85.3096},
    {"id": "bhubaneswar", "name": "Bhubaneswar", "state": "Odisha", "lat": 20.2961, "lng": 85.8245},
    {"id": "guwahati", "name": "Guwahati", "state": "Assam", "lat": 26.1445, "lng": 91.7362},
    {"id": "thiruvananthapuram", "name": "Thiruvananthapuram", "state": "Kerala", "lat": 8.5241, "lng": 76.9366},
    {"id": "srinagar", "name": "Srinagar", "state": "Jammu and Kashmir", "lat": 34.0837, "lng": 74.7973},
    {"id": "shimla", "name": "Shimla", "state": "Himachal Pradesh", "lat": 31.1048, "lng": 77.1734},
)

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
_SACHET_TIME_RE = re.compile(
    r"^(?:[A-Za-z]{3}\s+)?([A-Za-z]{3})\s+(\d{1,2})\s+"
    r"(\d{2}):(\d{2}):(\d{2})\s+([A-Za-z]{2,5})\s+(\d{4})$"
)
_TOKEN_RE = re.compile(r"[0-9A-Za-z\u0900-\u097F]+")

_FALLBACK_THRESHOLDS_MM = {
    "moderate": 15.0,
    "high": 35.0,
}


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _now_iso() -> str:
    return _now_utc().isoformat(timespec="seconds")


def clear_caches() -> None:
    """Drop the cached SACHET snapshot (used by tests and manual resets)."""
    with _CACHE_LOCK:
        _SACHET_CACHE["alerts"] = None
        _SACHET_CACHE["monotonic"] = 0.0
        _SACHET_CACHE["fetched_at"] = None


def _clean(value: Any, max_len: int) -> str:
    if value is None:
        return ""
    text = " ".join(str(value).split())
    if len(text) > max_len:
        text = text[: max_len - 1].rstrip() + "…"
    return text


def _ssl_context() -> ssl.SSLContext:
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except Exception:  # pragma: no cover - fallback when certifi is absent
        return ssl.create_default_context()


def _http_get_json(url: str, timeout: float) -> Any:
    request = Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": (
                "JalSanketPrototype/1.0 (local development; flood awareness prototype)"
            ),
        },
    )
    with urlopen(request, timeout=timeout, context=_ssl_context()) as response:  # noqa: S310
        charset = response.headers.get_content_charset() or "utf-8"
        body = response.read().decode(charset)
    return json.loads(body)


def _fetch_sachet_payload() -> list[dict[str, Any]]:
    payload = _http_get_json(
        settings.sachet_alerts_url, settings.sachet_timeout_seconds
    )
    if not isinstance(payload, list):
        raise ValueError("Unexpected SACHET response shape.")
    return payload


def _parse_sachet_time(value: Any) -> datetime | None:
    """Parse SACHET timestamps such as ``Thu Dec 31 17:30:00 IST 2026``."""
    if not isinstance(value, str):
        return None
    raw = " ".join(value.split())
    if not raw:
        return None
    try:
        iso = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if iso.tzinfo is None:
            iso = iso.replace(tzinfo=IST)
        return iso.astimezone(timezone.utc)
    except ValueError:
        pass
    match = _SACHET_TIME_RE.match(raw)
    if not match:
        return None
    month_key, day, hour, minute, second, tz_name, year = match.groups()
    month = _MONTHS.get(month_key.lower())
    if not month:
        return None
    tz = timezone.utc if tz_name.upper() in {"UTC", "GMT", "Z"} else IST
    try:
        parsed = datetime(
            int(year), month, int(day), int(hour), int(minute), int(second), tzinfo=tz
        )
    except ValueError:
        return None
    return parsed.astimezone(timezone.utc)


def _parse_centroid(value: Any) -> tuple[float | None, float | None]:
    """SACHET centroids are ``"lng,lat"`` strings."""
    if not isinstance(value, str) or "," not in value:
        return None, None
    parts = [part.strip() for part in value.split(",")]
    if len(parts) != 2:
        return None, None
    try:
        lng = float(parts[0])
        lat = float(parts[1])
    except ValueError:
        return None, None
    if not (-180 <= lng <= 180 and -90 <= lat <= 90):
        return None, None
    return round(lat, 4), round(lng, 4)


def _normalize_severity(
    severity: Any, color: Any = None, level: Any = None
) -> str:
    raw = str(severity or "").strip().upper()
    if raw in {"HIGH", "SEVERE", "EXTREME", "CRITICAL", "RED"}:
        return "high"
    if raw in {"MEDIUM", "MODERATE", "ORANGE"}:
        return "moderate"
    if raw in {"LOW", "WATCH", "MINOR", "YELLOW", "GREEN"}:
        return "low"
    combined = " ".join(str(item or "") for item in (color, level)).upper()
    if any(token in combined for token in ("RED", "HIGH", "SEVERE", "EXTREME", "CRITICAL")):
        return "high"
    if any(token in combined for token in ("ORANGE", "MEDIUM", "MODERATE")):
        return "moderate"
    return "low"


def _match_type(text: str) -> str | None:
    if not text:
        return None
    if any(
        token in text
        for token in (
            "avalanche", "landslide", "earthquake", "cloudburst", "glacial",
            "glof", "हिमस्खलन", "भूस्खलन", "भूकंप",
        )
    ):
        return "geological"
    if any(token in text for token in ("flood", "inundat", "बाढ़", "बाढ", "जलप्रलय", "selab")):
        return "flood"
    if any(token in text for token in ("waterlog", "जलभराव")):
        return "waterlogging"
    if any(token in text for token in ("road block", "blocked road", "road closure", "traffic", "सड़क अवरोध", "सड़क बंद")):
        return "road_blockage"
    if any(token in text for token in ("rain", "drizzle", "shower", "वर्षा", "बारिश", "मेघ")):
        return "rainfall"
    if any(
        token in text
        for token in (
            "thunder", "lightning", "hail", "wind", "cyclone", "fog", "heat",
            "cold", "snow", "frost", "dust", "storm", "temperature", "hot",
            "wave", "मौसम", "आंधी", "बिजली", "कोहरा", "लू", "शीतलहर", "चक्रवात",
        )
    ):
        return "weather"
    return None


def _map_alert_type(disaster: str, message: str) -> str:
    return (
        _match_type(disaster.lower())
        or _match_type(message.lower())
        or "advisory"
    )


def _parse_sachet_item(item: dict[str, Any]) -> dict[str, Any] | None:
    raw_id = item.get("identifier")
    if raw_id is None:
        return None
    identifier = re.sub(r"[^A-Za-z0-9_.-]", "", str(raw_id).strip())[:64]
    if not identifier:
        return None

    disaster_raw = _clean(item.get("disaster_type"), 80)
    area_raw = _clean(item.get("area_description"), 160)
    warning_raw = _clean(item.get("warning_message"), 1500)
    if not (disaster_raw or area_raw or warning_raw):
        # Incomplete row with no useful alert content — skip it.
        return None
    disaster = disaster_raw or "Alert"
    area = area_raw or "India"
    warning = warning_raw or f"{disaster} alert for {area}."

    title_raw = f"{disaster} — {area}"
    title = title_raw if len(title_raw) <= 140 else title_raw[:137].rstrip() + "…"
    issued_at = _parse_sachet_time(item.get("effective_start_time"))
    expires_at = _parse_sachet_time(item.get("effective_end_time"))
    lat, lng = _parse_centroid(item.get("centroid"))
    try:
        area_covered = float(item.get("area_covered"))
    except (TypeError, ValueError):
        area_covered = None
    if area_covered is not None:
        area_covered = round(area_covered, 2)

    source_url = None
    if settings.sachet_cap_url:
        source_url = (
            f"{settings.sachet_cap_url}?{urlencode({'identifier': str(raw_id).strip()})}"
        )

    return {
        "ref": f"sachet:{identifier}",
        "title": title,
        "message": warning,
        "severity": _normalize_severity(
            item.get("severity"), item.get("severity_color"), item.get("severity_level")
        ),
        "alert_type": _map_alert_type(disaster, warning),
        "area_name": area,
        "alert_source": _clean(item.get("alert_source"), 120) or "NDMA SACHET",
        "source_label": "ndma_sachet",
        "source_url": source_url,
        "issued_at": issued_at,
        "expires_at": expires_at,
        "area_covered_km2": area_covered,
        "lat": lat,
        "lng": lng,
        "language": _clean(item.get("actual_lang"), 16) or None,
        "is_simulated": False,
        "is_live": True,
    }


def _parse_sachet_payload(
    payload: list[dict[str, Any]], fetched_at: datetime
) -> list[dict[str, Any]]:
    now = _now_utc()
    alerts: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in payload:
        if not isinstance(item, dict):
            continue
        parsed = _parse_sachet_item(item)
        if parsed is None or parsed["ref"] in seen:
            continue
        expires_at = parsed.get("expires_at")
        if isinstance(expires_at, datetime) and expires_at <= now:
            continue
        seen.add(parsed["ref"])
        alerts.append(parsed)
    return alerts


def _get_sachet_snapshot(force_refresh: bool) -> dict[str, Any]:
    """Return the cached/fresh SACHET snapshot, or an error when unavailable."""
    now_mono = time.monotonic()
    ttl = max(1, int(settings.sachet_cache_ttl_seconds))
    with _CACHE_LOCK:
        cached_alerts = _SACHET_CACHE["alerts"]
        cached_mono = float(_SACHET_CACHE["monotonic"] or 0.0)
        cached_fetched_at = _SACHET_CACHE["fetched_at"]
        age = now_mono - cached_mono if cached_alerts is not None else None

        if cached_alerts is not None and age is not None:
            min_refresh = max(1, int(settings.sachet_min_refresh_seconds))
            if not force_refresh and age < ttl:
                return {
                    "alerts": cached_alerts,
                    "fetched_at": cached_fetched_at,
                    "cache": {"hit": True, "ttl_seconds": ttl, "stale": False},
                }
            if force_refresh and age < min_refresh:
                return {
                    "alerts": cached_alerts,
                    "fetched_at": cached_fetched_at,
                    "cache": {"hit": True, "ttl_seconds": ttl, "stale": False},
                }

        try:
            fetched_at = _now_utc()
            alerts = _parse_sachet_payload(_fetch_sachet_payload(), fetched_at)
            _SACHET_CACHE["alerts"] = alerts
            _SACHET_CACHE["monotonic"] = time.monotonic()
            _SACHET_CACHE["fetched_at"] = fetched_at
            return {
                "alerts": alerts,
                "fetched_at": fetched_at,
                "cache": {"hit": False, "ttl_seconds": ttl, "stale": False},
            }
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
            logger.warning(
                "NDMA SACHET feed request failed (%s); checking cached snapshot/fallback.",
                exc,
            )
            stale_max = max(1, int(settings.sachet_stale_max_age_seconds))
            if (
                cached_alerts is not None
                and age is not None
                and age <= stale_max
            ):
                return {
                    "alerts": cached_alerts,
                    "fetched_at": cached_fetched_at,
                    "cache": {"hit": True, "ttl_seconds": ttl, "stale": True},
                    "error": f"{type(exc).__name__}: SACHET feed unreachable",
                }
            return {
                "alerts": None,
                "fetched_at": None,
                "cache": {"hit": False, "ttl_seconds": ttl, "stale": False},
                "error": f"{type(exc).__name__}: SACHET feed unreachable",
            }


def _open_meteo_rainfall_alerts() -> dict[str, Any]:
    """Build labelled Open-Meteo rainfall signals across Indian cities."""
    now = _now_utc()

    def _city_snapshot(city: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any] | None]:
        try:
            snapshot, _meta = fetch_weather_with_meta(float(city["lat"]), float(city["lng"]))
        except Exception:  # defensive: weather service already returns fallbacks
            return city, None
        return city, snapshot if isinstance(snapshot, dict) else None

    max_workers = min(8, len(INDIA_FALLBACK_CITIES))
    with ThreadPoolExecutor(
        max_workers=max_workers, thread_name_prefix="live-alerts"
    ) as pool:
        results = list(pool.map(_city_snapshot, INDIA_FALLBACK_CITIES))

    live_count = 0
    fetched_stamps: list[str] = []
    alerts: list[dict[str, Any]] = []

    for city, snapshot in results:
        if not snapshot or snapshot.get("data_source") != "live_open_meteo":
            continue
        live_count += 1
        fetched_at_raw = str(snapshot.get("fetched_at") or _now_iso())
        fetched_stamps.append(fetched_at_raw)
        rainfall = snapshot.get("rainfall") or {}
        observed = round(max(0.0, float(rainfall.get("last_24h_mm") or 0.0)), 1)
        forecast = round(max(0.0, float(rainfall.get("next_24h_mm") or 0.0)), 1)
        if forecast > observed:
            basis = "next_24h"
            value = forecast
        else:
            basis = "last_24h"
            value = observed

        if value < _FALLBACK_THRESHOLDS_MM["moderate"]:
            continue
        severity = (
            "high"
            if value >= _FALLBACK_THRESHOLDS_MM["high"]
            else "moderate"
        )
        try:
            issued_at = datetime.fromisoformat(fetched_at_raw.replace("Z", "+00:00"))
            if issued_at.tzinfo is None:
                issued_at = issued_at.replace(tzinfo=timezone.utc)
        except ValueError:
            issued_at = now
        expires_at = issued_at + timedelta(
            minutes=max(1, int(settings.alert_active_window_minutes))
        )
        basis_label = "last 24 hours" if basis == "last_24h" else "next 24 hours"
        alerts.append(
            {
                "ref": f"openmeteo:{city['id']}",
                "title": f"Heavy rainfall signal — {city['name']}, {city['state']}",
                "message": (
                    f"Open-Meteo 24-hour rainfall signal of {value:.1f} mm "
                    f"({basis_label}; observed {observed:.1f} mm, forecast "
                    f"{forecast:.1f} mm). This is a rainfall-threshold prototype "
                    "signal, not an official weather warning."
                ),
                "severity": severity,
                "alert_type": "rainfall",
                "area_name": f"{city['name']}, {city['state']}",
                "alert_source": "Open-Meteo rainfall signal (JalSanket prototype)",
                "source_label": "open_meteo_rainfall",
                "source_url": "https://open-meteo.com/",
                "issued_at": issued_at,
                "expires_at": expires_at,
                "area_covered_km2": None,
                "lat": float(city["lat"]),
                "lng": float(city["lng"]),
                "language": "en",
                "is_simulated": False,
                "is_live": True,
            }
        )

    return {
        "alerts": alerts,
        "live_count": live_count,
        "total_count": len(INDIA_FALLBACK_CITIES),
        "fetched_at": max(fetched_stamps) if fetched_stamps else _now_iso(),
    }


def _alert_sort_key(alert: dict[str, Any]) -> tuple[int, float, str]:
    rank = {"high": 0, "moderate": 1, "low": 2}.get(str(alert.get("severity")), 3)
    issued = alert.get("issued_at")
    issued_ts = issued.timestamp() if isinstance(issued, datetime) else 0.0
    return (rank, -issued_ts, str(alert.get("ref") or ""))


def _matches_query(alert: dict[str, Any], query: str) -> bool:
    tokens = _TOKEN_RE.findall(query.lower())
    if not tokens:
        return True
    haystack = " ".join(
        str(alert.get(field) or "")
        for field in ("title", "message", "area_name", "alert_source", "alert_type")
    ).lower()
    return all(token in haystack for token in tokens)


def get_live_alerts(
    *,
    severity: str = "all",
    q: str | None = None,
    limit: int = 100,
    force_refresh: bool = False,
) -> LiveAlertsResponse:
    """Return live All-India alerts with metadata and optional filters."""
    now = _now_utc()
    snapshot = _get_sachet_snapshot(force_refresh=force_refresh)
    alerts_raw: list[dict[str, Any]]
    fallback_reason: str | None = None

    if snapshot.get("alerts") is not None:
        alerts_raw = snapshot["alerts"]
        fetched_at = snapshot.get("fetched_at") or now
        data_source = "live_sachet_ndma"
        source_name = "NDMA SACHET"
        source_label = "ndma_sachet"
        source_url = settings.sachet_feed_url or None
        is_live = True
        is_fallback = False
        cache_info = snapshot.get("cache") or {}
        if cache_info.get("stale"):
            fallback_reason = (
                "SACHET feed temporarily unreachable; showing the last cached snapshot."
            )
    else:
        fallback = _open_meteo_rainfall_alerts()
        if int(fallback.get("live_count") or 0) > 0:
            alerts_raw = fallback["alerts"]
            try:
                fetched_at = datetime.fromisoformat(
                    str(fallback["fetched_at"]).replace("Z", "+00:00")
                )
                if fetched_at.tzinfo is None:
                    fetched_at = fetched_at.replace(tzinfo=timezone.utc)
            except ValueError:
                fetched_at = now
            data_source = "live_open_meteo_rainfall"
            source_name = "Open-Meteo (rainfall signals)"
            source_label = "open_meteo_rainfall"
            source_url = "https://open-meteo.com/"
            is_live = True
            is_fallback = True
            fallback_reason = (
                "NDMA SACHET feed could not be reached; showing Open-Meteo "
                "rainfall-derived signals instead."
            )
            cache_info = {
                "hit": False,
                "ttl_seconds": max(1, int(settings.weather_cache_ttl_seconds)),
                "stale": False,
            }
        else:
            alerts_raw = []
            fetched_at = now
            data_source = "unavailable"
            source_name = "Unavailable"
            source_label = "unavailable"
            source_url = None
            is_live = False
            is_fallback = True
            fallback_reason = (
                "NDMA SACHET and Open-Meteo are both unreachable right now."
            )
            cache_info = {"hit": False, "ttl_seconds": 0, "stale": False}

    cleaned_query = " ".join(str(q or "").split())
    filtered: list[dict[str, Any]] = []
    for alert in alerts_raw:
        if severity != "all" and alert.get("severity") != severity:
            continue
        if cleaned_query and not _matches_query(alert, cleaned_query):
            continue
        filtered.append(alert)
    filtered.sort(key=_alert_sort_key)
    limited = filtered[: max(1, min(int(limit), 200))]

    return LiveAlertsResponse(
        generated_at=now,
        fetched_at=fetched_at,
        data_source=data_source,
        source_name=source_name,
        source_url=source_url,
        source_label=source_label,
        is_live=is_live,
        is_fallback=is_fallback,
        fallback_reason=fallback_reason,
        cache=LiveAlertsCacheInfo(**cache_info),
        count=len(limited),
        alerts=[LiveAlertResponse(**alert) for alert in limited],
    )


def find_live_alert(alert_ref: str) -> LiveAlertResponse | None:
    """Look up one active live alert by its ``ref`` (used for dispatch previews)."""
    ref = str(alert_ref or "").strip()
    if not ref or len(ref) > 80:
        return None
    live = get_live_alerts(severity="all", limit=200)
    for alert in live.alerts:
        if alert.ref == ref:
            return alert
    return None
