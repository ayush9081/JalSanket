"""Relief shelter model."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

SHELTER_DATA_LABELS = ("sample_prototype", "verified_admin")


class Shelter(Base):
    """A relief shelter shown in the locator and on the flood map.

    Honesty rule: seeded shelters carry ``data_label="sample_prototype"`` until
    an administrator verifies real shelter data (``verified_admin``).
    ``capacity``, ``available_spots`` and ``contact_phone`` are optional —
    when the data is not known they stay ``NULL`` instead of being invented.
    """

    __tablename__ = "shelters"
    __table_args__ = (
        CheckConstraint(
            "data_label IN ('sample_prototype', 'verified_admin')",
            name="ck_shelters_data_label",
        ),
        CheckConstraint(
            "lat >= -90 AND lat <= 90", name="ck_shelters_lat"
        ),
        CheckConstraint(
            "lng >= -180 AND lng <= 180", name="ck_shelters_lng"
        ),
        CheckConstraint(
            "capacity IS NULL OR capacity >= 0", name="ck_shelters_capacity"
        ),
        CheckConstraint(
            "available_spots IS NULL OR available_spots >= 0",
            name="ck_shelters_available_spots",
        ),
        CheckConstraint(
            "capacity IS NULL OR available_spots IS NULL "
            "OR available_spots <= capacity",
            name="ck_shelters_availability_within_capacity",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    contact_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    capacity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    available_spots: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_operational: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="1"
    )
    data_label: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="sample_prototype",
        server_default="sample_prototype",
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    @property
    def status(self) -> str:
        """Derived status kept in sync with the stored flag and spaces."""
        if not self.is_operational:
            return "standby"
        if self.available_spots == 0:
            return "full"
        return "operational"

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<Shelter id={self.id} name={self.name!r} "
            f"label={self.data_label!r} status={self.status!r}>"
        )
