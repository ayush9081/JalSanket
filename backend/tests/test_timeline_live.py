"""Timeline composition: live SACHET alerts, Open-Meteo updates and real DB events.

Upstream calls are mocked; seeded sample_prototype rows must never appear.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from urllib.error import URLError

import pytest

from app.database import SessionLocal
from app.models.timeline import TimelineEvent
from app.services import live_alerts_service, weather_service

IST = timezone(timedelta(hours=5, minutes=30))


def _sachet_time(moment: datetime) -> str:
    return moment.astimezone(IST).strftime("%a %b %d %H:%M:%S IST %Y")


@pytest.fixture(autouse=True)
def _clear_live_caches():
    live_alerts_service.clear_caches()
    weather_service.clear_caches()
    yield
    live_alerts_service.clear_caches()
    weather_service.clear_caches()


def _sachet_payload() -> list[dict]:
    now = datetime.now(timezone.utc)
    issued = _sachet_time(now - timedelta(hours=1))
    expires = _sachet_time(now + timedelta(hours=8))
    return [
        {
            "identifier": 2001,
            "severity": "HIGH",
            "disaster_type": "Heavy Rain",
            "area_description": "Patna district of Bihar",
            "warning_message": "Heavy rain likely over Patna district in the next 24 hours.",
            "alert_source": "India Meteorological Department",
            "effective_start_time": issued,
            "effective_end_time": expires,
            "centroid": "85.1376,25.5941",
            "area_covered": "3202.5",
            "actual_lang": "en",
        },
        {
            "identifier": 2002,
            "severity": "MEDIUM",
            "disaster_type": "Flood",
            "area_description": "Mumbai, Maharashtra",
            "warning_message": "Waterlogging possible in low-lying areas.",
            "alert_source": "Maharashtra SDMA",
            "effective_start_time": issued,
            "effective_end_time": expires,
            "centroid": "72.8777,19.0760",
            "area_covered": "603.4",
            "actual_lang": "en",
        },
    ]


def _snapshot(lat: float, lng: float, *, rain_last: float, rain_next: float) -> dict:
    return {
        "data_source": "live_open_meteo",
        "fetched_at": "2027-01-01T04:30:00+00:00",
        "current": {
            "condition_label": "Light rain",
            "temperature_c": 22.5,
        },
        "rainfall": {
            "last_24h_mm": rain_last,
            "next_24h_mm": rain_next,
            "max_probability_next_24h_pct": 70,
        },
    }


def _fake_weather(lat: float, lng: float, *, force_refresh: bool = False):
    meta = {"hit": False, "ttl_seconds": 600}
    if abs(lat - 25.5941) < 0.01 and abs(lng - 85.1376) < 0.01:
        return _snapshot(lat, lng, rain_last=52.0, rain_next=10.0), meta
    if abs(lat - 19.0760) < 0.01 and abs(lng - 72.8777) < 0.01:
        return _snapshot(lat, lng, rain_last=4.0, rain_next=18.0), meta
    return {
        "data_source": "fallback_estimate",
        "fetched_at": "2027-01-01T04:30:00+00:00",
        "current": {},
        "rainfall": {"last_24h_mm": 0.0, "next_24h_mm": 0.0},
    }, {"hit": False, "ttl_seconds": 60}


def _add_timeline_row(**kwargs) -> None:
    defaults = {
        "event_type": "risk_change",
        "title": "Backend event",
        "details": "Real backend event.",
        "source_label": "system_generated",
        "area_name": "Patna",
        "timestamp": datetime.now(timezone.utc),
    }
    defaults.update(kwargs)
    with SessionLocal() as db:
        db.add(TimelineEvent(**defaults))
        db.commit()


def _create_report(client, headers: dict[str, str]) -> None:
    response = client.post(
        "/api/reports",
        headers=headers,
        json={
            "title": "Waterlogged underpass",
            "category": "blocked_route",
            "severity": "high",
            "description": "Water is above the kerb near the underpass.",
            "lat": 25.5925,
            "lng": 85.16,
            "area_name": "Kankarbagh, Patna",
        },
    )
    assert response.status_code == 201


def test_timeline_requires_authentication(client):
    assert client.get("/api/timeline").status_code == 401


def test_timeline_merges_live_sources_and_hides_sample_rows(
    client, user_token, monkeypatch
):
    monkeypatch.setattr(
        live_alerts_service, "_http_get_json", lambda url, timeout: _sachet_payload()
    )
    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", _fake_weather)
    headers = {"Authorization": f"Bearer {user_token}"}

    _add_timeline_row(
        event_type="alert",
        title="Sample alert: seeded prototype row",
        source_label="sample_prototype",
        area_name="Patna",
        timestamp=datetime.now(timezone.utc) + timedelta(minutes=5),
    )
    _add_timeline_row(
        event_type="risk_change",
        title="Risk level changed for Patna",
        details="Risk moved from Moderate to Elevated.",
        source_label="system_generated",
        area_name="Patna",
    )
    _create_report(client, headers)

    response = client.get("/api/timeline", headers=headers)
    assert response.status_code == 200
    items = response.json()
    assert items

    # Seeded sample rows are hidden; live and real events are present.
    assert all("Sample" not in item["title"] for item in items)
    assert all(item["source_label"] != "sample_prototype" for item in items)
    assert len({item["id"] for item in items}) == len(items)
    timestamps = [item["timestamp"] for item in items]
    assert timestamps == sorted(timestamps, reverse=True)

    by_source: dict[str, list[dict]] = {}
    for item in items:
        by_source.setdefault(item["source_label"], []).append(item)

    assert len(by_source["ndma_sachet"]) == 2
    assert len(by_source["open_meteo_weather"]) == 2
    assert len(by_source["user_submitted"]) == 1
    assert len(by_source["system_generated"]) == 1

    patna_alert = next(
        item for item in by_source["ndma_sachet"] if item["area_name"] == "Patna district of Bihar"
    )
    assert patna_alert["event_type"] == "alert"
    assert patna_alert["title"] == "Heavy Rain — Patna district of Bihar"
    assert "India Meteorological Department" in patna_alert["details"]
    assert "Heavy rain likely" in patna_alert["details"]
    assert "Valid until" in patna_alert["details"]

    patna_weather = next(
        item for item in by_source["open_meteo_weather"] if item["area_name"] == "Patna, Bihar"
    )
    assert patna_weather["event_type"] == "rainfall"
    assert patna_weather["title"] == "Rainfall update — Patna, Bihar"
    assert "Rainfall last 24 h 52.0 mm; next 24 h 10.0 mm" in patna_weather["details"]
    assert patna_weather["timestamp"] == "2027-01-01T04:30:00+00:00"

    report_event = by_source["user_submitted"][0]
    assert report_event["event_type"] == "report"
    assert report_event["area_name"] == "Kankarbagh, Patna"


def test_timeline_filters_by_type_and_area(client, user_token, monkeypatch):
    monkeypatch.setattr(
        live_alerts_service, "_http_get_json", lambda url, timeout: _sachet_payload()
    )
    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", _fake_weather)
    headers = {"Authorization": f"Bearer {user_token}"}
    _add_timeline_row(
        event_type="risk_change",
        title="Risk level changed for Patna",
        source_label="system_generated",
    )
    _create_report(client, headers)

    alerts = client.get(
        "/api/timeline", params={"event_type": "alert"}, headers=headers
    ).json()
    assert len(alerts) == 2
    assert {item["event_type"] for item in alerts} == {"alert"}
    assert {item["source_label"] for item in alerts} == {"ndma_sachet"}

    rainfall = client.get(
        "/api/timeline", params={"event_type": "rainfall"}, headers=headers
    ).json()
    assert len(rainfall) == 2
    assert {item["event_type"] for item in rainfall} == {"rainfall"}
    assert {item["source_label"] for item in rainfall} == {"open_meteo_weather"}

    patna = client.get(
        "/api/timeline", params={"area": "Patna"}, headers=headers
    ).json()
    assert patna
    assert all("Patna" in (item["area_name"] or "") for item in patna)
    assert all("Mumbai" not in (item["area_name"] or "") for item in patna)
    assert {item["source_label"] for item in patna} == {
        "ndma_sachet",
        "open_meteo_weather",
        "user_submitted",
        "system_generated",
    }

    reports = client.get(
        "/api/timeline", params={"event_type": "report"}, headers=headers
    ).json()
    assert len(reports) == 1
    assert reports[0]["source_label"] == "user_submitted"


def test_timeline_db_only_filter_never_calls_upstreams(client, user_token, monkeypatch):
    headers = {"Authorization": f"Bearer {user_token}"}
    _create_report(client, headers)

    def _fail(*args, **kwargs):
        raise AssertionError("upstream should not be called for report-only filter")

    monkeypatch.setattr(live_alerts_service, "get_live_alerts", _fail)
    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", _fail)

    response = client.get(
        "/api/timeline", params={"event_type": "report"}, headers=headers
    )
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_timeline_returns_no_invented_items_when_sources_unavailable(
    client, user_token, monkeypatch
):
    def _fail_sachet(url, timeout):
        raise URLError("offline")

    def _fallback_weather(lat, lng, *, force_refresh=False):
        return {
            "data_source": "fallback_estimate",
            "fetched_at": "2027-01-01T04:30:00+00:00",
            "current": {},
            "rainfall": {"last_24h_mm": 0.0, "next_24h_mm": 0.0},
        }, {"hit": False, "ttl_seconds": 60}

    monkeypatch.setattr(live_alerts_service, "_http_get_json", _fail_sachet)
    monkeypatch.setattr(
        weather_service, "fetch_weather_with_meta", _fallback_weather
    )
    headers = {"Authorization": f"Bearer {user_token}"}

    response = client.get("/api/timeline", headers=headers)
    assert response.status_code == 200
    assert response.json() == []
