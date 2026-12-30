"""Structured help requests stored for the requester's own tracking (Phase 4).

A help request is never dispatched to rescue teams or emergency services in
this prototype; it is a private record the signed-in user can track and update.
"""

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

HELP_NEED_TYPES = ("rescue", "evacuation", "medical", "food", "water", "other")
HELP_SEVERITIES = ("low", "moderate", "high")
HELP_STATUSES = ("open", "resolved", "cancelled")


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class HelpRequest(Base):
    """A structured request for help (rescue, medical, food, water, ...)."""

    __tablename__ = "help_requests"
    __table_args__ = (
        CheckConstraint(
            "need_type IN ('rescue', 'evacuation', 'medical', 'food', 'water', 'other')",
            name="ck_help_requests_need_type",
        ),
        CheckConstraint(
            "severity IN ('low', 'moderate', 'high')",
            name="ck_help_requests_severity",
        ),
        CheckConstraint(
            "status IN ('open', 'resolved', 'cancelled')",
            name="ck_help_requests_status",
        ),
        CheckConstraint(
            "people_count >= 1 AND people_count <= 500",
            name="ck_help_requests_people_count",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    need_type: Mapped[str] = mapped_column(String(20), nullable=False)
    severity: Mapped[str] = mapped_column(String(12), nullable=False)
    people_count: Mapped[int] = mapped_column(Integer, nullable=False)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    location_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(12), nullable=False, default="open", server_default="open"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<HelpRequest id={self.id} need={self.need_type!r} "
            f"status={self.status!r} severity={self.severity!r}>"
        )
