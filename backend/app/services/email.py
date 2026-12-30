"""Transactional email delivery.

JalSanket talks to email providers through a tiny transport interface so the
rest of the backend never depends on one vendor and never needs an extra SDK:

* ``ResendEmailSender`` — Resend HTTPS API (https://resend.com), stdlib only.
* ``SmtpEmailSender``   — any standard SMTP server, stdlib ``smtplib`` only.

When no provider is configured :func:`get_email_sender` returns ``None``.
Callers must treat that as "no email was sent": nothing is faked, and a
verification token is never returned in an API response.
"""

from __future__ import annotations

import json
import logging
import smtplib
import ssl
import urllib.error
import urllib.request
from abc import ABC, abstractmethod
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr

from app.config import Settings, settings

logger = logging.getLogger("jalsanket.email")


class EmailDeliveryError(RuntimeError):
    """Raised when a configured provider fails to accept an email."""


@dataclass(frozen=True)
class EmailContent:
    """One rendered transactional email (plain-text + HTML alternatives)."""

    to: str
    subject: str
    text_body: str
    html_body: str


class EmailSender(ABC):
    """Minimal transport interface implemented by every email provider."""

    provider_name: str = "base"

    @abstractmethod
    def send(self, content: EmailContent) -> None:
        """Deliver one message or raise :class:`EmailDeliveryError`."""


class ResendEmailSender(EmailSender):
    """Send email through the Resend HTTPS API using the standard library."""

    provider_name = "resend"

    def __init__(
        self,
        *,
        api_key: str,
        api_url: str,
        from_name: str,
        from_email: str,
        timeout: float,
    ) -> None:
        self._api_key = api_key
        self._api_url = api_url
        self._from = formataddr((from_name, from_email)) if from_name else from_email
        self._timeout = timeout

    def send(self, content: EmailContent) -> None:
        payload = {
            "from": self._from,
            "to": [content.to],
            "subject": content.subject,
            "text": content.text_body,
            "html": content.html_body,
        }
        request = urllib.request.Request(
            self._api_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "JalSanket/0.4",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self._timeout) as response:
                if not 200 <= response.status < 300:
                    raise EmailDeliveryError(
                        f"Resend returned HTTP {response.status}."
                    )
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8", "replace")[:300]
            except Exception:  # pragma: no cover - defensive only
                detail = ""
            logger.error("Resend rejected an email (HTTP %s): %s", exc.code, detail)
            raise EmailDeliveryError(f"Resend returned HTTP {exc.code}.") from exc
        except urllib.error.URLError as exc:
            logger.error("Could not reach the Resend API: %s", exc.reason)
            raise EmailDeliveryError("Could not reach the Resend API.") from exc
        except TimeoutError as exc:
            logger.error("The Resend API request timed out.")
            raise EmailDeliveryError("The Resend API request timed out.") from exc
        except OSError as exc:
            logger.error("The Resend API request failed: %s", exc)
            raise EmailDeliveryError("The Resend API request failed.") from exc


class SmtpEmailSender(EmailSender):
    """Send email through any standard SMTP server (STARTTLS or implicit SSL)."""

    provider_name = "smtp"

    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str,
        password: str,
        use_tls: bool,
        use_ssl: bool,
        timeout: float,
        from_name: str,
        from_email: str,
    ) -> None:
        self._host = host
        self._port = port
        self._username = username
        self._password = password
        self._use_tls = use_tls
        self._use_ssl = use_ssl
        self._timeout = timeout
        self._from = formataddr((from_name, from_email)) if from_name else from_email

    def send(self, content: EmailContent) -> None:
        message = EmailMessage()
        message["From"] = self._from
        message["To"] = content.to
        message["Subject"] = content.subject
        message.set_content(content.text_body)
        message.add_alternative(content.html_body, subtype="html")

        try:
            if self._use_ssl:
                with smtplib.SMTP_SSL(
                    self._host,
                    self._port,
                    timeout=self._timeout,
                    context=ssl.create_default_context(),
                ) as server:
                    self._deliver(server, message)
            else:
                with smtplib.SMTP(
                    self._host, self._port, timeout=self._timeout
                ) as server:
                    if self._use_tls:
                        server.ehlo()
                        server.starttls(context=ssl.create_default_context())
                        server.ehlo()
                    self._deliver(server, message)
        except (smtplib.SMTPException, OSError) as exc:
            logger.error(
                "SMTP delivery through %s failed: %s: %s",
                self._host,
                type(exc).__name__,
                exc,
            )
            raise EmailDeliveryError(
                "The SMTP server could not deliver the email."
            ) from exc

    def _deliver(self, server: smtplib.SMTP, message: EmailMessage) -> None:
        if self._username:
            server.login(self._username, self._password)
        server.send_message(message)


def get_email_sender(app_settings: Settings | None = None) -> EmailSender | None:
    """Build the configured sender, or return ``None`` when email is disabled."""
    active = app_settings or settings
    provider = active.active_email_provider
    if provider == "resend":
        return ResendEmailSender(
            api_key=active.resend_api_key.strip(),
            api_url=active.resend_api_url.strip() or "https://api.resend.com/emails",
            from_name=active.email_from_name.strip(),
            from_email=active.email_from_email.strip(),
            timeout=active.email_timeout_seconds,
        )
    if provider == "smtp":
        return SmtpEmailSender(
            host=active.smtp_host.strip(),
            port=active.smtp_port,
            username=active.smtp_username.strip(),
            password=active.smtp_password,
            use_tls=active.smtp_use_tls,
            use_ssl=active.smtp_use_ssl,
            timeout=active.email_timeout_seconds,
            from_name=active.email_from_name.strip(),
            from_email=active.email_from_email.strip(),
        )
    return None
