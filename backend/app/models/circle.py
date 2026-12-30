"""Family safety circle members and per-user safety check-in status (Phase 4)."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.utils.contact import mask_email
from app.utils.phone import mask_phone

CIRCLE_STATUSES = ("safe", "need_help", "evacuating", "unknown")
MAX_CIRCLE_MEMBERS = 30


def _utc_now() -> datetime:
    """Timezone-aware UTC default (stored as UTC by SQLite/PostgreSQL)."""
    return datetime.now(timezone.utc)


class CircleMember(Base):
    """A trusted person in a user's private safety circle.

    Members do not have their own accounts: the circle owner records each
    person's details and manually updates their safety status. Only the owner
    (``owner_user_id``) can read or change a row.
    """

    __tablename__ = "circle_members"
    __table_args__ = (
        CheckConstraint(
            "status IN ('safe', 'need_help', 'evacuating', 'unknown')",
            name="ck_circle_members_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    relation: Mapped[str] = mapped_column(String(40), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    contact_note: Mapped[str | None] = mapped_column(String(120), nullable=True)
    area_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="unknown", server_default="unknown"
    )
    status_note: Mapped[str | None] = mapped_column(String(240), nullable=True)
    status_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Feature 2: optional email alerts for this contact. Only addresses that
    # the owner has verified via the emailed one-time link receive alert email.
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    email_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    email_verification_token_hash: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    email_verification_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    email_verification_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    @property
    def phone_masked(self) -> str | None:
        """Masked phone number (last four digits) for display in dispatch previews."""
        if not self.phone:
            return None
        return mask_phone(self.phone)

    @property
    def email_masked(self) -> str | None:
        """Masked email address for compact display."""
        if not self.email:
            return None
        return mask_email(self.email)

    @property
    def email_verification_pending(self) -> bool:
        """True when an unverified email has an unexpired verification link."""
        if not self.email or self.email_verified:
            return False
        if not (self.email_verification_token_hash and self.email_verification_expires_at):
            return False
        expires = self.email_verification_expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        return expires > datetime.now(timezone.utc)

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<CircleMember id={self.id} owner={self.owner_user_id} "
            f"name={self.name!r} status={self.status!r}>"
        )


class UserSafetyStatus(Base):
    """A user's own latest safety check-in (one row per user)."""

    __tablename__ = "user_safety_status"
    __table_args__ = (
        CheckConstraint(
            "status IN ('safe', 'need_help', 'evacuating', 'unknown')",
            name="ck_user_safety_status_status",
        ),
    )

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="unknown", server_default="unknown"
    )
    note: Mapped[str | None] = mapped_column(String(240), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<UserSafetyStatus user_id={self.user_id} status={self.status!r}>"
        )
