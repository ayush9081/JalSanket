"""Bihar district flood-risk map layer derived from live Open-Meteo data."""

from fastapi import APIRouter

from app.schemas.weather import FloodRiskResponse, WeatherAttribution
from app.services.flood_risk_service import fetch_bihar_flood_risk

router = APIRouter(tags=["Flood risk map"])


@router.get(
    "/flood-risk/districts",
    response_model=FloodRiskResponse,
    summary="Four-level flood risk for major Bihar districts (Open-Meteo)",
    description=(
        "Returns a colour-coded flood risk level (low / moderate / high / "
        "critical) for 16 major Bihar districts, derived from live Open-Meteo "
        "rainfall and weather data. Each district carries its own data_source "
        "and is_live flag; if Open-Meteo is unreachable, a clearly labelled "
        "fallback estimate is returned for that district and the response "
        "data_source becomes 'mixed' or 'fallback_estimate'. Results reuse the "
        "10-minute in-process weather cache. Public and free of API keys. This "
        "is a transparent rainfall-threshold prototype, not an official flood "
        "warning."
    ),
)
def flood_risk_districts() -> FloodRiskResponse:
    payload = fetch_bihar_flood_risk()
    return FloodRiskResponse(
        **payload,
        attribution=WeatherAttribution(),
    )
