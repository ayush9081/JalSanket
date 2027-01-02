"""Single-use password-reset OTP tokens (stored as keyed HMAC-SHA256 hashes)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class PasswordResetToken(Base):
    """A one-time 6-digit password-reset code bound to a user account.

    Only a keyed hash of the code is stored (never the raw 6 digits), in a
    dedicated table so password-reset codes have their own resend cooldown and
    never interfere with an outstanding email-verification code. Issuing a new
    reset code replaces any earlier reset code for that user.
    """

    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(
        String(64), unique=True, index=True, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging helper
        return (
            f"<PasswordResetToken id={self.id} user_id={self.user_id} "
            f"used={self.used_at is not None}>"
        )
