"""Forgot-password / reset-password flow: 6-digit OTP lifecycle and security."""

from __future__ import annotations

import logging
import re
from datetime import timedelta

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models.email_verification import EmailVerificationToken
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.services.email import EmailDeliveryError
from app.services.email_verification import (
    as_utc,
    hash_verification_otp,
    issue_verification_otp,
    utcnow,
)
from app.services.password_reset import (
    build_password_reset_email,
    hash_password_reset_otp,
    issue_password_reset_otp,
    password_reset_cooldown_remaining,
)
from app.utils.security import verify_password
from tests.conftest import extract_otp, make_user

GENERIC_MESSAGE = (
    "If an account exists for that email, we’ve sent a 6-digit password reset code. "
    "Check your inbox and spam folder."
)


def _forgot(client, email: str, **extra):
    return client.post(
        "/api/auth/forgot-password", json={"email": email, **extra}
    )


def _reset(client, email: str, otp: str, new_password: str = "NewStrongPass9"):
    return client.post(
        "/api/auth/reset-password",
        json={"email": email, "otp": otp, "new_password": new_password},
    )


def _login(client, email: str, password: str):
    return client.post(
        "/api/auth/login", json={"email": email, "password": password}
    )


def _wrong_otp(real: str) -> str:
    return "000000" if real != "000000" else "111111"


def test_forgot_password_sends_otp_and_reset_changes_password(
    client, configured_email
):
    user_id, old_token = make_user(
        email="alice@example.com", password="OldPass123"
    )

    response = _forgot(client, "ALICE@example.com")
    assert response.status_code == 200
    body = response.json()
    assert body == {"message": GENERIC_MESSAGE, "resend_after_seconds": 60}

    # The raw code exists only inside the delivered email.
    assert len(configured_email.sent) == 1
    email = configured_email.sent[0]
    assert email.to == "alice@example.com"
    assert "password reset code" in email.subject.lower()
    otp = extract_otp(email)
    assert re.fullmatch(r"\d{6}", otp)
    assert otp not in response.text

    with SessionLocal() as db:
        tokens = list(db.scalars(select(PasswordResetToken)))
        assert len(tokens) == 1
        token = tokens[0]
        assert token.user_id == user_id
        # Only a keyed 64-char hash is stored, never the raw 6 digits.
        assert token.token_hash != otp
        assert token.token_hash == hash_password_reset_otp(otp, user_id)
        assert re.fullmatch(r"[0-9a-f]{64}", token.token_hash)
        assert token.used_at is None
        assert as_utc(token.expires_at) - as_utc(token.created_at) == timedelta(
            minutes=10
        )
        # No email-verification tokens were created or disturbed.
        assert list(db.scalars(select(EmailVerificationToken))) == []

    # Password is unchanged until the reset is completed.
    assert client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}
    ).status_code == 200
    assert _login(client, "alice@example.com", "OldPass123").status_code == 200

    reset = _reset(client, "alice@example.com", otp, "NewStrongPass9")
    assert reset.status_code == 200
    assert "password has been reset" in reset.json()["message"].lower()
    assert otp not in reset.text

    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user is not None
        assert verify_password("NewStrongPass9", user.password_hash) is True
        assert verify_password("OldPass123", user.password_hash) is False
        assert user.token_version == 1
        assert list(db.scalars(select(PasswordResetToken))) == []

    # Old password is rejected, new password works, and the new token is valid.
    assert _login(client, "alice@example.com", "OldPass123").status_code == 401
    new_login = _login(client, "alice@example.com", "NewStrongPass9")
    assert new_login.status_code == 200
    new_token = new_login.json()["access_token"]
    assert client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}
    ).status_code == 200

    # The single-use code is gone and cannot be replayed.
    replay = _reset(client, "alice@example.com", otp, "AnotherPass10")
    assert replay.status_code == 400
    assert replay.json()["detail"]["code"] == "invalid_otp"


