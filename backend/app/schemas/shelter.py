"""Pydantic schemas for relief shelters."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_serializer

ShelterDataLabel = Literal["sample_prototype", "verified_admin"]


class ShelterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    address: str
    lat: float
    lng: float
    contact_phone: str | None = None
    capacity: int | None = None
    available_spots: int | None = None
    is_operational: bool
    data_label: ShelterDataLabel
    updated_at: datetime
    # Populated only when the request includes a reference point (lat & lng).
    distance_km: float | None = None

    @field_serializer("updated_at")
    def serialize_updated_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
