"""Family Circle alert-email verification: send, verify, cooldowns, no leaks."""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models.circle import CircleMember
from app.services.email import EmailDeliveryError
from app.services.email_verification import utcnow
from tests.conftest import extract_token


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _add_member(client, token: str, email: str = "sita@example.com") -> int:
    response = client.post(
        "/api/circle/members",
        json={
            "name": "Sita Devi",
            "relation": "Mother",
            "phone": "9876543210",
            "email": email,
            "area_name": "Patna",
        },
        headers=_auth(token),
    )
    assert response.status_code == 201
    return response.json()["id"]


def _send(client, token: str, member_id: int):
    return client.post(
        f"/api/circle/members/{member_id}/email/send", headers=_auth(token)
    )


def test_circle_member_email_verification_round_trip(
    client, user_token, configured_email
):
    member_id = _add_member(client, user_token)

    sent = _send(client, user_token, member_id)
    assert sent.status_code == 200
    body = sent.json()
    assert body["email_sent"] is True
    assert body["email_configured"] is True
    assert body["already_verified"] is False

    assert len(configured_email.sent) == 1
    email = configured_email.sent[0]
    token = extract_token(email, "/verify-circle-email")
    assert token not in sent.text
    assert "verify-circle-email?token=" not in sent.text

    # Immediate resend hits the per-member cooldown with a clean 429.
    cooled = _send(client, user_token, member_id)
    assert cooled.status_code == 429
    assert cooled.json()["detail"]["code"] == "resend_cooldown"
    assert int(cooled.headers["retry-after"]) >= 1

    invalid = client.post("/api/circle/verify-email", json={"token": "A" * 43})
    assert invalid.status_code == 400
    assert invalid.json()["detail"]["code"] == "invalid_token"

    verified = client.post("/api/circle/verify-email", json={"token": token})
    assert verified.status_code == 200
    assert verified.json()["verified"] is True
    assert verified.json()["already_verified"] is False
    assert verified.json()["member_name"] == "Sita Devi"

    # Re-opening the link is idempotent.
    replay = client.post("/api/circle/verify-email", json={"token": token})
    assert replay.status_code == 200
    assert replay.json()["already_verified"] is True

    # A verified member cannot be sent another verification email.
    again = _send(client, user_token, member_id)
    assert again.status_code == 400
    assert again.json()["detail"]["code"] == "already_verified"


def test_circle_expired_token_is_rejected(client, user_token, configured_email):
    member_id = _add_member(client, user_token, "expired@example.com")
    assert _send(client, user_token, member_id).status_code == 200
    token = extract_token(configured_email.sent[-1], "/verify-circle-email")

    with SessionLocal() as db:
        member = db.scalar(select(CircleMember).where(CircleMember.id == member_id))
        assert member is not None
        member.email_verification_expires_at = utcnow() - timedelta(minutes=1)
        db.commit()

    expired = client.post("/api/circle/verify-email", json={"token": token})
    assert expired.status_code == 400
    assert expired.json()["detail"]["code"] == "token_expired"
    assert token not in expired.text


def test_circle_send_unconfigured_returns_503_without_persisting_token(
    client, user_token, configured_email
):
    member_id = _add_member(client, user_token, "offline@example.com")
    settings.email_provider = "none"

    response = _send(client, user_token, member_id)
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "email_delivery_not_configured"
    assert configured_email.sent == []

    with SessionLocal() as db:
        member = db.scalar(select(CircleMember).where(CircleMember.id == member_id))
        assert member is not None
        assert member.email_verification_token_hash is None
        assert member.email_verification_sent_at is None


def test_circle_failed_send_returns_502_and_does_not_consume_cooldown(
    client, user_token, configured_email
):
    member_id = _add_member(client, user_token, "flaky@example.com")
    configured_email.fail = EmailDeliveryError("provider down", kind="unreachable")

    failed = _send(client, user_token, member_id)
    assert failed.status_code == 502
    assert failed.json()["detail"]["code"] == "email_delivery_failed"

    # No cooldown was consumed, so the next attempt succeeds.
    configured_email.fail = None
    retried = _send(client, user_token, member_id)
    assert retried.status_code == 200
    assert len(configured_email.sent) == 1


def test_circle_send_rejects_member_without_email(client, user_token, configured_email):
    created = client.post(
        "/api/circle/members",
        json={"name": "No Email", "relation": "Friend"},
        headers=_auth(user_token),
    )
    assert created.status_code == 201
    response = _send(client, user_token, created.json()["id"])
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "email_missing"
    assert configured_email.sent == []
