"""Shared pytest fixtures.

Tests always run against an isolated temporary SQLite database, with email
delivery disabled by default and the in-process rate limiter reset between
tests. The real ``backend/jalsanket.db`` and ``backend/.env`` are never used
(environment variables take precedence over the ``.env`` file).
"""

from __future__ import annotations

import os
import re
import shutil
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

_TMP_ROOT = Path(tempfile.mkdtemp(prefix="jalsanket-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_TMP_ROOT / 'test.db').as_posix()}"
os.environ["EMAIL_PROVIDER"] = "none"
os.environ["RESEND_API_KEY"] = ""
os.environ["SMTP_HOST"] = ""
os.environ["AI_API_KEY"] = ""
os.environ["APP_ENV"] = "test"
os.environ["JWT_SECRET_KEY"] = "test-only-jwt-secret-not-for-production-0123456789"
os.environ["UPLOAD_DIR"] = str(_TMP_ROOT / "uploads")
os.environ["RATE_LIMIT_ENABLED"] = "true"
os.environ["ADMIN_PASSWORD"] = "Admin@12345"
os.environ["DEMO_USER_PASSWORD"] = "Demo@12345"

from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services.email import EmailContent, EmailDeliveryError, EmailSender  # noqa: E402
from app.services.email_verification import reset_otp_attempts  # noqa: E402
from app.services.password_reset import reset_password_reset_attempts  # noqa: E402
from app.services.rate_limit import reset_rate_limiter  # noqa: E402
from app.utils.security import create_access_token, hash_password  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _init_schema():
    from app.database import init_db

    init_db()
    yield
    shutil.rmtree(_TMP_ROOT, ignore_errors=True)


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def _reset_state():
    reset_rate_limiter()
    reset_otp_attempts()
    reset_password_reset_attempts()
    # Keep each test deterministic even if an earlier test changed a setting.
    settings.email_provider = "none"
    settings.resend_api_key = ""
    settings.smtp_host = ""
    settings.email_timeout_seconds = 8.0
    settings.email_connect_timeout_seconds = 4.0
    settings.email_verification_resend_cooldown_seconds = 60
    settings.email_verification_expire_minutes = 10
    settings.email_otp_max_attempts = 5
    settings.password_reset_expire_minutes = 10
    settings.password_reset_resend_cooldown_seconds = 60
    settings.password_reset_max_attempts = 5
    settings.ai_api_key = ""
    settings.rate_limit_enabled = True
    settings.rate_limit_window_seconds = 60
    settings.rate_limit_login_per_minute = 10
    settings.rate_limit_register_per_minute = 6
    settings.rate_limit_verify_email_per_minute = 20
    settings.rate_limit_verify_email_otp_per_minute = 20
    settings.rate_limit_resend_verification_per_minute = 6
    settings.rate_limit_forgot_password_per_minute = 5
    settings.rate_limit_reset_password_per_minute = 10
    settings.rate_limit_circle_verify_per_minute = 20
    settings.rate_limit_circle_send_per_minute = 8
    settings.rate_limit_write_per_minute = 60
    settings.rate_limit_sensitive_per_minute = 12
    settings.rate_limit_upload_per_minute = 8
    settings.rate_limit_default_per_minute = 300
    yield
    reset_rate_limiter()
    reset_otp_attempts()
    reset_password_reset_attempts()
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


class FakeEmailSender(EmailSender):
    """In-memory sender that records messages (optionally fails or sleeps)."""

    provider_name = "fake"

    def __init__(self, *, fail: Exception | None = None, delay: float = 0.0) -> None:
        self.sent: list[EmailContent] = []
        self.fail = fail
        self.delay = delay

    def send(self, content: EmailContent) -> None:
        if self.delay:
            import time

            time.sleep(self.delay)
        if self.fail is not None:
            raise self.fail
        self.sent.append(content)


TOKEN_RE = re.compile(r"[?&]token=([A-Za-z0-9_\-]+)")
OTP_RE = re.compile(r"(?<!\d)(\d{6})(?!\d)")


def extract_token(email: EmailContent, path_fragment: str = "/verify-email") -> str:
    assert path_fragment in email.text_body, "verification link missing from email"
    match = TOKEN_RE.search(email.text_body)
    assert match is not None, "no token found in verification email"
    return match.group(1)


def extract_otp(email: EmailContent) -> str:
    """Pull the 6-digit account verification code out of the plain-text email."""
    match = OTP_RE.search(email.text_body)
    assert match is not None, "no 6-digit OTP found in verification email"
    assert OTP_RE.search(email.html_body) is not None, "OTP missing from HTML email"
    return match.group(1)


@pytest.fixture()
def fake_sender():
    return FakeEmailSender()


@pytest.fixture()
def configured_email(monkeypatch, fake_sender):
    """Pretend Resend is configured and route all sends to ``fake_sender``."""
    settings.email_provider = "resend"
    settings.resend_api_key = "re_test_key_not_real"
    settings.email_from_email = "no-reply@jalsanket.test"

    def _get_sender(*_args, **_kwargs):
        return fake_sender

    monkeypatch.setattr("app.services.email_verification.get_email_sender", _get_sender)
    monkeypatch.setattr("app.services.password_reset.get_email_sender", _get_sender)
    monkeypatch.setattr("app.services.circle_email.get_email_sender", _get_sender)
    monkeypatch.setattr("app.services.alert_notifications.get_email_sender", _get_sender)
    monkeypatch.setattr("app.services.sos_notifications.get_email_sender", _get_sender)
    return fake_sender


def make_user(
    *,
    email: str,
    password: str = "Passw0rd!234",
    role: str = "user",
    verified: bool = True,
    name: str | None = None,
) -> tuple[int, str]:
    """Insert a user directly and return ``(id, bearer_token)``."""
    with SessionLocal() as db:
        user = User(
            name=name or email.split("@")[0].title(),
            email=email.lower(),
            phone=None,
            password_hash=hash_password(password),
            role=role,
            preferred_language="en",
            email_verified=verified,
            email_verified_at=None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id, create_access_token(user.id)


@pytest.fixture()
def user_token():
    _uid, token = make_user(email="alice@example.test", name="Alice")
    return token


@pytest.fixture()
def other_user_token():
    _uid, token = make_user(email="bob@example.test", name="Bob")
    return token


@pytest.fixture()
def admin_token():
    _uid, token = make_user(email="admin@example.test", name="Admin", role="admin")
    return token


__all__ = [
    "EmailDeliveryError",
    "FakeEmailSender",
    "extract_otp",
    "extract_token",
    "make_user",
]
