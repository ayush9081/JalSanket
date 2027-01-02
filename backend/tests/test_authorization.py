"""RBAC, ownership and input-safety checks on protected endpoints."""

from __future__ import annotations

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app.database import SessionLocal
from app.models.user import User
from app.utils.security import require_admin
from tests.conftest import make_user

HELP_PAYLOAD = {
    "need_type": "water",
    "severity": "moderate",
    "people_count": 2,
    "area_name": "Patna",
    "details": "Need drinking water nearby.",
}
LOCATION_PAYLOAD = {
    "label": "Home",
    "area_name": "Patna, Bihar",
    "lat": 25.5941,
    "lng": 85.1376,
    "is_primary": False,
}
MEMBER_PAYLOAD = {
    "name": "Sita Devi",
    "relation": "Mother",
    "phone": "9876543210",
    "email": "sita@example.com",
    "area_name": "Patna",
}


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_missing_invalid_and_wrong_token_type_are_rejected(client, user_token):
    assert client.get("/api/circle").status_code == 401
    assert client.get("/api/circle", headers=_auth("not.a.jwt")).status_code == 401

    from datetime import datetime, timedelta, timezone

    from jose import jwt

    from app.config import settings

    now = datetime.now(timezone.utc)
    wrong_type = jwt.encode(
        {"sub": "1", "iat": now, "exp": now + timedelta(minutes=5), "type": "refresh"},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    assert client.get("/api/circle", headers=_auth(wrong_type)).status_code == 401

    # A token signed with a different secret is rejected.
    forged = jwt.encode(
        {"sub": "1", "iat": now, "exp": now + timedelta(minutes=5), "type": "access"},
        "some-other-secret",
        algorithm="HS256",
    )
    assert client.get("/api/circle", headers=_auth(forged)).status_code == 401


def test_unverified_account_is_blocked_from_protected_modules(client):
    _uid, token = make_user(email="unverified@example.com", verified=False)
    headers = _auth(token)

    # Account-level endpoints still work so the user can verify/resend.
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    for method, path in [
        ("get", "/api/circle"),
        ("get", "/api/help-requests"),
        ("get", "/api/locations"),
        ("get", "/api/reports/my"),
        ("get", "/api/sos/status"),
        ("post", "/api/help-requests"),
    ]:
        response = getattr(client, method)(
            path, headers=headers, **({"json": HELP_PAYLOAD} if method == "post" else {})
        )
        assert response.status_code == 403, path
        if path != "/api/help-requests" or method == "get":
            assert response.json()["detail"]["code"] == "email_not_verified"


def test_ownership_isolation_for_help_requests(client, user_token, other_user_token):
    alice = _auth(user_token)
    bob = _auth(other_user_token)

    created = client.post("/api/help-requests", json=HELP_PAYLOAD, headers=alice)
    assert created.status_code == 201
    request_id = created.json()["id"]

    # Bob cannot see or change Alice's request.
    assert client.get("/api/help-requests", headers=bob).json() == []
    assert (
        client.patch(
            f"/api/help-requests/{request_id}", json={"status": "resolved"}, headers=bob
        ).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/help-requests/{request_id}", json={"status": "resolved"}, headers=alice
        ).status_code
        == 200
    )
    assert len(client.get("/api/help-requests", headers=alice).json()) == 1


def test_ownership_isolation_for_saved_locations(client, user_token, other_user_token):
    alice = _auth(user_token)
    bob = _auth(other_user_token)

    created = client.post("/api/locations", json=LOCATION_PAYLOAD, headers=alice)
    assert created.status_code == 201
    location_id = created.json()["id"]

    assert client.get("/api/locations", headers=bob).json() == []
    assert (
        client.patch(
            f"/api/locations/{location_id}", json={"label": "Hacked"}, headers=bob
        ).status_code
        == 404
    )
    assert client.delete(f"/api/locations/{location_id}", headers=bob).status_code == 404
    assert len(client.get("/api/locations", headers=alice).json()) == 1


def test_ownership_isolation_for_circle_members(client, user_token, other_user_token):
    alice = _auth(user_token)
    bob = _auth(other_user_token)

    created = client.post("/api/circle/members", json=MEMBER_PAYLOAD, headers=alice)
    assert created.status_code == 201
    member_id = created.json()["id"]

    assert client.get("/api/circle", headers=bob).json()["members"] == []
    assert (
        client.patch(
            f"/api/circle/members/{member_id}", json={"name": "Mallory"}, headers=bob
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/circle/members/{member_id}/email/send", headers=bob
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/circle/members/{member_id}", headers=bob).status_code == 404
    )

    mine = client.get("/api/circle", headers=alice).json()["members"]
    assert [member["id"] for member in mine] == [member_id]


def test_reports_are_scoped_by_owner(client, user_token, other_user_token):
    alice = _auth(user_token)
    bob = _auth(other_user_token)
    payload = {
        "title": "Waterlogged underpass",
        "category": "waterlogging",
        "severity": "moderate",
        "description": "Knee-deep water near the station underpass.",
        "lat": 25.5941,
        "lng": 85.1376,
        "area_name": "Patna",
    }
    created = client.post("/api/reports", json=payload, headers=alice)
    assert created.status_code == 201
    assert created.json()["status"] == "unverified"
    assert created.json()["data_label"] == "user_submitted"

    assert client.get("/api/reports/my", headers=bob).json() == []
    mine = client.get("/api/reports/my", headers=alice).json()
    assert len(mine) == 1 and mine[0]["id"] == created.json()["id"]


def test_registration_cannot_self_assign_admin_role(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "Sneaky User",
            "email": "sneaky@example.com",
            "password": "StrongPass1",
            "role": "admin",
            "is_admin": True,
            "preferred_language": "en",
        },
    )
    assert response.status_code == 201
    assert response.json()["user"]["role"] == "user"
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "sneaky@example.com"))
        assert user is not None and user.role == "user"


def test_require_admin_allows_only_admin_role():
    with SessionLocal() as db:
        normal = db.get(User, make_user(email="normal.admincheck@example.com")[0])
        admin = db.get(
            User, make_user(email="real.admincheck@example.com", role="admin")[0]
        )
        assert normal is not None and admin is not None
        with pytest.raises(HTTPException) as excinfo:
            require_admin(current_user=normal)
        assert excinfo.value.status_code == 403
        assert require_admin(current_user=admin) is admin


def test_sql_metacharacters_are_stored_literally_and_do_not_bypass_auth(client):
    malicious_name = "Bobby'); DROP TABLE users;--"
    registered = client.post(
        "/api/auth/register",
        json={
            "name": malicious_name,
            "email": "bobby@example.com",
            "password": "StrongPass1",
            "preferred_language": "en",
        },
    )
    assert registered.status_code == 201
    assert registered.json()["user"]["name"] == " ".join(malicious_name.split())

    # The users table is intact and the account is a normal, non-admin user.
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "bobby@example.com"))
        assert user is not None and user.role == "user"

    for email in (
        "admin@jalsanket.example' OR '1'='1",
        "admin@jalsanket.example'--",
        "' OR 1=1 --@example.com",
    ):
        response = client.post(
            "/api/auth/login", json={"email": email, "password": "anything"}
        )
        assert response.status_code in (401, 422)
        assert "access_token" not in response.text