def test_forgot_password_unknown_email_is_generic_and_sends_nothing(
    client, configured_email
):
    unknown = _forgot(client, "nobody@example.com")
    assert unknown.status_code == 200
    assert unknown.json() == {
        "message": GENERIC_MESSAGE,
        "resend_after_seconds": 60,
    }
    assert configured_email.sent == []
    with SessionLocal() as db:
        assert list(db.scalars(select(PasswordResetToken))) == []

    make_user(email="alice@example.com", password="OldPass123")
    known = _forgot(client, "alice@example.com")
    assert known.status_code == 200
    assert known.json() == unknown.json()
    assert len(configured_email.sent) == 1

    # Malformed email addresses are still rejected by schema validation.
    assert _forgot(client, "not-an-email").status_code == 422


def test_forgot_password_cooldown_and_resend_invalidates_previous_code(
    client, configured_email
):
    user_id, _ = make_user(email="alice@example.com", password="OldPass123")

    first = _forgot(client, "alice@example.com")
    assert first.status_code == 200
    assert len(configured_email.sent) == 1
    first_otp = extract_otp(configured_email.sent[0])

    # An immediate resend is silently dropped inside the 60-second cooldown,
    # but still answers with the exact same generic success.
    second = _forgot(client, "alice@example.com")
    assert second.status_code == 200
    assert second.json() == first.json()
    assert len(configured_email.sent) == 1
    with SessionLocal() as db:
        assert password_reset_cooldown_remaining(db, user_id) > 0

    # Simulate the cooldown having elapsed, then resend.
    with SessionLocal() as db:
        token_row = db.scalar(select(PasswordResetToken))
        assert token_row is not None
        token_row.created_at = utcnow() - timedelta(seconds=61)
        db.commit()

    resent = _forgot(client, "alice@example.com")
    assert resent.status_code == 200
    assert resent.json() == first.json()
    assert len(configured_email.sent) == 2
    fresh_otp = extract_otp(configured_email.sent[1])
    assert fresh_otp != first_otp

    # Only the newest code works.
    stale = _reset(client, "alice@example.com", first_otp, "StalePass123")
    assert stale.status_code == 400
    assert stale.json()["detail"]["code"] == "invalid_otp"

    ok = _reset(client, "alice@example.com", fresh_otp, "FreshPass456")
    assert ok.status_code == 200
    assert _login(client, "alice@example.com", "OldPass123").status_code == 401
    assert _login(client, "alice@example.com", "FreshPass456").status_code == 200


def test_reset_password_rejects_invalid_expired_and_reused_codes(
    client, configured_email
):
    settings.rate_limit_reset_password_per_minute = 50
    make_user(email="alice@example.com", password="OldPass123")

    assert _forgot(client, "alice@example.com").status_code == 200
    otp = extract_otp(configured_email.sent[-1])

    # Unknown accounts and wrong codes get the exact same generic answer.
    wrong = _reset(client, "alice@example.com", _wrong_otp(otp), "NewStrongPass9")
    assert wrong.status_code == 400
    assert wrong.json()["detail"]["code"] == "invalid_otp"
    unknown = _reset(client, "nobody@example.com", otp, "NewStrongPass9")
    assert unknown.status_code == 400
    assert unknown.json() == wrong.json()
    assert otp not in unknown.text

    # Password rules match the signup form (422 on malformed OTP or password).
    assert _reset(client, "alice@example.com", "12345").status_code == 422
    assert _reset(client, "alice@example.com", "12ab34").status_code == 422
    assert _reset(client, "alice@example.com", otp, "short1").status_code == 422
    assert (
        _reset(client, "alice@example.com", otp, "alllettersonly").status_code
        == 422
    )
    assert (
        _reset(client, "alice@example.com", otp, "A1" + "a" * 71).status_code
        == 422
    )
    # None of the rejected requests consumed or invalidated the stored code.
    with SessionLocal() as db:
        assert len(list(db.scalars(select(PasswordResetToken)))) == 1
    assert _login(client, "alice@example.com", "OldPass123").status_code == 200

    # Expired codes are reported as expired and never change the password.
    with SessionLocal() as db:
        token_row = db.scalar(select(PasswordResetToken))
        assert token_row is not None
        token_row.expires_at = utcnow() - timedelta(minutes=1)
        db.commit()
    expired = _reset(client, "alice@example.com", otp, "NewStrongPass9")
    assert expired.status_code == 400
    assert expired.json()["detail"]["code"] == "otp_expired"
    assert _login(client, "alice@example.com", "OldPass123").status_code == 200

    # Resending issues a fresh code; the expired one stays invalid.
    settings.password_reset_resend_cooldown_seconds = 0
    assert _forgot(client, "alice@example.com").status_code == 200
    fresh_otp = extract_otp(configured_email.sent[-1])
    assert fresh_otp != otp
    old = _reset(client, "alice@example.com", otp, "NewStrongPass9")
    assert old.status_code == 400
    assert old.json()["detail"]["code"] == "invalid_otp"

    ok = _reset(client, "alice@example.com", fresh_otp, "NewStrongPass9")
    assert ok.status_code == 200
    replay = _reset(client, "alice@example.com", fresh_otp, "OtherPass321")
    assert replay.status_code == 400
    assert replay.json()["detail"]["code"] == "invalid_otp"

    with SessionLocal() as db:
        assert list(db.scalars(select(PasswordResetToken))) == []
    assert _login(client, "alice@example.com", "OldPass123").status_code == 401
    assert _login(client, "alice@example.com", "NewStrongPass9").status_code == 200


