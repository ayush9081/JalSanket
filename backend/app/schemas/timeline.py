"""Pydantic schemas for timeline events."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_serializer

TimelineEventType = Literal["alert", "rainfall", "report", "risk_change", "admin_update"]
TimelineSourceLabel = Literal[
    "sample_prototype",
    "user_submitted",
    "system_generated",
    "ndma_sachet",
    "open_meteo_rainfall",
    "open_meteo_weather",
]


class TimelineEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: TimelineEventType
    title: str
    details: str
    source_label: TimelineSourceLabel
    area_name: str | None = None
    timestamp: datetime

    @field_serializer("timestamp")
    def serialize_timestamp(self, value: datetime) -> str:
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
