"""Community flood / waterlogging report model."""

from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

REPORT_CATEGORIES = (
    "waterlogging",
    "rising_water",
    "flooded_road",
    "blocked_route",
    "other",
)
REPORT_SEVERITIES = ("low", "moderate", "high")
REPORT_STATUSES = ("unverified", "verified", "rejected")
REPORT_DATA_LABELS = ("sample_prototype", "user_submitted")

# Hazard categories that the safe-route check treats as a possible road hazard.
ROUTE_HAZARD_CATEGORIES = ("waterlogging", "flooded_road", "blocked_route")


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class FloodReport(Base):
    """A citizen-style report of waterlogging or flooding at a location.

    Seeded rows use ``data_label="sample_prototype"`` and ``user_id=NULL`` so
    the frontend can clearly mark them as sample data. Citizen submissions
    (Phase 3) set ``user_id`` to the signed-in user, ``data_label="user_submitted"``
    and are always created with ``status="unverified"`` until an administrator
    reviews them. ``photo_url`` is an optional photo stored under ``/uploads``.
    """

    __tablename__ = "flood_reports"
    __table_args__ = (
        CheckConstraint(
            "category IN ('waterlogging', 'rising_water', 'flooded_road', "
            "'blocked_route', 'other')",
            name="ck_flood_reports_category",
        ),
        CheckConstraint(
            "severity IN ('low', 'moderate', 'high')",
            name="ck_flood_reports_severity",
        ),
        CheckConstraint(
            "status IN ('unverified', 'verified', 'rejected')",
            name="ck_flood_reports_status",
        ),
        CheckConstraint(
            "data_label IN ('sample_prototype', 'user_submitted')",
            name="ck_flood_reports_data_label",
        ),
        CheckConstraint(
            "lat >= -90 AND lat <= 90", name="ck_flood_reports_lat"
        ),
        CheckConstraint(
            "lng >= -180 AND lng <= 180", name="ck_flood_reports_lng"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    category: Mapped[str] = mapped_column(String(24), nullable=False)
    severity: Mapped[str] = mapped_column(String(12), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(
        String(12), nullable=False, default="unverified", server_default="unverified"
    )
    data_label: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="sample_prototype",
        server_default="sample_prototype",
    )
    photo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<FloodReport id={self.id} title={self.title!r} "
            f"status={self.status!r} severity={self.severity!r}>"
        )
