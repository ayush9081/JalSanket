"""Live All-India alerts: NDMA SACHET feed, caching, fallback and dispatch previews.

All upstream network calls are mocked, so these tests never touch SACHET or
Open-Meteo and never read the real local database.
"""

from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from urllib.error import URLError

import pytest
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models.user import User
from app.services import live_alerts_service, weather_service

IST = timezone(timedelta(hours=5, minutes=30))


def _sachet_time(moment: datetime) -> str:
    return moment.astimezone(IST).strftime("%a %b %d %H:%M:%S IST %Y")


def _sample_sachet_payload() -> list[dict]:
    now = datetime.now(timezone.utc)
    later = _sachet_time(now + timedelta(hours=12))
    earlier = _sachet_time(now - timedelta(hours=6))
    expired_start = _sachet_time(now - timedelta(hours=8))
    expired_end = _sachet_time(now - timedelta(hours=1))
    return [
        {
            "identifier": 1001,
            "severity": "HIGH",
            "severity_color": "red",
            "severity_level": "Likely",
            "disaster_type": "Heavy Rain",
            "area_description": "Patna district of Bihar",
            "warning_message": "Heavy rain likely over Patna district in the next 24 hours.",
            "alert_source": "India Meteorological Department",
            "effective_start_time": earlier,
            "effective_end_time": later,
            "centroid": "85.1376,25.5941",
            "area_covered": "3202.5",
            "actual_lang": "en",
        },
        {
            "identifier": 1002,
            "severity": "MEDIUM",
            "severity_color": "orange",
            "disaster_type": "Flood",
            "area_description": "Mumbai, Maharashtra",
            "warning_message": "Waterlogging and localised flooding possible in low-lying areas.",
            "alert_source": "Maharashtra SDMA",
            "effective_start_time": earlier,
            "effective_end_time": later,
            "centroid": "72.8777,19.0760",
            "area_covered": "603.4",
            "actual_lang": "en",
        },
        {
            "identifier": 1003,
            "severity": "LOW",
            "severity_color": "yellow",
            "disaster_type": "Dense Fog",
            "area_description": "6 districts of Uttarakhand",
            "warning_message": "Dense fog likely in isolated places.",
            "alert_source": "Uttarakhand SDMA",
            "effective_start_time": earlier,
            "effective_end_time": later,
            "centroid": "79.0585,30.5061",
            "area_covered": "25616.06",
            "actual_lang": "hi",
        },
        {
            "identifier": 1004,
            "severity": "HIGH",
            "severity_color": "red",
            "disaster_type": "Avalanche",
            "area_description": "Kargil district of Ladakh",
            "warning_message": "Avalanche with high danger level likely above 2800 metres.",
            "alert_source": "DGRE Chandigarh",
            "effective_start_time": earlier,
            "effective_end_time": later,
            "centroid": "76.4469,33.8686",
            "area_covered": "13918.08",
            "actual_lang": "en",
        },
        {
            "identifier": 1005,
            "severity": "HIGH",
            "severity_color": "red",
            "disaster_type": "Flood",
            "area_description": "Expired district",
            "warning_message": "This alert has already expired.",
            "alert_source": "Test SDMA",
            "effective_start_time": expired_start,
            "effective_end_time": expired_end,
            "area_covered": "10",
        },
        {"identifier": 1006, "severity": "LOW"},
        "malformed-row",
    ]


@pytest.fixture(autouse=True)
def _clear_live_caches():
    live_alerts_service.clear_caches()
    weather_service.clear_caches()
    yield
    live_alerts_service.clear_caches()
    weather_service.clear_caches()


def _set_user_phone(email: str, phone: str) -> None:
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        user.phone = phone
        db.commit()


def _fake_weather(lat: float, lng: float, *, force_refresh: bool = False):
    is_patna = abs(lat - 25.5941) < 0.01 and abs(lng - 85.1376) < 0.01
    snapshot = {
        "data_source": "live_open_meteo",
        "fetched_at": "2027-01-01T04:00:00+00:00",
        "rainfall": {
            "last_24h_mm": 52.0 if is_patna else 0.0,
            "next_24h_mm": 10.0 if is_patna else 0.0,
            "peak_hourly_next_24h_mm": 4.0 if is_patna else 0.0,
        },
    }
    return snapshot, {"hit": False, "ttl_seconds": 600}


def test_live_alerts_require_authenticated_verified_user(client):
    response = client.get("/api/alerts/live")
    assert response.status_code == 401


