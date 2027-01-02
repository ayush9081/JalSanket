"""Pydantic schemas for relief shelters."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, model_validator

ShelterDataLabel = Literal["sample_prototype", "verified_admin"]
ShelterStatus = Literal["operational", "full", "standby"]


def derive_shelter_status(
    *, is_operational: bool, available_spots: int | None
) -> ShelterStatus:
    """Map the stored operational flag + spaces to the three display statuses.

    * `standby` — the shelter is temporarily not operational (`is_operational=False`).
    * `full` — operational but no spaces are available (`available_spots == 0`).
    * `operational` — open with spaces, or open with unknown availability.
    """
    if not is_operational:
        return "standby"
    if available_spots == 0:
        return "full"
    return "operational"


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
    status: ShelterStatus
    data_label: ShelterDataLabel
    updated_at: datetime
    # Populated only when the request includes a reference point (lat & lng).
    distance_km: float | None = None

    @field_serializer("updated_at")
    def serialize_updated_at(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()


class ShelterUpdateRequest(BaseModel):
    """Admin update for a shelter's live status and capacity.

    Only the fields present in the JSON body are changed. `status="full"`
    always forces `available_spots=0`; `status="standby"` sets
    `is_operational=False`; `status="operational"` sets `is_operational=True`
    and requires a non-zero available count (or an unknown/null count).
    """

    status: ShelterStatus | None = None
    capacity: int | None = Field(default=None, ge=0, le=1_000_000)
    available_spots: int | None = Field(default=None, ge=0, le=1_000_000)

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "ShelterUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("Provide at least one of status, capacity or available_spots.")
        return self
