"""Email verification flow: 6-digit OTP lifecycle, limits, failure handling."""

from __future__ import annotations

import logging
import re
import time
from datetime import timedelta

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models.email_verification import EmailVerificationToken
from app.models.user import User
from app.services.email import EmailDeliveryError
from app.services.email_verification import utcnow
from tests.conftest import FakeEmailSender, extract_otp

REGISTER_PAYLOAD = {
    "name": "Asha Kumari",
    "email": "asha@example.com",
    "phone": "9876543210",
    "password": "StrongPass1",
    "preferred_language": "en",
}


def _register(client, **overrides):
    payload = {**REGISTER_PAYLOAD, **overrides}
    return client.post("/api/auth/register", json=payload)


def _wrong_otp(real: str) -> str:
    return "000000" if real != "000000" else "111111"


def test_register_sends_otp_email_and_verifies_account(client, configured_email):
    response = _register(client)
    assert response.status_code == 201
    body = response.json()

    assert body["verification_required"] is True
    assert body["email_delivery_configured"] is True
    assert body["verification_email_sent"] is True
    assert body["resend_after_seconds"] > 0
    assert body["user"]["email_verified"] is False

    # The raw OTP must only exist inside the delivered email.
    assert len(configured_email.sent) == 1
    email = configured_email.sent[0]
    otp = extract_otp(email)
    assert re.fullmatch(r"\d{6}", otp)
    assert otp not in response.text
    assert "verify-email?token=" not in response.text
    assert "verify-email?token=" not in email.text_body
    assert "verify-email?token=" not in email.html_body

    access = body["access_token"]
    headers = {"Authorization": f"Bearer {access}"}

    # Protected modules stay locked until the address is verified.
    blocked = client.get("/api/circle", headers=headers)
    assert blocked.status_code == 403
    assert blocked.json()["detail"]["code"] == "email_not_verified"

    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "ASHA@example.com", "otp": otp},
    )
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified"] is True
    assert verified.json()["verification_required"] is False
    assert otp not in verified.text

    assert client.get("/api/circle", headers=headers).status_code == 200

    # Verification codes are strictly single-use: replaying the consumed code
    # never mints another session.
    replay = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": otp},
    )
    assert replay.status_code == 400
    assert replay.json()["detail"]["code"] == "invalid_otp"
    assert "access_token" not in replay.text

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "asha@example.com"))
        assert user is not None and user.email_verified is True
        assert user.email_verified_at is not None


def test_register_without_email_provider_is_non_blocking_and_never_logs_otp(
    client, caplog
):
    with caplog.at_level(logging.DEBUG):
        response = _register(client)
    assert response.status_code == 201
    body = response.json()

    assert body["verification_required"] is True
    assert body["email_delivery_configured"] is False
    assert body["verification_email_sent"] is False
    # No email was delivered, so no token was left behind to trigger a cooldown.
    assert body["resend_after_seconds"] == 0
    assert "verify-email?token=" not in response.text
    assert "token=" not in caplog.text
    assert not re.search(r"(?<!\d)\d{6}(?!\d)", caplog.text)

    with SessionLocal() as db:
        tokens = list(db.scalars(select(EmailVerificationToken)))
        assert tokens == []

    headers = {"Authorization": f"Bearer {body['access_token']}"}
    status = client.get("/api/auth/verification-status", headers=headers)
    assert status.status_code == 200
    assert status.json()["email_delivery_configured"] is False
    assert status.json()["active_email_provider"] == "none"

    resend = client.post("/api/auth/resend-verification", headers=headers)
    assert resend.status_code == 503
    assert resend.json()["detail"]["code"] == "email_delivery_not_configured"


def test_register_with_failing_provider_is_non_blocking_and_revocable(
    client, configured_email
):
    configured_email.fail = EmailDeliveryError("provider down", kind="unreachable")
    response = _register(client)
    assert response.status_code == 201
    body = response.json()
    assert body["verification_email_sent"] is False
    assert body["email_delivery_configured"] is True
    assert body["resend_after_seconds"] == 0

    with SessionLocal() as db:
        assert list(db.scalars(select(EmailVerificationToken))) == []
        user = db.scalar(select(User).where(User.email == "asha@example.com"))
        assert user is not None and user.email_verified is False

    headers = {"Authorization": f"Bearer {body['access_token']}"}
    # The failure did not consume the cooldown, so resend can be tried at once.
    configured_email.fail = None
    resend = client.post("/api/auth/resend-verification", headers=headers)
    assert resend.status_code == 200
    assert resend.json()["email_delivery_configured"] is True
    assert resend.json()["resend_after_seconds"] > 0
    assert len(configured_email.sent) == 1
    otp = extract_otp(configured_email.sent[-1])
    assert otp not in resend.text

    # A second immediate resend hits the per-user cooldown.
    again = client.post("/api/auth/resend-verification", headers=headers)
    assert again.status_code == 429
    assert again.json()["detail"]["code"] == "resend_cooldown"
    assert int(again.headers["retry-after"]) >= 1


