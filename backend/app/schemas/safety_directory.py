"""Pydantic schemas for the Feature 3 Bihar relief directory and helplines."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, field_serializer

ReliefCampKind = Literal["relief_camp", "safe_shelter"]
CapacityStatus = Literal["published", "not_published"]
CampOperationalStatus = Literal["reported_open", "reported_closed", "not_verified"]
HelplineCategory = Literal[
    "emergency",
    "police",
    "ambulance",
    "fire",
    "disaster",
    "state_control_room",
    "ndrf",
    "sdrf",
]


def _iso_utc(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


class ReliefCampResponse(BaseModel):
    id: str
    name: str
    district: str
    kind: ReliefCampKind
    address: str
    lat: float
    lng: float
    capacity: int | None = None
    capacity_status: CapacityStatus
    operational_status: CampOperationalStatus
    data_label: Literal["reference_directory"] = "reference_directory"
    distance_km: float | None = None


class DistrictSummary(BaseModel):
    name: str
    slug: str
    camp_count: int


class HelplineResponse(BaseModel):
    id: str
    category: HelplineCategory
    name: str
    number: str | None = None
    dial: str | None = None
    description: str
    source: str
    source_url: str
    verified_public_number: bool


class ReliefCampFilter(BaseModel):
    district: str | None = None
    lat: float | None = None
    lng: float | None = None


class ReliefCampsResponse(BaseModel):
    generated_at: datetime
    data_label: Literal["reference_directory"] = "reference_directory"
    is_official_list: bool = False
    count: int
    total_count: int
    districts: list[DistrictSummary]
    camps: list[ReliefCampResponse]
    filter: ReliefCampFilter | None = None
    directory_note: str
    helplines: list[HelplineResponse]
    helpline_note: str
    sdrf_note: str

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        return _iso_utc(value)


class HelplinesResponse(BaseModel):
    generated_at: datetime
    count: int
    callable_count: int
    helplines: list[HelplineResponse]
    helpline_note: str
    sdrf_note: str

    @field_serializer("generated_at")
    def serialize_generated_at(self, value: datetime) -> str:
        return _iso_utc(value)
