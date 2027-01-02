"""Email transport safety: hard deadlines, strict timeouts, safe errors."""

from __future__ import annotations

import io
import time
import urllib.error

import pytest

from app.config import settings
from app.services import email as email_module
from app.services.email import (
    EmailContent,
    EmailDeliveryError,
    EmailNotConfiguredError,
    ResendEmailSender,
    SmtpEmailSender,
    deliver_email,
    get_email_sender,
)
from tests.conftest import FakeEmailSender

CONTENT = EmailContent(
    to="person@example.com",
    subject="Hello",
    text_body="Plain text",
    html_body="<p>Plain text</p>",
)


def test_unconfigured_sender_raises_clean_error():
    settings.email_provider = "none"
    assert get_email_sender() is None
    with pytest.raises(EmailNotConfiguredError) as excinfo:
        deliver_email(None, CONTENT)
    assert isinstance(excinfo.value, EmailDeliveryError)
    assert excinfo.value.kind == "not_configured"


def test_deliver_email_hard_deadline_abandons_slow_provider():
    slow = FakeEmailSender(delay=1.2)
    started = time.monotonic()
    with pytest.raises(EmailDeliveryError) as excinfo:
        deliver_email(slow, CONTENT, timeout=0.5)
    elapsed = time.monotonic() - started
    assert excinfo.value.kind == "timeout"
    assert elapsed < 1.0


def test_deliver_email_wraps_unexpected_exceptions():
    class Broken(FakeEmailSender):
        def send(self, content):
            raise RuntimeError("boom with secret detail")

    with pytest.raises(EmailDeliveryError) as excinfo:
        deliver_email(Broken(), CONTENT, timeout=2)
    assert excinfo.value.kind == "delivery"
    assert "secret detail" not in str(excinfo.value)


def test_deliver_email_success_and_no_raw_token_logging(caplog):
    sender = FakeEmailSender()
    with caplog.at_level("INFO"):
        deliver_email(sender, CONTENT, timeout=2)
    assert len(sender.sent) == 1
    # Delivery confirmation names only provider + recipient, never the body.
    assert "Email delivered via fake to person@example.com." in caplog.text
    assert "Plain text" not in caplog.text
    assert "HTML" not in caplog.text


def test_resend_sender_maps_timeouts_and_network_errors(monkeypatch):
    sender = ResendEmailSender(
        api_key="re_test_not_real",
        api_url="https://api.example.invalid/emails",
        from_name="JalSanket",
        from_email="no-reply@example.com",
        timeout=8.0,
        connect_timeout=4.0,
    )

    captured = {}

    def _fake_urlopen(request, timeout=None):
        captured["timeout"] = timeout
        raise TimeoutError("timed out")

    monkeypatch.setattr(email_module.urllib.request, "urlopen", _fake_urlopen)
    with pytest.raises(EmailDeliveryError) as excinfo:
        sender.send(CONTENT)
    assert excinfo.value.kind == "timeout"
    assert captured["timeout"] == 4.0

    def _fake_urlopen_unreachable(request, timeout=None):
        raise urllib.error.URLError("name resolution failed")

    monkeypatch.setattr(email_module.urllib.request, "urlopen", _fake_urlopen_unreachable)
    with pytest.raises(EmailDeliveryError) as excinfo:
        sender.send(CONTENT)
    assert excinfo.value.kind == "unreachable"

    def _fake_urlopen_http(request, timeout=None):
        raise urllib.error.HTTPError(
            "https://api.example.invalid/emails",
            422,
            "Unprocessable",
            {},
            io.BytesIO(b'{"message":"invalid from"}'),
        )

    monkeypatch.setattr(email_module.urllib.request, "urlopen", _fake_urlopen_http)
    with pytest.raises(EmailDeliveryError) as excinfo:
        sender.send(CONTENT)
    assert excinfo.value.kind == "rejected"
    # The API key must never appear in error messages.
    assert "re_test_not_real" not in str(excinfo.value)


class _FakeSocket:
    def __init__(self) -> None:
        self.timeouts: list[float] = []

    def settimeout(self, value: float) -> None:
        self.timeouts.append(value)