def test_register_hard_deadline_when_provider_stalls(client, configured_email):
    configured_email.delay = 1.5
    settings.email_timeout_seconds = 0.5
    started = time.monotonic()
    response = _register(client)
    elapsed = time.monotonic() - started

    assert response.status_code == 201
    assert response.json()["verification_email_sent"] is False
    assert elapsed < 1.2, f"register blocked for {elapsed:.2f}s on a stalled provider"


def test_resend_failure_returns_502_and_does_not_consume_cooldown(
    client, configured_email
):
    # The first send fails during registration, so no token/cooldown exists.
    configured_email.fail = EmailDeliveryError("provider down", kind="unreachable")
    response = _register(client)
    assert response.status_code == 201
    assert response.json()["verification_email_sent"] is False
    assert response.json()["resend_after_seconds"] == 0
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}

    failed = client.post("/api/auth/resend-verification", headers=headers)
    assert failed.status_code == 502
    assert failed.json()["detail"]["code"] == "email_delivery_failed"
    assert "verify-email?token=" not in failed.text

    # Still no cooldown after the failed resend.
    configured_email.fail = None
    ok = client.post("/api/auth/resend-verification", headers=headers)
    assert ok.status_code == 200
    assert ok.json()["resend_after_seconds"] > 0
    otp = extract_otp(configured_email.sent[-1])
    assert otp not in ok.text


def test_verify_otp_rejects_invalid_expired_and_superseded_codes(
    client, configured_email
):
    settings.email_verification_resend_cooldown_seconds = 0
    response = _register(client)
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    otp = extract_otp(configured_email.sent[-1])

    invalid = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": _wrong_otp(otp)},
    )
    assert invalid.status_code == 400
    assert invalid.json()["detail"]["code"] == "invalid_otp"
    assert otp not in invalid.text

    # Unknown accounts get the same generic response (no account enumeration).
    unknown = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "nobody@example.com", "otp": otp},
    )
    assert unknown.status_code == 400
    assert unknown.json()["detail"]["code"] == "invalid_otp"

    # Malformed codes are rejected by schema validation.
    malformed = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": "12ab"},
    )
    assert malformed.status_code == 422

    # Expire the stored token.
    with SessionLocal() as db:
        token_row = db.scalar(select(EmailVerificationToken))
        assert token_row is not None
        token_row.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()

    expired = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": otp},
    )
    assert expired.status_code == 400
    assert expired.json()["detail"]["code"] == "otp_expired"
    assert otp not in expired.text

    # Requesting a fresh code invalidates the previous one.
    resend = client.post("/api/auth/resend-verification", headers=headers)
    assert resend.status_code == 200
    fresh_otp = extract_otp(configured_email.sent[-1])
    assert fresh_otp != otp

    old = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": otp},
    )
    assert old.status_code == 400
    assert old.json()["detail"]["code"] == "invalid_otp"

    fresh = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": fresh_otp},
    )
    assert fresh.status_code == 200
    assert fresh.json()["user"]["email_verified"] is True

    # Already-verified accounts cannot request another code.
    already = client.post("/api/auth/resend-verification", headers=headers)
    assert already.status_code == 400
    assert already.json()["detail"]["code"] == "already_verified"


def test_otp_brute_force_attempt_limit_and_reset_on_resend(client, configured_email):
    settings.email_verification_resend_cooldown_seconds = 0
    settings.email_otp_max_attempts = 3
    response = _register(client)
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    otp = extract_otp(configured_email.sent[-1])
    wrong = _wrong_otp(otp)

    for _ in range(2):
        attempt = client.post(
            "/api/auth/verify-email-otp",
            json={"email": "asha@example.com", "otp": wrong},
        )
        assert attempt.status_code == 400
        assert attempt.json()["detail"]["code"] == "invalid_otp"

    locked = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": wrong},
    )
    assert locked.status_code == 429
    assert locked.json()["detail"]["code"] == "too_many_attempts"
    assert int(locked.headers["retry-after"]) >= 1

    # Even the correct code is refused until a new code is requested.
    still_locked = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": otp},
    )
    assert still_locked.status_code == 429
    assert still_locked.json()["detail"]["code"] == "too_many_attempts"

    # Resending issues a new code and resets the failed-attempt counter.
    resend = client.post("/api/auth/resend-verification", headers=headers)
    assert resend.status_code == 200
    fresh_otp = extract_otp(configured_email.sent[-1])
    assert fresh_otp != otp
    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": fresh_otp},
    )
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified"] is True


