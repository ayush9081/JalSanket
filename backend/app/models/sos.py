"""Feature 3 Emergency SOS and "I'm Safe" check-in event log.

Each row is one user-triggered check-in. The same row also stores the honest
email-delivery outcome so the app can show what was actually sent and enforce
a short per-kind cooldown against accidental duplicate taps. Nothing here
dispatches police, NDRF, ambulance or any other emergency responder.
"""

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

SOS_EVENT_TYPES = ("sos", "safe")
SOS_LOCATION_STATUSES = ("captured", "unavailable")
SOS_EMAIL_STATUSES = ("sent", "partial", "failed", "unconfigured")


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class SosEvent(Base):
    """One Emergency SOS or "I'm Safe" check-in for a user."""

    __tablename__ = "sos_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('sos', 'safe')",
            name="ck_sos_events_event_type",
        ),
        CheckConstraint(
            "location_status IN ('captured', 'unavailable')",
            name="ck_sos_events_location_status",
        ),
        CheckConstraint(
            "email_status IN ('sent', 'partial', 'failed', 'unconfigured')",
            name="ck_sos_events_email_status",
        ),
        CheckConstraint(
            "(lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL)",
            name="ck_sos_events_coordinates_pair",
        ),
        CheckConstraint(
            "lat IS NULL OR (lat >= -90 AND lat <= 90)",
            name="ck_sos_events_lat",
        ),
        CheckConstraint(
            "lng IS NULL OR (lng >= -180 AND lng <= 180)",
            name="ck_sos_events_lng",
        ),
        CheckConstraint(
            "recipients_total >= 0 AND recipients_sent >= 0 AND recipients_failed >= 0",
            name="ck_sos_events_recipient_counts",
        ),
        CheckConstraint(
            "recipients_sent + recipients_failed <= recipients_total",
            name="ck_sos_events_recipient_total",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(String(8), nullable=False, index=True)
    message: Mapped[str | None] = mapped_column(String(300), nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    location_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="unavailable"
    )
    email_status: Mapped[str] = mapped_column(String(16), nullable=False)
    email_provider: Mapped[str | None] = mapped_column(String(16), nullable=True)
    recipients_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    recipients_sent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    recipients_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    recipients_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    email_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, index=True
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<SosEvent id={self.id} user_id={self.user_id} "
            f"type={self.event_type!r} email_status={self.email_status!r}>"
        )
