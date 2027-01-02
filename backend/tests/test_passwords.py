"""argon2id password hashing, legacy bcrypt verification and transparent upgrade."""

from __future__ import annotations

import bcrypt
import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models.user import User
from app.utils.security import (
    hash_password,
    needs_rehash,
    verify_password,
    verify_password_or_dummy,
)


def test_hash_password_uses_argon2id_with_unique_salts():
    first = hash_password("CorrectHorse1")
    second = hash_password("CorrectHorse1")

    assert first.startswith("$argon2id$")
    assert second.startswith("$argon2id$")
    assert first != second  # random per-hash salt
    assert "CorrectHorse1" not in first
    assert verify_password("CorrectHorse1", first) is True
    assert verify_password("CorrectHorse1", second) is True
    assert verify_password("WrongHorse1", first) is False
    assert needs_rehash(first) is False


def test_empty_and_malformed_inputs_fail_closed():
    assert verify_password("anything", "") is False
    assert verify_password("anything", "not-a-hash") is False
    assert verify_password("", hash_password("SomePass1")) is False
    assert needs_rehash("not-a-hash") is True
    with pytest.raises(ValueError):
        hash_password("")


def test_legacy_bcrypt_hash_still_verifies_and_is_flagged_for_upgrade():
    legacy = bcrypt.hashpw(b"LegacyPass123", bcrypt.gensalt(rounds=4)).decode("utf-8")

    assert legacy.startswith("$2")
    assert needs_rehash(legacy) is True
    assert verify_password("LegacyPass123", legacy) is True
    assert verify_password("WrongPass123", legacy) is False
    # Malformed bcrypt-looking values fail closed rather than raising.
    assert verify_password("LegacyPass123", "$2b$12$short") is False


def test_dummy_verification_returns_false_for_unknown_account():
    assert verify_password_or_dummy("anything", None) is False


def test_login_upgrades_legacy_bcrypt_hash_to_argon2id(client):
    legacy_hash = bcrypt.hashpw(b"LegacyPass123", bcrypt.gensalt(rounds=4)).decode("utf-8")
    with SessionLocal() as db:
        user = User(
            name="Legacy User",
            email="legacy@example.com",
            password_hash=legacy_hash,
            role="user",
            preferred_language="en",
            email_verified=True,
        )
        db.add(user)
        db.commit()
        user_id = user.id

    wrong = client.post(
        "/api/auth/login",
        json={"email": "legacy@example.com", "password": "NotThePass1"},
    )
    assert wrong.status_code == 401

    response = client.post(
        "/api/auth/login",
        json={"email": "legacy@example.com", "password": "LegacyPass123"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["email"] == "legacy@example.com"
    assert "password_hash" not in body["user"]
    assert "$argon2" not in response.text
    assert "$2b$" not in response.text

    with SessionLocal() as db:
        stored = db.scalar(select(User).where(User.id == user_id))
        assert stored is not None
        assert stored.password_hash.startswith("$argon2id$")
        assert stored.password_hash != legacy_hash

    # The upgraded hash keeps accepting the same password.
    again = client.post(
        "/api/auth/login",
        json={"email": "legacy@example.com", "password": "LegacyPass123"},
    )
    assert again.status_code == 200


def test_unknown_email_login_matches_invalid_credentials_shape(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "Whatever1"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password."
    assert response.headers.get("www-authenticate") == "Bearer"


def test_register_stores_argon2id_hash_and_never_returns_it(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "New Person",
            "email": "new.person@example.com",
            "phone": "9876543210",
            "password": "StrongPass1",
            "preferred_language": "en",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["role"] == "user"
    assert "password_hash" not in body["user"]
    assert "StrongPass1" not in response.text
    assert "$argon2" not in response.text

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "new.person@example.com"))
        assert user is not None
        assert user.password_hash.startswith("$argon2id$")
        assert verify_password("StrongPass1", user.password_hash) is True

    me = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me.status_code == 200
    assert "password_hash" not in me.text
