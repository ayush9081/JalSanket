"""Four-level flood risk for major Bihar districts from live Open-Meteo data.

Each district is scored with the same transparent rainfall thresholds as the
Phase 2 prototype risk indicator, then mapped to four colour-coded bands:

    low (green) -> moderate (yellow) -> high (orange) -> critical (red)

The result is a rainfall/weather-derived planning indicator, **not** an
official flood warning. Every district item keeps its own ``data_source``
(``live_open_meteo`` or ``fallback_estimate``) so the UI can label fallback
values honestly when Open-Meteo is unreachable.

Weather fetches reuse :func:`app.services.weather_service.fetch_weather_with_meta`
so the existing 10-minute in-process cache, timeout and fallback behaviour
apply per district.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

from app.config import settings
from app.services.weather_service import (
    RISK_THRESHOLDS,
    THUNDERSTORM_CODES,
    compute_risk_indicator,
    fetch_weather_with_meta,
)

# Major Bihar districts, centred on the district headquarters / main urban
# centre. Coordinates are WGS84 and intentionally rounded to 4 decimals.
BIHAR_DISTRICTS: list[dict[str, Any]] = [
    {"id": "patna", "name": "Patna", "name_hi": "पटना", "lat": 25.5941, "lng": 85.1376},
    {"id": "bhagalpur", "name": "Bhagalpur", "name_hi": "भागलपुर", "lat": 25.2425, "lng": 86.9842},
    {"id": "darbhanga", "name": "Darbhanga", "name_hi": "दरभंगा", "lat": 26.1542, "lng": 85.8918},
    {"id": "muzaffarpur", "name": "Muzaffarpur", "name_hi": "मुजफ्फरपुर", "lat": 26.1209, "lng": 85.3647},
    {"id": "purnia", "name": "Purnia", "name_hi": "पूर्णिया", "lat": 25.7771, "lng": 87.4753},
    {"id": "katihar", "name": "Katihar", "name_hi": "कटिहार", "lat": 25.5394, "lng": 87.5714},
    {"id": "gaya", "name": "Gaya", "name_hi": "गया", "lat": 24.7914, "lng": 85.0002},
    {"id": "samastipur", "name": "Samastipur", "name_hi": "समस्तीपुर", "lat": 25.8629, "lng": 85.7811},
    {"id": "saharsa", "name": "Saharsa", "name_hi": "सहरसा", "lat": 25.8804, "lng": 86.6010},
    {"id": "saran", "name": "Saran", "name_hi": "सारण", "lat": 25.7815, "lng": 84.7477},
    {"id": "araria", "name": "Araria", "name_hi": "अररिया", "lat": 26.1352, "lng": 87.4667},
    {"id": "sitamarhi", "name": "Sitamarhi", "name_hi": "सीतामढ़ी", "lat": 26.5955, "lng": 85.4808},
    {"id": "madhubani", "name": "Madhubani", "name_hi": "मधुबनी", "lat": 26.3537, "lng": 86.0717},
    {"id": "khagaria", "name": "Khagaria", "name_hi": "खगड़िया", "lat": 25.5027, "lng": 86.4672},
    {"id": "begusarai", "name": "Begusarai", "name_hi": "बेगूसराय", "lat": 25.4182, "lng": 86.1272},
    {"id": "nalanda", "name": "Nalanda", "name_hi": "नालंदा", "lat": 25.2000, "lng": 85.5235},
]

_LEVEL_LABELS: dict[str, str] = {
    "low": "Low",
    "moderate": "Moderate",
    "high": "High",
    "critical": "Critical",
}

# Four-level thresholds. Rainfall bands reuse the Phase 2 prototype values;
# score cut-offs turn the additive score into four ordered risk levels.
DISTRICT_RISK_RULES: dict[str, float] = {
    "moderate_24h_mm": RISK_THRESHOLDS["moderate_24h_mm"],
    "heavy_24h_mm": RISK_THRESHOLDS["heavy_24h_mm"],
    "very_heavy_24h_mm": RISK_THRESHOLDS["very_heavy_24h_mm"],
    "heavy_hourly_mm": RISK_THRESHOLDS["heavy_hourly_mm"],
    "intense_hourly_mm": RISK_THRESHOLDS["intense_hourly_mm"],
    "high_score": 3.0,
    "critical_score": 5.0,
    "max_score": float(RISK_THRESHOLDS["max_score"]),
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def compute_district_flood_risk(weather: dict[str, Any]) -> dict[str, Any]:
    """Map a weather snapshot to Low / Moderate / High / Critical.

    Rules (all thresholds in ``DISTRICT_RISK_RULES``):
      * Critical (red): either 24 h total >= 115.6 mm, both 24 h totals >= 64.5 mm,
        or the additive score >= 5.
      * High (orange): either 24 h total >= 64.5 mm, peak next-hour rain >= 20 mm,
        or the additive score >= 3.
      * Moderate (yellow): either 24 h total >= 15.6 mm, peak next-hour rain
        >= 7.5 mm, a thunderstorm now, or the additive score >= 1.
      * Low (green): otherwise.

    The additive score and factors are the same transparent prototype rules as
    ``compute_risk_indicator`` (24 h rain bands, peak hourly rain, thunderstorm).
    """
    base = compute_risk_indicator(weather)
    rainfall = weather.get("rainfall") or {}
    current = weather.get("current") or {}

    last_24h = float(rainfall.get("last_24h_mm") or 0.0)
    next_24h = float(rainfall.get("next_24h_mm") or 0.0)
    peak_hourly = float(rainfall.get("peak_hourly_next_24h_mm") or 0.0)
    weather_code = current.get("weather_code")
    thunderstorm = isinstance(weather_code, (int, float)) and int(weather_code) in THUNDERSTORM_CODES

    moderate_mm = DISTRICT_RISK_RULES["moderate_24h_mm"]
    heavy_mm = DISTRICT_RISK_RULES["heavy_24h_mm"]
    very_heavy_mm = DISTRICT_RISK_RULES["very_heavy_24h_mm"]
    heavy_hourly = DISTRICT_RISK_RULES["heavy_hourly_mm"]
    intense_hourly = DISTRICT_RISK_RULES["intense_hourly_mm"]
    score = int(base["score"])

    if (
        last_24h >= very_heavy_mm
        or next_24h >= very_heavy_mm
        or (last_24h >= heavy_mm and next_24h >= heavy_mm)
        or score >= int(DISTRICT_RISK_RULES["critical_score"])
    ):
        level_key = "critical"
    elif (
        last_24h >= heavy_mm
        or next_24h >= heavy_mm
        or peak_hourly >= intense_hourly
        or score >= int(DISTRICT_RISK_RULES["high_score"])
    ):
        level_key = "high"
    elif (
        last_24h >= moderate_mm
        or next_24h >= moderate_mm
        or peak_hourly >= heavy_hourly
        or thunderstorm
        or score >= 1
    ):
        level_key = "moderate"
    else:
        level_key = "low"

    return {
        "level": _LEVEL_LABELS[level_key],
        "level_key": level_key,
        "score": score,
        "max_score": int(base["max_score"]),
        "factors": base["factors"],
    }


def _district_item(district: dict[str, Any], *, force_refresh: bool = False) -> dict[str, Any]:
    snapshot, _cache_meta = fetch_weather_with_meta(
        float(district["lat"]), float(district["lng"]), force_refresh=force_refresh
    )
    is_live = snapshot.get("data_source") == "live_open_meteo"
    return {
        "id": district["id"],
        "name": district["name"],
        "name_hi": district["name_hi"],
        "lat": float(district["lat"]),
        "lng": float(district["lng"]),
        "risk": compute_district_flood_risk(snapshot),
        "current": dict(snapshot.get("current") or {}),
        "rainfall": dict(snapshot.get("rainfall") or {}),
        "data_source": snapshot.get("data_source", "fallback_estimate"),
        "is_live": is_live,
        "fetched_at": snapshot.get("fetched_at") or _now_iso(),
        "fallback_reason": snapshot.get("fallback_reason"),
    }


def fetch_bihar_flood_risk(*, force_refresh: bool = False) -> dict[str, Any]:
    """Return the full district flood-risk payload for the API response.

    Fetches run in a small thread pool and share the per-coordinate weather
    cache (10 minutes by default). Any individual Open-Meteo failure yields a
    clearly labelled fallback estimate for that district instead of failing
    the whole response.
    """
    districts = BIHAR_DISTRICTS
    max_workers = min(6, len(districts))
    with ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="flood-risk") as pool:
        items = list(
            pool.map(
                lambda district: _district_item(district, force_refresh=force_refresh),
                districts,
            )
        )

    total_count = len(items)
    live_count = sum(1 for item in items if item["is_live"])
    if live_count == total_count:
        data_source = "live_open_meteo"
    elif live_count == 0:
        data_source = "fallback_estimate"
    else:
        data_source = "mixed"

    return {
        "generated_at": _now_iso(),
        "data_source": data_source,
        "live_count": live_count,
        "total_count": total_count,
        "cache_ttl_seconds": max(1, int(settings.weather_cache_ttl_seconds)),
        "thresholds": dict(DISTRICT_RISK_RULES),
        "districts": items,
    }
