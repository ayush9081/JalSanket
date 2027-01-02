"""Admin-only user lookup and role management endpoint tests."""

from __future__ import annotations

from sqlalchemy import select

from app.database import SessionLocal
from app.models.user import User
from tests.conftest import make_user


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_admin_routes_reject_guests_and_regular_users(client, user_token):
    assert client.get("/api/admin/users").status_code == 401
    assert (
        client.patch("/api/admin/users/1/role", json={"role": "admin"}).status_code == 401
    )

    for method, path, payload in [
        ("get", "/api/admin/users", None),
        ("get", "/api/admin/users?email=alice", None),
        ("patch", "/api/admin/users/1/role", {"role": "admin"}),
    ]:
        response = getattr(client, method)(
            path,
            headers=_auth(user_token),
            **({"json": payload} if payload is not None else {}),
        )
        assert response.status_code == 403, path


def test_admin_can_search_and_list_users_by_email(client, admin_token):
    target_id, _token = make_user(email="Target.Person@example.com", name="Target Person")
    make_user(email="someone-else@example.com", name="Someone Else")

    headers = _auth(admin_token)
    found = client.get(
        "/api/admin/users", params={"email": "TARGET.PERSON@EXAMPLE.COM"}, headers=headers
    )
    assert found.status_code == 200
    body = found.json()
    assert body["total"] == 1
    assert [user["id"] for user in body["users"]] == [target_id]
    user = body["users"][0]
    assert user["email"] == "target.person@example.com"
    assert user["role"] == "user"
    assert "password_hash" not in user

    partial = client.get(
        "/api/admin/users", params={"email": "example.com"}, headers=headers
    )
    assert partial.status_code == 200
    emails = {user["email"] for user in partial.json()["users"]}
    assert {"target.person@example.com", "someone-else@example.com"} <= emails

    listed = client.get("/api/admin/users", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["total"] >= 3

    # LIKE wildcards are matched literally, not as patterns.
    wildcard = client.get(
        "/api/admin/users", params={"email": "%"}, headers=headers
    )
    assert wildcard.status_code == 200
    assert wildcard.json() == {"users": [], "total": 0}


def test_admin_can_promote_and_demote_user(client, admin_token):
    target_id, target_token = make_user(email="promote@example.com", name="Promote Me")
    headers = _auth(admin_token)

    promoted = client.patch(
        f"/api/admin/users/{target_id}/role",
        json={"role": "admin"},
        headers=headers,
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "admin"
    with SessionLocal() as db:
        target = db.scalar(select(User).where(User.id == target_id))
        assert target is not None and target.role == "admin"

    # The promoted account can use the admin endpoint with its existing token.
    assert client.get("/api/admin/users", headers=_auth(target_token)).status_code == 200

    demoted = client.patch(
        f"/api/admin/users/{target_id}/role",
        json={"role": "user"},
        headers=headers,
    )
    assert demoted.status_code == 200
    assert demoted.json()["role"] == "user"
    assert client.get("/api/admin/users", headers=_auth(target_token)).status_code == 403


def test_admin_cannot_change_own_role(client):
    admin_id, admin_token = make_user(
        email="self.admin@example.com", name="Self Admin", role="admin"
    )
    response = client.patch(
        f"/api/admin/users/{admin_id}/role",
        json={"role": "user"},
        headers=_auth(admin_token),
    )
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "cannot_change_own_role"
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.id == admin_id))
        assert admin is not None and admin.role == "admin"


def test_role_update_validates_user_id_role_and_payload(client, admin_token):
    headers = _auth(admin_token)
    missing = client.patch(
        "/api/admin/users/999999/role", json={"role": "admin"}, headers=headers
    )
    assert missing.status_code == 404
    assert missing.json()["detail"]["code"] == "user_not_found"

    target_id, _token = make_user(email="validate@example.com")
    invalid = client.patch(
        f"/api/admin/users/{target_id}/role",
        json={"role": "superadmin"},
        headers=headers,
    )
    assert invalid.status_code == 422

    missing_role = client.patch(
        f"/api/admin/users/{target_id}/role", json={}, headers=headers
    )
    assert missing_role.status_code == 422
