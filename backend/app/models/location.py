"""User-managed saved locations (home, workplace, family homes, ...)."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class SavedLocation(Base):
    """A place a user pins for quick hyperlocal weather checks.

    Exactly zero or one location per user is marked ``is_primary``; the API
    enforces that rule whenever a location is created, updated or deleted.
    """

    __tablename__ = "saved_locations"
    __table_args__ = (
        CheckConstraint(
            "lat >= -90 AND lat <= 90", name="ck_saved_locations_lat"
        ),
        CheckConstraint(
            "lng >= -180 AND lng <= 180", name="ck_saved_locations_lng"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    area_name: Mapped[str] = mapped_column(String(120), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    is_primary: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<SavedLocation id={self.id} user_id={self.user_id} "
            f"label={self.label!r} primary={self.is_primary}>"
        )