class _FakeSMTP:
    instances: list["_FakeSMTP"] = []

    def __init__(self, host, port, timeout=None, **kwargs):
        self.host = host
        self.port = port
        self.connect_timeout = timeout
        self.kwargs = kwargs
        self.sock = _FakeSocket()
        self.calls: list[str] = []
        _FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False

    def ehlo(self):
        self.calls.append("ehlo")

    def starttls(self, context=None):
        self.calls.append("starttls")

    def login(self, username, password):
        self.calls.append("login")

    def send_message(self, message):
        self.calls.append("send_message")
        self.message = message


def test_smtp_sender_uses_connect_and_send_timeouts(monkeypatch):
    _FakeSMTP.instances.clear()
    monkeypatch.setattr(email_module.smtplib, "SMTP", _FakeSMTP)

    sender = SmtpEmailSender(
        host="smtp.example.invalid",
        port=587,
        username="user",
        password="app-password",
        use_tls=True,
        use_ssl=False,
        timeout=8.0,
        connect_timeout=4.0,
        from_name="JalSanket",
        from_email="no-reply@example.com",
    )
    sender.send(CONTENT)

    instance = _FakeSMTP.instances[-1]
    assert instance.connect_timeout == 4.0
    assert instance.calls[:3] == ["ehlo", "starttls", "ehlo"]
    assert instance.sock.timeouts[-1] == 8.0
    assert "login" in instance.calls and "send_message" in instance.calls

    # RFC 5322 / deliverability headers are present on the actual message.
    message = instance.message
    assert message["From"] == "JalSanket <no-reply@example.com>"
    assert message["To"] == "person@example.com"
    assert message["Date"]
    assert message["Message-ID"].endswith("@example.com>")
    assert message["Auto-Submitted"] == "auto-generated"
    assert message.get_content_type() == "multipart/alternative"
    assert [p.get_content_type() for p in message.walk()] == [
        "multipart/alternative",
        "text/plain",
        "text/html",
    ]


def test_smtp_message_ids_are_unique_per_send(monkeypatch):
    _FakeSMTP.instances.clear()
    monkeypatch.setattr(email_module.smtplib, "SMTP", _FakeSMTP)
    sender = SmtpEmailSender(
        host="smtp.example.invalid",
        port=587,
        username="user",
        password="app-password",
        use_tls=True,
        use_ssl=False,
        timeout=8.0,
        connect_timeout=4.0,
        from_name="JalSanket",
        from_email="no-reply@example.com",
    )
    sender.send(CONTENT)
    first = _FakeSMTP.instances[-1].message["Message-ID"]
    sender.send(CONTENT)
    second = _FakeSMTP.instances[-1].message["Message-ID"]
    assert first != second


def test_smtp_ssl_sender_uses_connect_timeout_and_maps_errors(monkeypatch):
    class FailingSSL(_FakeSMTP):
        def __init__(self, host, port, timeout=None, **kwargs):
            super().__init__(host, port, timeout=timeout, **kwargs)
            raise OSError("connection refused")

    monkeypatch.setattr(email_module.smtplib, "SMTP_SSL", FailingSSL)
    sender = SmtpEmailSender(
        host="smtp.example.invalid",
        port=465,
        username="",
        password="",
        use_tls=False,
        use_ssl=True,
        timeout=8.0,
        connect_timeout=4.0,
        from_name="JalSanket",
        from_email="no-reply@example.com",
    )
    with pytest.raises(EmailDeliveryError) as excinfo:
        sender.send(CONTENT)
    assert excinfo.value.kind == "unreachable"
    assert "app-password" not in str(excinfo.value)


def test_get_email_sender_passes_timeouts_for_resend_and_smtp():
    settings.email_provider = "resend"
    settings.resend_api_key = "re_test_not_real"
    settings.email_from_email = "no-reply@example.com"
    settings.email_timeout_seconds = 6.0
    settings.email_connect_timeout_seconds = 3.0
    resend = get_email_sender()
    assert isinstance(resend, ResendEmailSender)
    assert resend._timeout == 6.0 and resend._connect_timeout == 3.0

    settings.email_provider = "smtp"
    settings.smtp_host = "smtp.example.invalid"
    smtp = get_email_sender()
    assert isinstance(smtp, SmtpEmailSender)
    assert smtp._timeout == 6.0 and smtp._connect_timeout == 3.0