def test_reset_password_brute_force_limit_blocks_even_correct_code_until_resend(
    client, configured_email
):
    settings.password_reset_max_attempts = 3
    settings.password_reset_resend_cooldown_seconds = 0
    make_user(email="alice@example.com", password="OldPass123")

    assert _forgot(client, "alice@example.com").status_code == 200
    otp = extract_otp(configured_email.sent[-1])
    wrong = _wrong_otp(otp)

    for _ in range(2):
        attempt = _reset(client, "alice@example.com", wrong, "NewStrongPass9")
        assert attempt.status_code == 400
        assert attempt.json()["detail"]["code"] == "invalid_otp"

    locked = _reset(client, "alice@example.com", wrong, "NewStrongPass9")
    assert locked.status_code == 429
    assert locked.json()["detail"]["code"] == "too_many_attempts"
    assert int(locked.headers["retry-after"]) >= 1

    # Even the correct code is refused while the code is locked.
    still_locked = _reset(client, "alice@example.com", otp, "NewStrongPass9")
    assert still_locked.status_code == 429
    assert still_locked.json()["detail"]["code"] == "too_many_attempts"
    # Password was never changed by the failed guesses.
    assert _login(client, "alice@example.com", "OldPass123").status_code == 200

    # Requesting a fresh code resets the wrong-guess counter.
    assert _forgot(client, "alice@example.com").status_code == 200
    assert len(configured_email.sent) == 2
    fresh_otp = extract_otp(configured_email.sent[-1])
    assert fresh_otp != otp

    ok = _reset(client, "alice@example.com", fresh_otp, "NewStrongPass9")
    assert ok.status_code == 200
    assert _login(client, "alice@example.com", "OldPass123").status_code == 401
    assert _login(client, "alice@example.com", "NewStrongPass9").status_code == 200


def test_reset_password_revokes_existing_access_tokens(client, configured_email):
    alice_id, alice_token = make_user(
        email="alice@example.com", password="OldPass123"
    )
    bob_id, bob_token = make_user(email="bob@example.com", password="BobPass123")

    def me(token: str):
        return client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
        )

    assert me(alice_token).status_code == 200
    assert me(bob_token).status_code == 200

    assert _forgot(client, "alice@example.com").status_code == 200
    otp = extract_otp(configured_email.sent[-1])
    assert _reset(client, "alice@example.com", otp, "NewStrongPass9").status_code == 200

    # Every token issued before the reset is rejected...
    assert me(alice_token).status_code == 401
    # ...but another account's session is unaffected.
    assert me(bob_token).status_code == 200

    with SessionLocal() as db:
        assert db.get(User, alice_id).token_version == 1
        assert db.get(User, bob_id).token_version == 0

    new_login = _login(client, "alice@example.com", "NewStrongPass9")
    assert new_login.status_code == 200
    assert me(new_login.json()["access_token"]).status_code == 200