def test_live_sachet_feed_parses_filters_sorts_and_caches(client, user_token, monkeypatch):
    calls: list[str] = []

    def fake_get(url: str, timeout: float):
        calls.append(url)
        return _sample_sachet_payload()

    monkeypatch.setattr(live_alerts_service, "_http_get_json", fake_get)
    headers = {"Authorization": f"Bearer {user_token}"}

    response = client.get("/api/alerts/live", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_sachet_ndma"
    assert body["source_name"] == "NDMA SACHET"
    assert body["source_label"] == "ndma_sachet"
    assert body["source_url"] == settings.sachet_feed_url
    assert body["is_live"] is True
    assert body["is_fallback"] is False
    assert body["fallback_reason"] is None
    assert body["cache"] == {"hit": False, "ttl_seconds": 900, "stale": False}
    assert body["count"] == 4
    assert len(calls) == 1

    alerts = body["alerts"]
    assert [alert["ref"] for alert in alerts] == [
        "sachet:1001",
        "sachet:1004",
        "sachet:1002",
        "sachet:1003",
    ]
    assert all(alert["is_live"] is True and alert["is_simulated"] is False for alert in alerts)
    patna = alerts[0]
    assert patna["severity"] == "high"
    assert patna["alert_type"] == "rainfall"
    assert patna["area_name"] == "Patna district of Bihar"
    assert patna["alert_source"] == "India Meteorological Department"
    assert patna["source_url"].endswith("identifier=1001")
    assert patna["issued_at"] == "2027-12-31T18:00:00+00:00" or patna["issued_at"].endswith("+00:00")
    assert patna["expires_at"] is not None
    assert patna["area_covered_km2"] == 3202.5
    assert patna["lat"] == pytest.approx(25.5941, abs=1e-4)
    assert patna["lng"] == pytest.approx(85.1376, abs=1e-4)
    assert "Sample alert" not in patna["title"]
    # Expired alert (1005) and malformed rows are excluded.
    assert all("1005" not in alert["ref"] for alert in alerts)
    assert all(alert["ref"] not in {"sachet:1006"} for alert in alerts)
    # Types are mapped for non-rainfall hazards too.
    by_ref = {alert["ref"]: alert for alert in alerts}
    assert by_ref["sachet:1004"]["alert_type"] == "geological"
    assert by_ref["sachet:1002"]["severity"] == "moderate"
    assert by_ref["sachet:1002"]["alert_type"] == "flood"
    assert by_ref["sachet:1003"]["severity"] == "low"
    assert by_ref["sachet:1003"]["alert_type"] == "weather"
    assert by_ref["sachet:1003"]["language"] == "hi"

    # Second call hits the in-process cache.
    second = client.get("/api/alerts/live", headers=headers)
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["cache"]["hit"] is True
    assert second_body["cache"]["stale"] is False
    assert len(second_body["alerts"]) == 4
    assert len(calls) == 1

    # Severity filter.
    high = client.get(
        "/api/alerts/live", params={"severity": "high"}, headers=headers
    ).json()
    assert high["count"] == 2
    assert {alert["ref"] for alert in high["alerts"]} == {"sachet:1001", "sachet:1004"}
    assert all(alert["severity"] == "high" for alert in high["alerts"])

    moderate = client.get(
        "/api/alerts/live", params={"severity": "moderate"}, headers=headers
    ).json()
    assert [alert["ref"] for alert in moderate["alerts"]] == ["sachet:1002"]

    # Location/keyword filters match area, source and message tokens.
    by_state = client.get(
        "/api/alerts/live", params={"q": "Bihar"}, headers=headers
    ).json()
    assert [alert["ref"] for alert in by_state["alerts"]] == ["sachet:1001"]
    by_state_and_token = client.get(
        "/api/alerts/live", params={"q": "patna bihar"}, headers=headers
    ).json()
    assert [alert["ref"] for alert in by_state_and_token["alerts"]] == ["sachet:1001"]
    by_source = client.get(
        "/api/alerts/live", params={"q": "DGRE Chandigarh"}, headers=headers
    ).json()
    assert [alert["ref"] for alert in by_source["alerts"]] == ["sachet:1004"]
    none_match = client.get(
        "/api/alerts/live", params={"q": "Kerala"}, headers=headers
    ).json()
    assert none_match["count"] == 0
    assert none_match["alerts"] == []
    # Filter requests still use the cached snapshot.
    assert len(calls) == 1


def test_live_sachet_stale_snapshot_when_feed_fails(client, user_token, monkeypatch):
    monkeypatch.setattr(
        live_alerts_service, "_http_get_json", lambda url, timeout: _sample_sachet_payload()
    )
    headers = {"Authorization": f"Bearer {user_token}"}
    first = client.get("/api/alerts/live", headers=headers)
    assert first.status_code == 200
    assert first.json()["cache"]["stale"] is False

    def fail(url: str, timeout: float):
        raise URLError("offline")

    monkeypatch.setattr(live_alerts_service, "_http_get_json", fail)
    # Age the cache past its TTL but inside the stale window.
    live_alerts_service._SACHET_CACHE["monotonic"] = time.monotonic() - 2000

    response = client.get("/api/alerts/live", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_sachet_ndma"
    assert body["is_live"] is True
    assert body["cache"]["hit"] is True
    assert body["cache"]["stale"] is True
    assert "cached" in body["fallback_reason"].lower()
    assert body["count"] == 4


def test_live_sachet_failure_falls_back_to_live_open_meteo(client, user_token, monkeypatch):
    def fail(url: str, timeout: float):
        raise URLError("offline")

    monkeypatch.setattr(live_alerts_service, "_http_get_json", fail)
    monkeypatch.setattr(live_alerts_service, "fetch_weather_with_meta", _fake_weather)
    headers = {"Authorization": f"Bearer {user_token}"}

    response = client.get("/api/alerts/live", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_open_meteo_rainfall"
    assert body["source_name"] == "Open-Meteo (rainfall signals)"
    assert body["source_label"] == "open_meteo_rainfall"
    assert body["source_url"] == "https://open-meteo.com/"
    assert body["is_live"] is True
    assert body["is_fallback"] is True
    assert "SACHET" in body["fallback_reason"]
    assert body["count"] == 1
    alert = body["alerts"][0]
    assert alert["ref"] == "openmeteo:patna"
    assert alert["severity"] == "high"
    assert alert["alert_type"] == "rainfall"
    assert alert["area_name"] == "Patna, Bihar"
    assert "not an official weather warning" in alert["message"]
    assert alert["issued_at"] == "2027-01-01T04:00:00+00:00"
    assert alert["expires_at"] is not None

    filtered = client.get(
        "/api/alerts/live", params={"q": "Patna"}, headers=headers
    ).json()
    assert filtered["count"] == 1
    assert filtered["data_source"] == "live_open_meteo_rainfall"


def test_live_alerts_unavailable_when_both_sources_fail(client, user_token, monkeypatch):
    def fail(url: str, timeout: float):
        raise URLError("offline")

    def fallback_weather(lat: float, lng: float, *, force_refresh: bool = False):
        return (
            {
                "data_source": "fallback_estimate",
                "fetched_at": "2027-01-01T04:00:00+00:00",
                "rainfall": {"last_24h_mm": 22.0, "next_24h_mm": 24.0},
            },
            {"hit": False},
        )

    monkeypatch.setattr(live_alerts_service, "_http_get_json", fail)
    monkeypatch.setattr(live_alerts_service, "fetch_weather_with_meta", fallback_weather)
    headers = {"Authorization": f"Bearer {user_token}"}

    response = client.get("/api/alerts/live", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "unavailable"
    assert body["is_live"] is False
    assert body["is_fallback"] is True
    assert body["alerts"] == []
    assert body["count"] == 0
    assert "SACHET" in body["fallback_reason"]
    assert "Open-Meteo" in body["fallback_reason"]


def test_live_alert_dispatch_saves_masked_preview_and_history(
    client, user_token, other_user_token, monkeypatch
):
    monkeypatch.setattr(
        live_alerts_service, "_http_get_json", lambda url, timeout: _sample_sachet_payload()
    )
    _set_user_phone("alice@example.test", "9876543210")
    alice = {"Authorization": f"Bearer {user_token}"}
    bob = {"Authorization": f"Bearer {other_user_token}"}

    feed = client.get("/api/alerts/live", headers=alice)
    assert feed.status_code == 200

    response = client.post(
        "/api/alerts/live/sachet:1001/dispatch",
        json={"channel": "sms", "include_self": True, "include_circle": False},
        headers=alice,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"] >= 1
    assert body["alert_id"] is None
    assert body["alert_ref"] == "sachet:1001"
    assert body["alert_title"] == "Heavy Rain — Patna district of Bihar"
    assert body["alert_source"] == "India Meteorological Department"
    assert body["channel"] == "sms"
    assert body["status"] == "simulated"
    assert body["recipient_count"] == 1
    assert body["recipients"] == [
        {"name": "Alice", "masked_phone": "******3210", "is_self": True}
    ]
    assert "9876543210" not in response.text
    assert body["preview_text"].startswith("[SIMULATED SMS — NOT SENT]")
    assert "Heavy Rain — Patna district of Bihar" in body["preview_text"]

    history = client.get("/api/alerts/dispatches", headers=alice)
    assert history.status_code == 200
    items = history.json()
    assert len(items) == 1
    assert items[0]["alert_ref"] == "sachet:1001"
    assert items[0]["alert_id"] is None
    assert items[0]["recipients"][0]["masked_phone"] == "******3210"

    # Saved previews are private to the account that created them.
    other_history = client.get("/api/alerts/dispatches", headers=bob)
    assert other_history.status_code == 200
    assert other_history.json() == []

    unknown = client.post(
        "/api/alerts/live/sachet:9999/dispatch",
        json={"channel": "voice_call", "include_self": True, "include_circle": False},
        headers=alice,
    )
    assert unknown.status_code == 404

    no_recipients = client.post(
        "/api/alerts/live/sachet:1001/dispatch",
        json={"channel": "sms", "include_self": True, "include_circle": False},
        headers=bob,
    )
    assert no_recipients.status_code == 422