def test_register_duplicate_email_conflict_after_verification(client, configured_email):
    first = _register(client)
    assert first.status_code == 201
    otp = extract_otp(configured_email.sent[-1])
    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": otp},
    )
    assert verified.status_code == 200

    duplicate = _register(client, email="ASHA@example.com")
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account with this email already exists."
    # No extra email was sent for a verified duplicate.
    assert len(configured_email.sent) == 1


def test_register_again_for_unverified_email_resumes_and_sends_fresh_otp(
    client, configured_email
):
    first = _register(
        client, name="Asha Old", phone="9876543210", password="StrongPass1"
    )
    assert first.status_code == 201
    first_body = first.json()
    first_otp = extract_otp(configured_email.sent[-1])
    assert len(configured_email.sent) == 1

    second = _register(
        client,
        name="Asha New",
        email="ASHA@example.com",
        phone="9123456780",
        password="NewStrong2",
        preferred_language="hi",
    )
    assert second.status_code == 200
    body = second.json()
    assert body["pending_registration_resumed"] is True
    assert body["verification_required"] is True
    assert body["verification_email_sent"] is True
    assert body["email_delivery_configured"] is True
    assert body["resend_after_seconds"] > 0
    assert body["user"]["id"] == first_body["user"]["id"]
    assert body["user"]["name"] == "Asha New"
    assert body["user"]["phone"] == "9123456780"
    assert body["user"]["email"] == "asha@example.com"
    assert body["user"]["preferred_language"] == "hi"
    assert body["user"]["email_verified"] is False

    # A fresh OTP email was sent in the updated language; no code leaks.
    assert len(configured_email.sent) == 2
    second_email = configured_email.sent[-1]
    assert "सत्यापन कोड" in second_email.subject
    fresh_otp = extract_otp(second_email)
    assert fresh_otp != first_otp
    assert fresh_otp not in second.text
    assert first_otp not in second.text

    # The pending account's password now matches the latest signup form.
    old_login = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "StrongPass1"},
    )
    assert old_login.status_code == 401
    new_login = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "NewStrong2"},
    )
    assert new_login.status_code == 403
    detail = new_login.json()["detail"]
    assert detail["code"] == "email_not_verified"
    assert detail["verification_required"] is True
    assert "access_token" not in new_login.text
    # The just-sent code is still inside its cooldown, so login does not send
    # a second email; the existing fresh code remains the valid one.
    assert detail["verification_email_sent"] is False
    assert detail["resend_after_seconds"] > 0
    assert len(configured_email.sent) == 2

    # The superseded code stops working; the fresh code verifies the account.
    stale = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": first_otp},
    )
    assert stale.status_code == 400
    assert stale.json()["detail"]["code"] == "invalid_otp"
    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": fresh_otp},
    )
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified"] is True
    assert verified.json()["user"]["name"] == "Asha New"

    # Once verified, signing up again is still blocked with 409.
    blocked = _register(client, email="asha@example.com", password="OtherPass3")
    assert blocked.status_code == 409
    assert len(configured_email.sent) == 2


