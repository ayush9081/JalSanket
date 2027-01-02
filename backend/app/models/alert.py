"""Alerts, saved simulated dispatch previews and live-alert preview records.

Nothing in this module represents a real emergency broadcast: seeded demo rows
are ``sample_prototype``, user-triggered demo rows are ``simulated_demo``, and
every dispatch record (for either a sample or a live alert) is a saved preview
only — no SMS is sent and no phone call is placed.

Live All-India alerts themselves come from the NDMA SACHET public feed (or the
labelled Open-Meteo rainfall fallback) and are cached in-process rather than
stored in the database; only a user's saved dispatch preview of a live alert
is recorded in ``live_alert_dispatches``.
"""

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

ALERT_SEVERITIES = ("low", "moderate", "high")
ALERT_TYPES = ("flood", "rainfall", "waterlogging", "road_blockage", "advisory")
ALERT_SOURCE_LABELS = ("sample_prototype", "simulated_demo")
DISPATCH_CHANNELS = ("sms", "voice_call")
DISPATCH_STATUSES = ("simulated",)


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class Alert(Base):
    """A demo flood alert shown on the Alerts page.

    ``source_label`` records where it came from:

    * ``sample_prototype`` — seeded illustrative alert (title starts with "Sample"),
    * ``simulated_demo`` — created by a signed-in user as a simulated demo alert.

    Every row is simulated prototype content and is never an official warning.
    """

    __tablename__ = "alerts"
    __table_args__ = (
        CheckConstraint(
            "severity IN ('low', 'moderate', 'high')",
            name="ck_alerts_severity",
        ),
        CheckConstraint(
            "alert_type IN ('flood', 'rainfall', 'waterlogging', 'road_blockage', 'advisory')",
            name="ck_alerts_alert_type",
        ),
        CheckConstraint(
            "source_label IN ('sample_prototype', 'simulated_demo')",
            name="ck_alerts_source_label",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(12), nullable=False)
    alert_type: Mapped[str] = mapped_column(String(20), nullable=False)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_label: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="simulated_demo",
        server_default="simulated_demo",
    )
    created_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    @property
    def is_simulated(self) -> bool:
        """All alerts in the prototype are simulated demo content."""
        return True

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<Alert id={self.id} severity={self.severity!r} "
            f"source={self.source_label!r} title={self.title!r}>"
        )


class AlertDispatch(Base):
    """A saved preview of a simulated SMS or voice call dispatch.

    ``recipients_json`` holds a JSON list of ``{name, masked_phone, is_self}``
    objects so full phone numbers are never stored on the dispatch record.
    ``status`` is always ``simulated`` — nothing was delivered.
    """

    __tablename__ = "alert_dispatches"
    __table_args__ = (
        CheckConstraint(
            "channel IN ('sms', 'voice_call')",
            name="ck_alert_dispatches_channel",
        ),
        CheckConstraint(
            "status IN ('simulated')",
            name="ck_alert_dispatches_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    alert_id: Mapped[int] = mapped_column(
        ForeignKey("alerts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    recipients_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    recipient_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    preview_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="simulated", server_default="simulated"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<AlertDispatch id={self.id} alert_id={self.alert_id} "
            f"channel={self.channel!r} status={self.status!r}>"
        )


class LiveAlertDispatch(Base):
    """A saved preview of a simulated dispatch for a live All-India alert.

    Live alerts are fetched and cached in process rather than stored in the
    database, so the preview keeps its own snapshot of the alert reference,
    title and source. ``status`` is always ``simulated`` — nothing was sent,
    and only masked phone numbers are stored in ``recipients_json``.
    """

    __tablename__ = "live_alert_dispatches"
    __table_args__ = (
        CheckConstraint(
            "channel IN ('sms', 'voice_call')",
            name="ck_live_alert_dispatches_channel",
        ),
        CheckConstraint(
            "status IN ('simulated')",
            name="ck_live_alert_dispatches_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    alert_ref: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    alert_title: Mapped[str] = mapped_column(String(180), nullable=False)
    alert_source: Mapped[str | None] = mapped_column(String(120), nullable=True)
    channel: Mapped[str] = mapped_column(String(16), nullable=False)
    recipients_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    recipient_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    preview_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="simulated", server_default="simulated"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        index=True,
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<LiveAlertDispatch id={self.id} alert_ref={self.alert_ref!r} "
            f"channel={self.channel!r} status={self.status!r}>"
        )
