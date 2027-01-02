"""Chronological community timeline (newest first).

Combines live NDMA SACHET alerts, live Open-Meteo rainfall/weather updates
and real backend events (community reports, risk changes, admin notes) from
the database. Seeded ``sample_prototype`` rows are never returned.
"""

from __future__ import annotations

import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.timeline import TimelineEvent
from app.models.user import User
from app.schemas.timeline import TimelineEventResponse
from app.services import live_alerts_service, weather_service
from app.services.geo import haversine_km
from app.utils.security import get_current_verified_user

router = APIRouter(prefix="/timeline", tags=["Timeline"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_verified_user)]

TimelineEventFilter = Literal[
    "all", "alert", "rainfall", "report", "risk_change", "admin_update"
]

_LIVE_ID_OFFSETS = {
    "sachet": 0,
    "open_meteo_rainfall": 1_000_000_000,
    "open_meteo_weather": 2_000_000_000,
}


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _parse_iso(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return _as_utc(value)
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return _as_utc(parsed)


def _number(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _live_id(namespace: str, key: str) -> int:
    """Stable negative id for a live item (database ids stay positive)."""
    digest = hashlib.sha256(f"{namespace}:{key}".encode("utf-8")).digest()
    value = int.from_bytes(digest[:4], "big") % 900_000_000
    return -(1 + _LIVE_ID_OFFSETS.get(namespace, 3_000_000_000) + value)


def _area_matches(area: str, *values: str | None) -> bool:
    if not area:
        return True
    needle = area.casefold()
    return any(needle in str(value or "").casefold() for value in values)


def _within_radius(
    *,
    center_lat: float | None,
    center_lng: float | None,
    radius_km: float,
    lat: Any,
    lng: Any,
) -> bool:
    if center_lat is None or center_lng is None:
        return False
    try:
        target_lat = float(lat)
        target_lng = float(lng)
    except (TypeError, ValueError):
        return False
    distance = haversine_km(center_lat, center_lng, target_lat, target_lng)
    return distance <= radius_km


def _truncate(value: str, limit: int) -> str:
    return value if len(value) <= limit else value[: limit - 1].rstrip() + "…"


def _build_alert_event(alert: Any, fallback_time: datetime) -> TimelineEventResponse:
    source_label = str(alert.source_label)
    namespace = "sachet" if source_label == "ndma_sachet" else "open_meteo_rainfall"

    message = " ".join(str(alert.message or "").split())
    parts: list[str] = [message] if message else []
    if alert.alert_source:
        parts.append(f"Issued by {alert.alert_source}.")
    parts.append(f"Severity: {str(alert.severity).capitalize()}.")
    if alert.expires_at is not None:
        expires = _as_utc(alert.expires_at).strftime("%d %b %Y, %H:%M UTC")
        parts.append(f"Valid until {expires}.")

    issued_at = alert.issued_at if isinstance(alert.issued_at, datetime) else fallback_time
    return TimelineEventResponse(
        id=_live_id(namespace, str(alert.ref)),
        event_type="alert",
        title=_truncate(str(alert.title), 180),
        details=_truncate(" ".join(parts), 3000),
        source_label=source_label,
        area_name=alert.area_name or None,
        timestamp=_as_utc(issued_at),
    )


def _build_weather_event(
    city: dict[str, Any], snapshot: dict[str, Any], fallback_time: datetime
) -> TimelineEventResponse:
    current = snapshot.get("current") or {}
    rainfall = snapshot.get("rainfall") or {}
    last_24h = _number(rainfall.get("last_24h_mm")) or 0.0
    next_24h = _number(rainfall.get("next_24h_mm")) or 0.0
    temperature = _number(current.get("temperature_c"))
    condition = str(current.get("condition_label") or "Current conditions").strip()

    facts: list[str] = []
    if temperature is not None:
        facts.append(f"{condition}, {temperature:.1f}°C now")
    else:
        facts.append(f"{condition} now")
    facts.append(
        f"Rainfall last 24 h {last_24h:.1f} mm; next 24 h {next_24h:.1f} mm"
    )
    probability = _number(rainfall.get("max_probability_next_24h_pct"))
    if probability is not None:
        facts.append(f"peak chance of rain {probability:.0f}%")

    area_name = f"{city['name']}, {city['state']}"
    return TimelineEventResponse(
        id=_live_id("open_meteo_weather", str(city["id"])),
        event_type="rainfall",
        title=f"Rainfall update — {area_name}",
        details=f"Open-Meteo live weather: {'; '.join(facts)}.",
        source_label="open_meteo_weather",
        area_name=area_name,
        timestamp=_parse_iso(snapshot.get("fetched_at")) or fallback_time,
    )


def _fetch_weather_updates(
    area: str,
    fallback_time: datetime,
    *,
    lat: float | None = None,
    lng: float | None = None,
    radius_km: float = 50.0,
) -> list[TimelineEventResponse]:
    has_center = lat is not None and lng is not None
    cities = []
    for city in live_alerts_service.INDIA_FALLBACK_CITIES:
        text_match = bool(area) and _area_matches(area, f"{city['name']}, {city['state']}")
        coord_match = has_center and _within_radius(
            center_lat=lat,
            center_lng=lng,
            radius_km=radius_km,
            lat=city.get("lat"),
            lng=city.get("lng"),
        )
        # With neither a text filter nor coordinates, keep every city (default feed).
        if (not area and not has_center) or text_match or coord_match:
            cities.append(city)
    if not cities:
        return []

    def _city_snapshot(
        city: dict[str, Any],
    ) -> tuple[dict[str, Any], dict[str, Any] | None]:
        try:
            snapshot, _meta = weather_service.fetch_weather_with_meta(
                float(city["lat"]), float(city["lng"])
            )
        except Exception:  # defensive: weather service already returns fallbacks
            return city, None
        return city, snapshot if isinstance(snapshot, dict) else None

    max_workers = min(8, len(cities))
    with ThreadPoolExecutor(
        max_workers=max_workers, thread_name_prefix="timeline-weather"
    ) as pool:
        results = list(pool.map(_city_snapshot, cities))

    events: list[TimelineEventResponse] = []
    for city, snapshot in results:
        if not snapshot or snapshot.get("data_source") != "live_open_meteo":
            continue
        events.append(_build_weather_event(city, snapshot, fallback_time))
    return events


@router.get(
    "",
    response_model=list[TimelineEventResponse],
    summary="List timeline events (live alerts/weather + real backend events)",
)
def list_timeline(
    db: DbSession,
    current_user: CurrentUser,
    area: Annotated[str | None, Query(max_length=120)] = None,
    lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
    lng: Annotated[float | None, Query(ge=-180, le=180)] = None,
    radius_km: Annotated[float, Query(ge=1, le=500)] = 50.0,
    event_type: Annotated[TimelineEventFilter, Query()] = "all",
    limit: Annotated[int, Query(ge=1, le=200)] = 60,
) -> list[TimelineEventResponse]:
    cleaned_area = " ".join((area or "").split())
    # Coordinates only apply when both are present; a lone value is ignored.
    center_lat = lat if lat is not None and lng is not None else None
    center_lng = lng if lat is not None and lng is not None else None
    has_center = center_lat is not None and center_lng is not None
    filtering = bool(cleaned_area) or has_center
    now = datetime.now(timezone.utc)
    items: list[TimelineEventResponse] = []

    # Real backend events only; seeded sample/prototype rows are hidden.
    stmt = select(TimelineEvent).where(
        TimelineEvent.source_label != "sample_prototype"
    )
    if event_type != "all":
        stmt = stmt.where(TimelineEvent.event_type == event_type)
    if cleaned_area:
        stmt = stmt.where(TimelineEvent.area_name.ilike(f"%{cleaned_area}%"))
    rows = db.scalars(
        stmt.order_by(TimelineEvent.timestamp.desc(), TimelineEvent.id.desc()).limit(limit)
    )
    # Database events have no coordinates: they match the text filter only.
    if not (has_center and not cleaned_area):
        items.extend(TimelineEventResponse.model_validate(row) for row in rows)

    if event_type in ("all", "alert"):
        live = live_alerts_service.get_live_alerts(severity="all", limit=200)
        for alert in live.alerts:
            if filtering:
                text_match = bool(cleaned_area) and _area_matches(
                    cleaned_area, alert.area_name, alert.title
                )
                coord_match = has_center and _within_radius(
                    center_lat=center_lat,
                    center_lng=center_lng,
                    radius_km=radius_km,
                    lat=alert.lat,
                    lng=alert.lng,
                )
                if not (text_match or coord_match):
                    continue
            items.append(_build_alert_event(alert, live.fetched_at))

    if event_type in ("all", "rainfall"):
        items.extend(
            _fetch_weather_updates(
                cleaned_area,
                now,
                lat=center_lat,
                lng=center_lng,
                radius_km=radius_km,
            )
        )

    items.sort(
        key=lambda item: (_as_utc(item.timestamp).timestamp(), item.id),
        reverse=True,
    )
    return items[:limit]