def test_unverified_login_is_rejected_and_sends_fresh_otp_after_cooldown(
    client, configured_email
):
    first = _register(client)
    assert first.status_code == 201
    old_otp = extract_otp(configured_email.sent[-1])
    assert len(configured_email.sent) == 1

    # Wrong password is still a plain 401 and never sends a code.
    wrong = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "WrongPass9"},
    )
    assert wrong.status_code == 401
    assert len(configured_email.sent) == 1

    # Inside the resend cooldown: 403, no session, no duplicate email.
    blocked = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "StrongPass1"},
    )
    assert blocked.status_code == 403
    blocked_detail = blocked.json()["detail"]
    assert blocked_detail["code"] == "email_not_verified"
    assert blocked_detail["verification_required"] is True
    assert blocked_detail["verification_email_sent"] is False
    assert blocked_detail["resend_after_seconds"] > 0
    assert "access_token" not in blocked.text
    assert len(configured_email.sent) == 1

    # Once the cooldown has elapsed, logging in emails a fresh code and still
    # never returns a token. The old code is superseded.
    settings.email_verification_resend_cooldown_seconds = 0
    retried = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "StrongPass1"},
    )
    assert retried.status_code == 403
    detail = retried.json()["detail"]
    assert detail["code"] == "email_not_verified"
    assert detail["verification_email_sent"] is True
    assert "access_token" not in retried.text
    assert len(configured_email.sent) == 2
    fresh_otp = extract_otp(configured_email.sent[-1])
    assert fresh_otp != old_otp
    assert fresh_otp not in retried.text

    stale = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": old_otp},
    )
    assert stale.status_code == 400
    assert stale.json()["detail"]["code"] == "invalid_otp"

    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "asha@example.com", "otp": fresh_otp},
    )
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified"] is True

    # Only after verification does login return a usable session.
    logged_in = client.post(
        "/api/auth/login",
        json={"email": "asha@example.com", "password": "StrongPass1"},
    )
    assert logged_in.status_code == 200
    assert logged_in.json()["verification_required"] is False
    assert "access_token" in logged_in.json()


def test_register_again_for_unverified_email_without_provider(client):
    assert _register(client).status_code == 201
    second = _register(client, email="ASHA@example.com", password="AnotherPass2")
    assert second.status_code == 200
    body = second.json()
    assert body["pending_registration_resumed"] is True
    assert body["verification_required"] is True
    assert body["verification_email_sent"] is False
    assert body["resend_after_seconds"] == 0
    with SessionLocal() as db:
        assert list(db.scalars(select(EmailVerificationToken))) == []


def test_verification_email_escapes_name_and_contains_code_without_link():
    from app.services.email_verification import build_verification_email

    user = User(
        name='<script>alert("x")</script>',
        email="safe@example.com",
        preferred_language="en",
    )
    content = build_verification_email(user, "012345")
    assert "<script>" not in content.html_body
    assert "&lt;script&gt;" in content.html_body
    assert "012345" in content.text_body
    assert "012345" in content.html_body
    assert "verify-email?token=" not in content.text_body
    assert "verify-email?token=" not in content.html_body
    assert "expires in 10 minutes" in content.text_body


def test_verification_email_uses_hindi_copy_when_preferred():
    from app.services.email_verification import build_verification_email

    user = User(
        name="Asha",
        email="asha@example.com",
        preferred_language="hi",
    )
    content = build_verification_email(user, "654321")
    assert "सत्यापन कोड" in content.subject
    assert "654321" in content.text_body
    assert "654321" in content.html_body
    assert "verify-email?token=" not in content.html_body


def test_unconfigured_register_discards_token_and_uses_503(client):
    body = _register(client).json()
    headers = {"Authorization": f"Bearer {body['access_token']}"}
    # Deliberately enable delivery *after* registering to confirm no stale
    # token was left behind that would block the first real resend.
    settings.email_provider = "resend"
    settings.resend_api_key = "re_test_key_not_real"
    settings.email_from_email = "no-reply@jalsanket.test"
    sender = FakeEmailSender()
    import app.services.email_verification as ev

    original = ev.get_email_sender
    ev.get_email_sender = lambda *a, **k: sender
    try:
        # The active provider is now resend but the cooldown must be zero.
        status = client.get("/api/auth/verification-status", headers=headers)
        assert status.json()["resend_after_seconds"] == 0
        resend = client.post("/api/auth/resend-verification", headers=headers)
        assert resend.status_code == 200
        assert len(sender.sent) == 1
        assert re.fullmatch(r"\d{6}", extract_otp(sender.sent[0]))
    finally:
        ev.get_email_sender = original


def test_legacy_link_token_route_still_works(client, configured_email):
    """The old /verify-email endpoint remains for any existing link tokens."""
    from app.services.email_verification import (
        issue_verification_token,
        revoke_verification_tokens,
    )

    response = _register(client)
    assert response.status_code == 201
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "asha@example.com"))
        assert user is not None
        revoke_verification_tokens(db, user.id)
        raw_token, _ = issue_verification_token(db, user)
        db.commit()

    verified = client.post("/api/auth/verify-email", json={"token": raw_token})
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified"] is True

    # Link tokens are single-use too: replaying an old link never mints a new
    # session, even though the account is already verified.
    replay = client.post("/api/auth/verify-email", json={"token": raw_token})
    assert replay.status_code == 400
    assert replay.json()["detail"]["code"] == "invalid_token"
    assert "access_token" not in replay.text
