"""Server-side rate limiting: clean 429s, Retry-After, per-token scoping."""

from __future__ import annotations

from app.config import settings
from app.services.rate_limit import reset_rate_limiter

REGISTER_PAYLOAD = {
    "name": "Rate User",
    "email": "rate.user@example.com",
    "phone": None,
    "password": "StrongPass1",
    "preferred_language": "en",
}


def _assert_rate_limited(response, *, max_retry: int | None = None):
    assert response.status_code == 429
    detail = response.json()["detail"]
    assert detail["code"] == "rate_limited"
    assert isinstance(detail["message"], str) and detail["message"]
    assert detail["retry_after_seconds"] >= 1
    assert int(response.headers["retry-after"]) >= 1
    assert response.headers["content-type"].startswith("application/json")
    if max_retry is not None:
        assert detail["retry_after_seconds"] <= max_retry
    # Never leak internals or stack traces.
    assert "traceback" not in response.text.lower()


def test_login_is_rate_limited_per_ip(client):
    settings.rate_limit_login_per_minute = 3
    for _ in range(3):
        response = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPass1"},
        )
        assert response.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPass1"},
    )
    _assert_rate_limited(blocked, max_retry=60)

    # The clean 429 is still a normal API error shape (detail dict with code).
    reset_rate_limiter()
    allowed = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPass1"},
    )
    assert allowed.status_code == 401


def test_auth_rate_limits_ignore_client_supplied_bearer_headers(client):
    # Rotating an arbitrary Authorization header must not create a fresh
    # rate-limit bucket for unauthenticated auth endpoints.
    settings.rate_limit_login_per_minute = 2
    for index in range(2):
        response = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPass1"},
            headers={"Authorization": f"Bearer junk-{index}"},
        )
        assert response.status_code == 401
    blocked = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPass1"},
        headers={"Authorization": "Bearer junk-final"},
    )
    _assert_rate_limited(blocked)

    reset_rate_limiter()
    settings.rate_limit_verify_email_otp_per_minute = 2
    payload = {"email": "nobody@example.com", "otp": "000000"}
    for index in range(2):
        response = client.post(
            "/api/auth/verify-email-otp",
            json=payload,
            headers={"Authorization": f"Bearer junk-otp-{index}"},
        )
        assert response.status_code == 400
    blocked_otp = client.post(
        "/api/auth/verify-email-otp",
        json=payload,
        headers={"Authorization": "Bearer junk-otp-final"},
    )
    _assert_rate_limited(blocked_otp)


def test_register_is_rate_limited(client):
    settings.rate_limit_register_per_minute = 2
    first = client.post("/api/auth/register", json=REGISTER_PAYLOAD)
    second = client.post(
        "/api/auth/register",
        json={**REGISTER_PAYLOAD, "email": "rate.user2@example.com"},
    )
    assert first.status_code == 201
    assert second.status_code == 201

    blocked = client.post(
        "/api/auth/register",
        json={**REGISTER_PAYLOAD, "email": "rate.user3@example.com"},
    )
    _assert_rate_limited(blocked)


def test_verify_and_resend_have_separate_limits(client):
    settings.rate_limit_verify_email_otp_per_minute = 2
    payload = {"email": "nobody@example.com", "otp": "000000"}
    for _ in range(2):
        response = client.post("/api/auth/verify-email-otp", json=payload)
        assert response.status_code == 400
    _assert_rate_limited(client.post("/api/auth/verify-email-otp", json=payload))

    # A different bucket (resend) is unaffected by the verify-otp limit.
    settings.rate_limit_resend_verification_per_minute = 2
    reset_rate_limiter()
    for _ in range(2):
        # Unauthenticated resends are rejected by auth (401), but still counted.
        response = client.post("/api/auth/resend-verification")
        assert response.status_code == 401
    _assert_rate_limited(client.post("/api/auth/resend-verification"))

def test_write_routes_are_limited_per_bearer_token(client, user_token, other_user_token):
    settings.rate_limit_write_per_minute = 2
    body = {
        "need_type": "water",
        "severity": "moderate",
        "people_count": 2,
        "area_name": "Patna",
        "details": "Need drinking water nearby.",
    }
    alice = {"Authorization": f"Bearer {user_token}"}
    bob = {"Authorization": f"Bearer {other_user_token}"}

    for _ in range(2):
        created = client.post("/api/help-requests", json=body, headers=alice)
        assert created.status_code == 201
    blocked = client.post("/api/help-requests", json=body, headers=alice)
    _assert_rate_limited(blocked)

    # Another signed-in account behind the same IP keeps its own write budget.
    other = client.post("/api/help-requests", json=body, headers=bob)
    assert other.status_code == 201

    # Anonymous writes share the IP-scoped bucket and require authentication.
    anon = client.patch("/api/auth/me/language", json={"preferred_language": "hi"})
    assert anon.status_code == 401


def test_sensitive_routes_use_tighter_limits(client, user_token):
    settings.rate_limit_sensitive_per_minute = 1
    headers = {"Authorization": f"Bearer {user_token}"}
    # A malformed route request still counts toward the routes:find bucket.
    first = client.post("/api/routes/find", json={}, headers=headers)
    assert first.status_code == 422
    second = client.post("/api/routes/find", json={}, headers=headers)
    _assert_rate_limited(second)


def test_default_read_limit_throttles_flooding(client, user_token):
    settings.rate_limit_default_per_minute = 3
    headers = {"Authorization": f"Bearer {user_token}"}
    # Report-only timeline filter reads the database without touching live feeds.
    for _ in range(3):
        response = client.get(
            "/api/timeline", params={"event_type": "report"}, headers=headers
        )
        assert response.status_code == 200
    _assert_rate_limited(
        client.get("/api/timeline", params={"event_type": "report"}, headers=headers)
    )


def test_rate_limiting_can_be_disabled(client):
    settings.rate_limit_enabled = False
    settings.rate_limit_login_per_minute = 1
    for _ in range(5):
        response = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPass1"},
        )
        assert response.status_code == 401