def test_reset_password_revokes_pending_email_verification_codes(
    client, configured_email
):
    # An unverified account has a pending verification OTP and a limited JWT
    # from signup.
    registered = client.post(
        "/api/auth/register",
        json={
            "name": "Unverified User",
            "email": "pending@example.com",
            "phone": None,
            "password": "OldPass123",
            "preferred_language": "en",
        },
    )
    assert registered.status_code == 201
    signup_token = registered.json()["access_token"]
    verify_otp = extract_otp(configured_email.sent[-1])

    assert _forgot(client, "pending@example.com").status_code == 200
    reset_otp = extract_otp(configured_email.sent[-1])
    assert reset_otp != verify_otp
    assert _reset(client, "pending@example.com", reset_otp, "NewStrongPass9").status_code == 200

    # The pre-reset signup JWT is revoked, and the outstanding verification OTP
    # was deleted so it cannot verify the account or mint a session.
    assert client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {signup_token}"}
    ).status_code == 401
    verified = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "pending@example.com", "otp": verify_otp},
    )
    assert verified.status_code == 400
    assert verified.json()["detail"]["code"] == "invalid_otp"
    assert "access_token" not in verified.text
    with SessionLocal() as db:
        assert list(db.scalars(select(EmailVerificationToken))) == []


def test_forgot_password_without_provider_is_generic_and_leaves_no_token(
    client, caplog
):
    user_id, _ = make_user(email="alice@example.com", password="OldPass123")
    with caplog.at_level(logging.DEBUG):
        response = _forgot(client, "alice@example.com")
    assert response.status_code == 200
    assert response.json() == {
        "message": GENERIC_MESSAGE,
        "resend_after_seconds": 60,
    }
    with SessionLocal() as db:
        assert list(db.scalars(select(PasswordResetToken))) == []
    assert not re.search(r"(?<!\d)\d{6}(?!\d)", caplog.text)
    # No token was issued, so there is no cooldown blocking a later real send.
    with SessionLocal() as db:
        assert password_reset_cooldown_remaining(db, user_id) == 0


def test_forgot_password_delivery_failure_is_generic_and_retryable(
    client, configured_email
):
    make_user(email="alice@example.com", password="OldPass123")
    configured_email.fail = EmailDeliveryError("provider down", kind="unreachable")

    failed = _forgot(client, "alice@example.com")
    assert failed.status_code == 200
    assert failed.json()["message"] == GENERIC_MESSAGE
    assert configured_email.sent == []
    with SessionLocal() as db:
        # A failed send is revoked so the cooldown is not consumed.
        assert list(db.scalars(select(PasswordResetToken))) == []

    configured_email.fail = None
    retried = _forgot(client, "alice@example.com")
    assert retried.status_code == 200
    assert retried.json() == failed.json()
    assert len(configured_email.sent) == 1
    otp = extract_otp(configured_email.sent[-1])
    assert otp not in retried.text
    with SessionLocal() as db:
        assert len(list(db.scalars(select(PasswordResetToken)))) == 1

    assert _reset(client, "alice@example.com", otp, "NewStrongPass9").status_code == 200
    assert _login(client, "alice@example.com", "NewStrongPass9").status_code == 200


def test_forgot_password_uses_account_or_request_language(client, configured_email):
    first_id, _ = make_user(email="hindi@example.com")
    with SessionLocal() as db:
        db.get(User, first_id).preferred_language = "hi"
        db.commit()
    make_user(email="english@example.com")

    # Account preference (hi) is used when the request sends no language.
    assert _forgot(client, "hindi@example.com").status_code == 200
    # Explicit UI language overrides an English account preference.
    second = _forgot(client, "english@example.com", preferred_language="hi")
    assert second.status_code == 200
    assert len(configured_email.sent) == 2
    for message in configured_email.sent:
        assert "पासवर्ड रीसेट कोड" in message.subject
        assert re.search(r"\d{6}", message.text_body)
        assert re.search(r"\d{6}", message.html_body)


