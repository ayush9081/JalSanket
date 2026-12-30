"""Feature 2 live rainfall alerts and their email delivery log.

These tables are deliberately separate from the Phase 4 simulated ``alerts``
table. A ``RainfallAlert`` is generated from a live Open-Meteo evaluation when
rainfall crosses the High (35 mm) or Critical (60 mm) threshold for a user's
selected area. Nothing here is an official government warning.
"""

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

ALERT_ENGINE_LEVELS = ("low", "moderate", "high", "critical")
ALERT_ENGINE_STATUSES = ("active", "resolved", "expired")
RAINFALL_BASES = ("last_24h", "next_24h")
NOTIFICATION_KINDS = ("automatic", "test")
NOTIFICATION_STATUSES = ("sent", "partial", "failed", "unconfigured")


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class RainfallAlert(Base):
    """An automatic rainfall alert for one user + selected area.

    Rows are created/refreshed only from live Open-Meteo snapshots when the
    evaluated 24-hour rainfall reaches High (35 mm) or Critical (60 mm). One
    active row is kept per user + coordinate key; stale rows are marked
    ``resolved`` when rainfall drops below High or ``expired`` after the
    configured active window.
    """

    __tablename__ = "rainfall_alerts"
    __table_args__ = (
        CheckConstraint(
            "level IN ('low', 'moderate', 'high', 'critical')",
            name="ck_rainfall_alerts_level",
        ),
        CheckConstraint(
            "status IN ('active', 'resolved', 'expired')",
            name="ck_rainfall_alerts_status",
        ),
        CheckConstraint(
            "rainfall_basis IN ('last_24h', 'next_24h')",
            name="ck_rainfall_alerts_basis",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    area_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    level: Mapped[str] = mapped_column(String(12), nullable=False)
    rainfall_mm: Mapped[float] = mapped_column(Float, nullable=False)
    observed_24h_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    forecast_24h_mm: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    rainfall_basis: Mapped[str] = mapped_column(
        String(12), nullable=False, default="last_24h"
    )
    data_source: Mapped[str] = mapped_column(
        String(24), nullable=False, default="live_open_meteo"
    )
    is_live: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    status: Mapped[str] = mapped_column(
        String(12), nullable=False, default="active", server_default="active"
    )
    last_email_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    last_notified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    triggered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<RainfallAlert id={self.id} user_id={self.user_id} "
            f"level={self.level!r} status={self.status!r}>"
        )


class AlertNotification(Base):
    """Delivery / cooldown record for automatic and manual test alert emails.

    Only masked recipient addresses are stored in ``recipients_json``; the
    record exists to prevent duplicate spam (cooldown) and to show honest
    delivery status back to the owner.
    """

    __tablename__ = "alert_notifications"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('automatic', 'test')",
            name="ck_alert_notifications_kind",
        ),
        CheckConstraint(
            "status IN ('sent', 'partial', 'failed', 'unconfigured')",
            name="ck_alert_notifications_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    alert_id: Mapped[int | None] = mapped_column(
        ForeignKey("rainfall_alerts.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    area_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    level: Mapped[str] = mapped_column(String(12), nullable=False)
    language: Mapped[str] = mapped_column(String(5), nullable=False, default="en")
    recipients_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    recipients_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    status: Mapped[str] = mapped_column(String(16), nullable=False)
    provider: Mapped[str | None] = mapped_column(String(16), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now, index=True
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<AlertNotification id={self.id} user_id={self.user_id} "
            f"kind={self.kind!r} status={self.status!r}>"
        )
