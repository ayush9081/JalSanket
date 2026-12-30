"""Chronological timeline events (alerts, rainfall, reports, risk changes, admin notes)."""

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

TIMELINE_EVENT_TYPES = (
    "alert",
    "rainfall",
    "report",
    "risk_change",
    "admin_update",
)
TIMELINE_SOURCE_LABELS = ("sample_prototype", "user_submitted", "system_generated")


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class TimelineEvent(Base):
    """One dated entry in the community flood timeline.

    ``source_label`` records where the entry came from:

    * ``sample_prototype`` — seeded illustrative content (never real alerts),
    * ``user_submitted`` — logged automatically when a citizen submits a report,
    * ``system_generated`` — reserved for future automated (non-official) entries.

    Nothing in this table is an official government warning.
    """

    __tablename__ = "timeline_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('alert', 'rainfall', 'report', 'risk_change', 'admin_update')",
            name="ck_timeline_events_event_type",
        ),
        CheckConstraint(
            "source_label IN ('sample_prototype', 'user_submitted', 'system_generated')",
            name="ck_timeline_events_source_label",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False)
    source_label: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="system_generated",
        server_default="system_generated",
    )
    area_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<TimelineEvent id={self.id} type={self.event_type!r} "
            f"source={self.source_label!r} timestamp={self.timestamp!r}>"
        )
