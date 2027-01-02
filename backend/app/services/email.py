"""Transactional email delivery.

JalSanket talks to email providers through a tiny transport interface so the
rest of the backend never depends on one vendor and never needs an extra SDK:

* ``ResendEmailSender`` — Resend HTTPS API (https://resend.com), stdlib only.
* ``SmtpEmailSender``   — any standard SMTP server, stdlib ``smtplib`` only.

Every send goes through :func:`deliver_email`, which enforces a hard upper
bound on the whole attempt (connect + auth + upload + response) so a slow or
unreachable provider can never stall a request indefinitely.

When no provider is configured :func:`get_email_sender` returns ``None``.
Callers must treat that as "no email was sent": nothing is faked, and a
verification token is never returned in an API response or written to logs.
"""

from __future__ import annotations

import json
import logging
import smtplib
import ssl
import threading
import urllib.error
import urllib.request
from abc import ABC, abstractmethod
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

from app.config import Settings, settings

logger = logging.getLogger("jalsanket.email")


class EmailDeliveryError(RuntimeError):
    """Raised when a configured provider fails to accept an email."""

    def __init__(self, message: str, *, kind: str = "delivery") -> None:
        super().__init__(message)
        self.kind = kind


class EmailNotConfiguredError(EmailDeliveryError):
    """Raised when no email transport is configured on this server."""

    def __init__(self, message: str = "Email delivery is not configured.") -> None:
        super().__init__(message, kind="not_configured")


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
        connect_timeout: float | None = None,
    ) -> None:
        self._api_key = api_key
        self._api_url = api_url
        self._from = formataddr((from_name, from_email)) if from_name else from_email
        self._timeout = max(0.5, float(timeout))
        # Kept for symmetry with the SMTP sender and configuration docs; the
        # hard wall-clock deadline is enforced by deliver_email().
        self._connect_timeout = max(
            0.5, float(connect_timeout if connect_timeout is not None else timeout)
        )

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
        socket_timeout = min(self._timeout, self._connect_timeout) if self._timeout else self._connect_timeout
        try:
            with urllib.request.urlopen(request, timeout=socket_timeout) as response:  # noqa: S310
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
            raise EmailDeliveryError(
                f"Resend returned HTTP {exc.code}.", kind="rejected"
            ) from exc
        except urllib.error.URLError as exc:
            logger.error("Could not reach the Resend API: %s", exc.reason)
            raise EmailDeliveryError(
                "Could not reach the Resend API.", kind="unreachable"
            ) from exc
        except TimeoutError as exc:
            logger.error("The Resend API request timed out.")
            raise EmailDeliveryError(
                "The Resend API request timed out.", kind="timeout"
            ) from exc
        except OSError as exc:
            logger.error("The Resend API request failed: %s", exc)
            raise EmailDeliveryError(
                "The Resend API request failed.", kind="unreachable"
            ) from exc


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
        connect_timeout: float | None = None,
        from_name: str,
        from_email: str,
    ) -> None:
        self._host = host
        self._port = port
        self._username = username
        self._password = password
        self._use_tls = use_tls
        self._use_ssl = use_ssl
        self._timeout = max(0.5, float(timeout))
        self._connect_timeout = max(
            0.5, float(connect_timeout if connect_timeout is not None else timeout)
        )
        self._from_email = from_email
        self._from = formataddr((from_name, from_email)) if from_name else from_email
        self._message_id_domain = (
            from_email.rsplit("@", 1)[1].strip() or "localhost"
            if "@" in from_email
            else "localhost"
        )

    def _set_socket_timeout(self, server: smtplib.SMTP, seconds: float) -> None:
        sock = getattr(server, "sock", None)
        if sock is not None:
            try:
                sock.settimeout(seconds)
            except OSError:  # pragma: no cover - defensive only
                pass

    def send(self, content: EmailContent) -> None:
        message = EmailMessage()
        message["From"] = self._from
        message["To"] = content.to
        message["Subject"] = content.subject
        # RFC 5322 requires Date, and a Message-ID plus Auto-Submitted marks
        # this as a real one-to-one transactional message rather than a bulk
        # blast. Gmail's spam/promotions filters weigh all three; previously
        # they were missing and Gmail had to synthesise them after receipt.
        message["Date"] = formatdate(localtime=True)
        message["Message-ID"] = make_msgid(domain=self._message_id_domain)
        message["Auto-Submitted"] = "auto-generated"
        message.set_content(content.text_body)
        message.add_alternative(content.html_body, subtype="html")

        try:
            # Connect (and implicit TLS handshake) is bounded by the shorter
            # connect timeout; once connected, commands and DATA get the send
            # timeout. deliver_email() also enforces an overall deadline.
            if self._use_ssl:
                with smtplib.SMTP_SSL(
                    self._host,
                    self._port,
                    timeout=self._connect_timeout,
                    context=ssl.create_default_context(),
                ) as server:
                    self._set_socket_timeout(server, self._timeout)
                    self._deliver(server, message)
            else:
                with smtplib.SMTP(
                    self._host, self._port, timeout=self._connect_timeout
                ) as server:
                    if self._use_tls:
                        server.ehlo()
                        server.starttls(context=ssl.create_default_context())
                        self._set_socket_timeout(server, self._timeout)
                        server.ehlo()
                    else:
                        self._set_socket_timeout(server, self._timeout)
                    self._deliver(server, message)
        except smtplib.SMTPAuthenticationError as exc:
            logger.error(
                "SMTP authentication failed for %s: %s", self._host, exc.smtp_code
            )
            raise EmailDeliveryError(
                "The SMTP server rejected the credentials.", kind="rejected"
            ) from exc
        except (TimeoutError, OSError) as exc:
            logger.error(
                "SMTP delivery through %s failed: %s: %s",
                self._host,
                type(exc).__name__,
                exc,
            )
            raise EmailDeliveryError(
                "The SMTP server could not be reached.", kind="unreachable"
            ) from exc
        except smtplib.SMTPException as exc:
            logger.error(
                "SMTP delivery through %s failed: %s: %s",
                self._host,
                type(exc).__name__,
                exc,
            )
            raise EmailDeliveryError(
                "The SMTP server could not deliver the email.", kind="delivery"
            ) from exc

    def _deliver(self, server: smtplib.SMTP, message: EmailMessage) -> None:
        if self._username:
            server.login(self._username, self._password)
        server.send_message(message)


