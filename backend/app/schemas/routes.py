"""Pydantic schemas for the safe-route awareness endpoint."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_serializer, field_validator, model_validator

RouteDataSource = Literal["osrm_live", "fallback_estimate"]
HazardCategory = Literal["waterlogging", "flooded_road", "blocked_route"]


class RoutePoint(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    label: str | None = Field(default=None, max_length=120)

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(value.split())[:120]
        return cleaned or None


class RouteFindRequest(BaseModel):
    start: RoutePoint
    destination: RoutePoint

    @model_validator(mode="after")
    def points_must_differ(self) -> "RouteFindRequest":
        distance_m = (
            abs(self.start.lat - self.destination.lat) * 111_320
        ) ** 2 + (
            abs(self.start.lng - self.destination.lng)
            * 111_320
            * max(0.0, 1 - abs(self.start.lat) / 90)
        ) ** 2
        if distance_m < 100:  # roughly 10 m: treat as the same point
            raise ValueError("Start and destination must be different places.")
        return self


class RouteCoordinate(BaseModel):
    lat: float
    lng: float


class RouteHazard(BaseModel):
    id: int
    title: str
    category: HazardCategory
    severity: Literal["low", "moderate", "high"]
    status: Literal["unverified", "verified"]
    data_label: Literal["sample_prototype", "user_submitted"]
    area_name: str
    lat: float
    lng: float
    distance_m: int
    distance_km: float


class RouteAlternative(BaseModel):
    index: int
    distance_km: float
    duration_minutes: float
    geometry: list[RouteCoordinate]
    passes_near_hazard: bool
    hazards: list[RouteHazard]


class RouteFindResponse(BaseModel):
    start: RoutePoint
    destination: RoutePoint
    data_source: RouteDataSource
    fallback_reason: str | None = None
    disclaimer: str
    hazard_radius_m: int
    hazards_considered: int
    alternatives: list[RouteAlternative]
    recommended_index: int | None = None
    generated_at: datetime

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()


class RoutePlace(BaseModel):
    """One India place suggestion for the route planner (OSM / Open-Meteo)."""

    place_id: str
    name: str
    label: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    region: str | None = None
    state: str | None = None
    district: str | None = None
    block: str | None = None
    country: str | None = None
    country_code: str | None = None
    postcode: str | None = None
    category: str | None = None
    type: str | None = None
    source: Literal["openstreetmap", "open_meteo"] | None = None


class RouteGeocodeResponse(BaseModel):
    query: str
    results: list[RoutePlace]
