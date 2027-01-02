"""Shelter listing and admin status/capacity update checks."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.database import SessionLocal
from app.models.shelter import Shelter
from app.schemas.shelter import derive_shelter_status
from app.utils.seed import _seed_sample_shelters


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _make_shelter(
    *,
    name: str = "Test Relief Camp",
    capacity: int | None = 100,
    available_spots: int | None = 40,
    is_operational: bool = True,
    hours_ago: int = 120,
    data_label: str = "sample_prototype",
) -> int:
    with SessionLocal() as db:
        row = Shelter(
            name=name,
            address="Test Road, Patna (sample location)",
            lat=25.5941,
            lng=85.1376,
            contact_phone=None,
            capacity=capacity,
            available_spots=available_spots,
            is_operational=is_operational,
            data_label=data_label,
            updated_at=datetime.now(timezone.utc).replace(tzinfo=None)
            - timedelta(hours=hours_ago),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row.id


def _get_shelter(shelter_id: int) -> Shelter:
    with SessionLocal() as db:
        row = db.get(Shelter, shelter_id)
        assert row is not None
        return row


def test_list_shelters_includes_derived_status(client, user_token):
    operational_id = _make_shelter(name="Open Camp", available_spots=12)
    full_id = _make_shelter(name="Full Camp", available_spots=0)
    standby_id = _make_shelter(name="Standby Camp", is_operational=False)
    unknown_id = _make_shelter(
        name="Unknown Spaces Camp", capacity=None, available_spots=None
    )

    response = client.get("/api/shelters", headers=_auth(user_token))
    assert response.status_code == 200
    by_id = {row["id"]: row for row in response.json()}

    assert by_id[operational_id]["status"] == "operational"
    assert by_id[full_id]["status"] == "full"
    assert by_id[standby_id]["status"] == "standby"
    assert by_id[unknown_id]["status"] == "operational"

    assert derive_shelter_status(is_operational=False, available_spots=10) == "standby"
    assert derive_shelter_status(is_operational=True, available_spots=0) == "full"
    assert derive_shelter_status(is_operational=True, available_spots=None) == "operational"


def test_admin_update_status_capacity_and_timestamp(client, admin_token, user_token):
    shelter_id = _make_shelter(capacity=100, available_spots=40)
    old = _get_shelter(shelter_id).updated_at
    assert old.tzinfo is None
    old = old.replace(tzinfo=timezone.utc)

    # Full status forces available_spots to 0 and updates capacity.
    response = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"status": "full", "capacity": 120},
        headers=_auth(admin_token),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "full"
    assert body["is_operational"] is True
    assert body["available_spots"] == 0
    assert body["capacity"] == 120
    assert body["data_label"] == "sample_prototype"
    first_updated = datetime.fromisoformat(body["updated_at"])
    assert first_updated > old

    # Moving back to operational requires spaces and restarts availability.
    rejected = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"status": "operational"},
        headers=_auth(admin_token),
    )
    assert rejected.status_code == 422
    assert rejected.json()["detail"]["code"] == "shelter_operational_needs_space"
    assert _get_shelter(shelter_id).available_spots == 0
    assert _get_shelter(shelter_id).is_operational is True

    restored = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"status": "operational", "available_spots": 35},
        headers=_auth(admin_token),
    )
    assert restored.status_code == 200
    assert restored.json()["status"] == "operational"
    assert restored.json()["available_spots"] == 35
    second_updated = datetime.fromisoformat(restored.json()["updated_at"])
    assert second_updated >= first_updated

    # Standby flips operational off but keeps the capacity numbers.
    standby = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"status": "standby"},
        headers=_auth(admin_token),
    )
    assert standby.status_code == 200
    assert standby.json()["status"] == "standby"
    assert standby.json()["is_operational"] is False
    assert standby.json()["available_spots"] == 35
    assert standby.json()["capacity"] == 120
    assert datetime.fromisoformat(standby.json()["updated_at"]) >= second_updated

    # The saved state is what the normal list endpoint returns afterwards.
    listed = client.get("/api/shelters", headers=_auth(user_token)).json()
    saved = next(row for row in listed if row["id"] == shelter_id)
    assert saved["status"] == "standby"
    assert saved["is_operational"] is False
    assert saved["available_spots"] == 35
    assert saved["updated_at"] == standby.json()["updated_at"]


def test_setting_available_spaces_to_zero_marks_full_automatically(
    client, admin_token
):
    shelter_id = _make_shelter(available_spots=10)
    response = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"available_spots": 0},
        headers=_auth(admin_token),
    )
    assert response.status_code == 200
    assert response.json()["status"] == "full"
    assert response.json()["is_operational"] is True


def test_update_requires_admin_role_for_every_shelter(
    client, admin_token, user_token
):
    payload = {"status": "standby"}
    sample_id = _make_shelter(name="Demo Camp", data_label="sample_prototype")
    verified_id = _make_shelter(name="Verified Camp", data_label="verified_admin")

    # Unauthenticated callers are rejected.
    signed_out = client.patch(f"/api/shelters/{sample_id}", json=payload)
    assert signed_out.status_code == 401

    # Regular signed-in users get 403 for both sample and verified rows, and
    # the stored shelter is left unchanged.
    for shelter_id in (sample_id, verified_id):
        forbidden = client.patch(
            f"/api/shelters/{shelter_id}", json=payload, headers=_auth(user_token)
        )
        assert forbidden.status_code == 403
        assert "Admin privileges" in forbidden.json()["detail"]
        row = _get_shelter(shelter_id)
        assert row.is_operational is True
        assert row.available_spots == 40

    # Administrators can update both rows.
    for shelter_id, label in (
        (sample_id, "sample_prototype"),
        (verified_id, "verified_admin"),
    ):
        allowed = client.patch(
            f"/api/shelters/{shelter_id}", json=payload, headers=_auth(admin_token)
        )
        assert allowed.status_code == 200
        assert allowed.json()["status"] == "standby"
        assert allowed.json()["data_label"] == label


def test_update_validation_and_not_found(client, admin_token):
    shelter_id = _make_shelter(capacity=100, available_spots=40)
    headers = _auth(admin_token)

    empty = client.patch(f"/api/shelters/{shelter_id}", json={}, headers=headers)
    assert empty.status_code == 422

    negative = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"available_spots": -1},
        headers=headers,
    )
    assert negative.status_code == 422

    over_capacity = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"available_spots": 150},
        headers=headers,
    )
    assert over_capacity.status_code == 422
    assert over_capacity.json()["detail"]["code"] == "shelter_capacity_conflict"

    bad_status = client.patch(
        f"/api/shelters/{shelter_id}",
        json={"status": "closed"},
        headers=headers,
    )
    assert bad_status.status_code == 422

    # Failed updates rolled back: no partial capacity/availability changes.
    row = _get_shelter(shelter_id)
    assert row.capacity == 100
    assert row.available_spots == 40
    assert row.is_operational is True

    missing = client.patch("/api/shelters/999999", json={"status": "full"}, headers=headers)
    assert missing.status_code == 404


def test_reseeding_refreshes_demo_timestamps_without_overwriting_data():
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    with SessionLocal() as db:
        created, refreshed = _seed_sample_shelters(db)
        assert created == 18
        assert refreshed == 0
        rows = list(db.scalars(select(Shelter)))
        assert len(rows) == 18

        # Simulate the stale "Updated 5 d ago" state and a saved demo edit.
        bandra = next(row for row in rows if row.name == "Bandra Municipal School Shelter")
        bandra.available_spots = 41
        bandra.updated_at = now - timedelta(days=5)
        db.commit()

    with SessionLocal() as db:
        created, refreshed = _seed_sample_shelters(db)
        assert created == 0
        assert refreshed == 18
        rows = list(db.scalars(select(Shelter)))
        assert len(rows) == 18
        bandra = next(row for row in rows if row.name == "Bandra Municipal School Shelter")
        # Existing saved status/capacity values are preserved.
        assert bandra.available_spots == 41
        assert bandra.capacity == 150
        assert bandra.is_operational is True
        # Every sample timestamp is now recent, and the first row is just-now.
        after_seed = datetime.now(timezone.utc).replace(tzinfo=None)
        for row in rows:
            age = after_seed - row.updated_at
            assert timedelta(0) <= age < timedelta(minutes=20)
        patna = next(row for row in rows if row.name == "Kankarbagh Community Relief Centre")
        assert after_seed - patna.updated_at < timedelta(minutes=1)