def deliver_email(
    sender: EmailSender | None,
    content: EmailContent,
    *,
    timeout: float | None = None,
    app_settings: Settings | None = None,
) -> None:
    """Send one email with a hard wall-clock deadline.

    The transport call runs in a short-lived daemon thread and is abandoned if
    it exceeds the deadline, so a stalled socket or provider can never hold a
    request handler open. Raises :class:`EmailNotConfiguredError` when no
    sender is configured and :class:`EmailDeliveryError` on any failure.
    """
    if sender is None:
        raise EmailNotConfiguredError("Email delivery is not configured.")
    active = app_settings or settings
    limit = float(timeout if timeout is not None else active.email_timeout_seconds)
    limit = max(0.5, limit)

    outcome: dict[str, object] = {}

    def _run() -> None:
        try:
            sender.send(content)
            outcome["ok"] = True
        except BaseException as exc:  # noqa: BLE001 - reported to the caller
            outcome["error"] = exc

    worker = threading.Thread(
        target=_run, name="jalsanket-email-send", daemon=True
    )
    worker.start()
    worker.join(limit)
    if worker.is_alive():
        logger.error(
            "Email delivery via %s exceeded the %.1fs deadline; giving up.",
            sender.provider_name,
            limit,
        )
        raise EmailDeliveryError(
            "The email provider did not respond in time.", kind="timeout"
        )

    error = outcome.get("error")
    if error is not None:
        if isinstance(error, EmailDeliveryError):
            raise error
        logger.error(
            "Email delivery failed: %s: %s", type(error).__name__, error
        )
        raise EmailDeliveryError(
            "The email provider could not deliver the message.", kind="delivery"
        ) from error  # type: ignore[misc]

    if outcome.get("ok"):
        # Safe delivery confirmation: identifies provider and recipient only,
        # never the message body, verification code, token or API credentials.
        logger.info(
            "Email delivered via %s to %s.", sender.provider_name, content.to
        )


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
            connect_timeout=active.email_connect_timeout_seconds,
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
            connect_timeout=active.email_connect_timeout_seconds,
            from_name=active.email_from_name.strip(),
            from_email=active.email_from_email.strip(),
        )
    return None