def test_password_reset_email_copy_is_bilingual_and_escapes_name():
    user = User(
        name='<script>alert("x")</script>',
        email="safe@example.com",
        preferred_language="en",
    )
    content = build_password_reset_email(user, "012345")
    assert "<script>" not in content.html_body
    assert "&lt;script&gt;" in content.html_body
    assert "012345" in content.text_body
    assert "012345" in content.html_body
    assert "password reset code" in content.subject.lower()
    assert "expires in 10 minutes" in content.text_body
    assert "http" not in content.text_body
    assert 'lang="en"' in content.html_body

    hindi = build_password_reset_email(user, "654321", language="hi")
    assert "पासवर्ड रीसेट कोड" in hindi.subject
    assert "654321" in hindi.text_body
    assert "654321" in hindi.html_body
    assert "10 मिनट" in hindi.text_body
    assert 'lang="hi"' in hindi.html_body
    assert "<script>" not in hindi.html_body

    pref_hi = User(name="Asha", email="asha@example.com", preferred_language="hi")
    preferred = build_password_reset_email(pref_hi, "111222")
    assert "पासवर्ड रीसेट कोड" in preferred.subject
    assert "111222" in preferred.text_body


def test_reset_and_verification_otp_hashes_are_purpose_bound():
    reset_hash = hash_password_reset_otp("123456", 7)
    verify_hash = hash_verification_otp("123456", 7)
    assert reset_hash != verify_hash
    assert reset_hash == hash_password_reset_otp("123456", 7)
    assert reset_hash != hash_password_reset_otp("123456", 8)
    assert reset_hash != hash_password_reset_otp("654321", 7)
    assert reset_hash != hash_verification_otp("123456", 8)


def test_reset_and_verification_codes_cannot_be_used_for_the_other_purpose(
    client, configured_email
):
    # A password-reset code cannot verify the email address.
    make_user(
        email="unverified@example.com", password="OldPass123", verified=False
    )
    assert _forgot(client, "unverified@example.com").status_code == 200
    reset_otp = extract_otp(configured_email.sent[-1])
    cross_verify = client.post(
        "/api/auth/verify-email-otp",
        json={"email": "unverified@example.com", "otp": reset_otp},
    )
    assert cross_verify.status_code == 400
    assert cross_verify.json()["detail"]["code"] == "invalid_otp"
    # The reset code still works for its own purpose.
    assert (
        _reset(client, "unverified@example.com", reset_otp, "NewStrongPass9").status_code
        == 200
    )

    # An email-verification code cannot reset the password.
    with SessionLocal() as db:
        user = db.scalar(
            select(User).where(User.email == "unverified@example.com")
        )
        assert user is not None
        verify_otp, _ = issue_verification_otp(db, user)
        db.commit()
    cross_reset = _reset(client, "unverified@example.com", verify_otp, "OtherPass321")
    assert cross_reset.status_code == 400
    assert cross_reset.json()["detail"]["code"] == "invalid_otp"


def test_reset_and_verification_tokens_live_in_separate_tables():
    user_id, _ = make_user(
        email="alice@example.com", password="OldPass123", verified=False
    )
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user is not None
        _raw_verify, _verify_token = issue_verification_otp(db, user)
        _raw_reset, reset_token = issue_password_reset_otp(db, user)
        db.commit()
        verify_rows = list(db.scalars(select(EmailVerificationToken)))
        reset_rows = list(db.scalars(select(PasswordResetToken)))
        assert len(verify_rows) == 1
        assert len(reset_rows) == 1
        assert verify_rows[0].token_hash != reset_rows[0].token_hash
        assert reset_token.token_hash == reset_rows[0].token_hash


def test_forgot_password_rate_limited_per_client_ip(client):
    settings.rate_limit_forgot_password_per_minute = 2
    for _ in range(2):
        assert _forgot(client, "nobody@example.com").status_code == 200

    limited = _forgot(client, "nobody@example.com")
    assert limited.status_code == 429
    detail = limited.json()["detail"]
    assert detail["code"] == "rate_limited"
    assert detail["retry_after_seconds"] >= 1
    assert int(limited.headers["retry-after"]) >= 1


def test_reset_password_rate_limited_per_client_ip(client):
    settings.rate_limit_reset_password_per_minute = 2
    for _ in range(2):
        attempt = _reset(client, "nobody@example.com", "123456")
        assert attempt.status_code == 400

    limited = _reset(client, "nobody@example.com", "123456")
    assert limited.status_code == 429
    detail = limited.json()["detail"]
    assert detail["code"] == "rate_limited"
    assert detail["retry_after_seconds"] >= 1
    assert int(limited.headers["retry-after"]) >= 1
