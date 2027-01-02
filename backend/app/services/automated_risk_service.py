"""Automated live flood / heavy-rain risk signals for a selected area.

These signals are derived on demand from live Open-Meteo weather and active
NDMA SACHET / Open-Meteo rainfall alerts. They are clearly labelled
``data_label="automated_live_risk"`` and are never inserted into the
community ``flood_reports`` table, so user-submitted reports cannot be
overwritten, mixed with or mistaken for automated detections.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

from app.schemas.report import AutomatedRiskSignal
from app.services import live_alerts_service
from app.services.alert_engine import evaluate_weather_snapshot
from app.services.geo import haversine_km

AUTOMATED_RISK_RADIUS_KM = 100.0
MAX_AUTOMATED_RISK_SIGNALS = 6
_RELEVANT_ALERT_TYPES = {"flood", "rainfall", "waterlogging"}
_TOKEN_RE = re.compile(r"[0-9A-Za-z\u0900-\u097F]+")
_SEVERITY_RANK = {"high": 0, "moderate": 1, "low": 2}
# Generic / state-level tokens should not by themselves make a distant report
# or alert look like it belongs to the selected locality.
_STOP_TOKENS = {
    "india", "district", "state", "city", "ward", "riverside", "near", "area",
    "north", "south", "east", "west", "new", "the", "and", "for",
    "andhra", "arunachal", "assam", "bihar", "chhattisgarh", "gujarat",
    "haryana", "himachal", "jharkhand", "karnataka", "kerala", "madhya",
    "maharashtra", "manipur", "meghalaya", "mizoram", "nagaland", "odisha",
    "punjab", "rajasthan", "sikkim", "tamil", "telangana", "tripura",
    "uttar", "uttarakhand", "bengal", "delhi", "jammu", "kashmir", "ladakh",
    "puducherry", "chandigarh", "andaman", "nicobar", "lakshadweep",
    "dadra", "haveli", "daman", "diu",
}


def _utc(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _tokens(value: str | None) -> set[str]:
    return {
        token
        for token in _TOKEN_RE.findall(str(value or "").casefold())
        if len(token) >= 3 and token not in _STOP_TOKENS
    }


def text_areas_match(area: str | None, *values: str | None) -> bool:
    """True when the selected area shares a meaningful token with a label."""
    selected = _tokens(area)
    if not selected:
        return False
    for value in values:
        haystack = str(value or "").casefold()
        if not haystack:
            continue
        if area and str(area).strip().casefold() in haystack:
            return True
        if selected & _tokens(haystack):
            return True
    return False


def _within_radius(
    center_lat: float,
    center_lng: float,
    lat: Any,
    lng: Any,
    *,
    radius_km: float = AUTOMATED_RISK_RADIUS_KM,
) -> bool:
    try:
        target_lat = float(lat)
        target_lng = float(lng)
    except (TypeError, ValueError):
        return False
    return haversine_km(center_lat, center_lng, target_lat, target_lng) <= radius_km


def _area_label(area_name: str | None, lat: float, lng: float) -> str:
    cleaned = " ".join(str(area_name or "").split())
    return cleaned or f"{lat:.3f}, {lng:.3f}"


def _weather_signal(
    snapshot: dict[str, Any],
    *,
    lat: float,
    lng: float,
    area_name: str | None,
) -> AutomatedRiskSignal | None:
    """Build a rainfall-threshold signal only from a verified live snapshot."""
    if not isinstance(snapshot, dict):
        return None
    if snapshot.get("data_source") != "live_open_meteo":
        return None

    evaluation = evaluate_weather_snapshot(snapshot)
    level = str(evaluation.get("level") or "low")
    if level == "low":
        return None

    rainfall_mm = float(evaluation.get("rainfall_mm") or 0.0)
    observed = float(evaluation.get("observed_24h_mm") or 0.0)
    forecast = float(evaluation.get("forecast_24h_mm") or 0.0)
    basis = str(evaluation.get("rainfall_basis") or "last_24h")
    basis_label = "last 24 hours" if basis == "last_24h" else "next 24 hours"
    severity = "high" if level in ("high", "critical") else "moderate"
    label = _area_label(area_name, lat, lng)
    issued_at = (
        _utc(evaluation.get("fetched_at"))
        or _utc(snapshot.get("fetched_at"))
        or datetime.now(timezone.utc)
    )
    return AutomatedRiskSignal(
        id=f"automated-rainfall-{round(lat, 3):.3f},{round(lng, 3):.3f}",
        title=f"Automated heavy-rain risk — {label}",
        description=(
            f"Live Open-Meteo rainfall signal: {rainfall_mm:.1f} mm in the "
            f"{basis_label} (observed {observed:.1f} mm, forecast "
            f"{forecast:.1f} mm). Automated rainfall-threshold signal, not a "
            "user report or an official warning."
        ),
        kind="heavy_rain",
        severity=severity,
        risk_level=level,
        area_name=label,
        lat=lat,
        lng=lng,
        source_label="open_meteo_weather",
        source_name="Open-Meteo live weather",
        source_url="https://open-meteo.com/",
        issued_at=issued_at,
        observed_24h_mm=round(observed, 1),
        forecast_24h_mm=round(forecast, 1),
        rainfall_mm=round(rainfall_mm, 1),
        rainfall_basis="next_24h" if basis == "next_24h" else "last_24h",
    )


def _alert_kind(alert: Any) -> str | None:
    alert_type = str(getattr(alert, "alert_type", "") or "")
    if alert_type == "flood":
        return "flood"
    if alert_type == "waterlogging":
        return "waterlogging"
    if alert_type == "rainfall":
        return "heavy_rain"
    if alert_type == "weather":
        text = " ".join(
            [
                str(getattr(alert, "title", "") or ""),
                str(getattr(alert, "message", "") or ""),
            ]
        ).casefold()
        if any(token in text for token in ("rain", "flood", "बारिश", "बाढ़")):
            return "heavy_rain"
    return None


def _alert_signal(
    alert: Any,
    fallback_time: datetime,
) -> AutomatedRiskSignal | None:
    source_label = str(getattr(alert, "source_label", "") or "")
    if source_label not in {"ndma_sachet", "open_meteo_rainfall"}:
        return None
    if not bool(getattr(alert, "is_live", False)):
        return None
    kind = _alert_kind(alert)
    if kind is None:
        return None
    issued_at = _utc(getattr(alert, "issued_at", None)) or fallback_time
    expires_at = _utc(getattr(alert, "expires_at", None))
    description = " ".join(str(getattr(alert, "message", "") or "").split())
    if not description:
        description = "Automated flood/heavy-rain alert signal."
    return AutomatedRiskSignal(
        id=f"automated-{getattr(alert, 'ref', '')}",
        title=str(getattr(alert, "title", "") or "Automated flood/rain alert"),
        description=description,
        kind=kind,  # type: ignore[arg-type]
        severity=str(getattr(alert, "severity", "moderate") or "moderate"),  # type: ignore[arg-type]
        risk_level=None,
        area_name=str(getattr(alert, "area_name", "") or "") or None,
        lat=getattr(alert, "lat", None),
        lng=getattr(alert, "lng", None),
        source_label=source_label,  # type: ignore[arg-type]
        source_name=str(
            getattr(alert, "alert_source", None)
            or (
                "NDMA SACHET"
                if source_label == "ndma_sachet"
                else "Open-Meteo rainfall signal"
            )
        ),
        source_url=getattr(alert, "source_url", None),
        issued_at=issued_at,
        expires_at=expires_at,
    )


def build_automated_risk_signals(
    *,
    snapshot: dict[str, Any] | None,
    lat: float,
    lng: float,
    area_name: str | None = None,
) -> list[AutomatedRiskSignal]:
    """Return clearly labelled live risk signals relevant to this location.

    Returns an empty list when no live weather/alert source signals elevated
    risk. Fallback weather estimates never generate a signal.
    """
    signals: list[AutomatedRiskSignal] = []
    weather_signal = _weather_signal(
        snapshot or {}, lat=lat, lng=lng, area_name=area_name
    )
    if weather_signal is not None:
        signals.append(weather_signal)

    try:
        live = live_alerts_service.get_live_alerts(severity="all", limit=200)
    except Exception:  # defensive: alert feed failure must not break overview
        live = None

    if live is not None and getattr(live, "is_live", False):
        fallback_time = _utc(getattr(live, "fetched_at", None)) or datetime.now(
            timezone.utc
        )
        for alert in getattr(live, "alerts", []) or []:
            if str(getattr(alert, "alert_type", "")) not in _RELEVANT_ALERT_TYPES and str(
                getattr(alert, "alert_type", "")
            ) != "weather":
                continue
            text_match = text_areas_match(
                area_name,
                getattr(alert, "area_name", None),
                getattr(alert, "title", None),
            )
            coord_match = _within_radius(
                lat, lng, getattr(alert, "lat", None), getattr(alert, "lng", None)
            )
            if not (text_match or coord_match):
                continue
            # The direct live weather snapshot for these exact coordinates is
            # more precise than the fallback city-level rainfall signal.
            if (
                weather_signal is not None
                and str(getattr(alert, "source_label", "")) == "open_meteo_rainfall"
            ):
                continue
            signal = _alert_signal(alert, fallback_time)
            if signal is not None:
                signals.append(signal)

    deduped: dict[str, AutomatedRiskSignal] = {}
    for signal in signals:
        deduped.setdefault(signal.id, signal)
    ordered = sorted(
        deduped.values(),
        key=lambda item: (
            _SEVERITY_RANK.get(item.severity, 3),
            -(item.issued_at.timestamp() if item.issued_at else 0.0),
            item.id,
        ),
    )
    return ordered[:MAX_AUTOMATED_RISK_SIGNALS]
