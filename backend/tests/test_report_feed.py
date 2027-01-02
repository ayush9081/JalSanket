"""Real community reports first; live automated risk signals only as fallback.

Seeded sample_prototype rows must never appear in report views. When the
selected area has no real user-submitted reports, the overview and the
dedicated automated-risk endpoint surface clearly labelled live weather/alert
signals without writing anything into the community reports table.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.database import SessionLocal
from app.models.report import FloodReport
from app.services import live_alerts_service, routing_service, weather_service

PATNA = (25.5941, 85.1376)
DELHI = (28.6139, 77.2090)
MUMBAI = (19.0760, 72.8777)
IST = timezone(timedelta(hours=5, minutes=30))


@pytest.fixture(autouse=True)
def _clear_live_caches():
    live_alerts_service.clear_caches()
    weather_service.clear_caches()
    yield
    live_alerts_service.clear_caches()
    weather_service.clear_caches()


def _sachet_time(moment: datetime) -> str:
    return moment.astimezone(IST).strftime("%a %b %d %H:%M:%S IST %Y")


def _sachet_payload(*, include_patna: bool = True, include_mumbai: bool = True) -> list[dict]:
    now = datetime.now(timezone.utc)
    issued = _sachet_time(now - timedelta(hours=1))
    expires = _sachet_time(now + timedelta(hours=8))
    rows: list[dict] = []
    if include_patna:
        rows.append(
            {
                "identifier": 3101,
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
            }
        )
    if include_mumbai:
        rows.append(
            {
                "identifier": 3102,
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
            }
        )
    return rows


def _snapshot(
    *,
    rain_last: float,
    rain_next: float,
    data_source: str = "live_open_meteo",
) -> dict:
    return {
        "data_source": data_source,
        "fetched_at": "2027-01-01T04:30:00+00:00",
        "timezone": "Asia/Kolkata",
        "timezone_abbreviation": "IST",
        "current": {
            "temperature_c": 26.0,
            "apparent_temperature_c": 30.0,
            "humidity_pct": 82,
            "precipitation_mm": 1.0,
            "rain_mm": 1.0,
            "wind_speed_kmh": 12.0,
            "cloud_cover_pct": 90,
            "weather_code": 63,
            "condition_key": "rain",
            "condition_label": "Moderate rain",
            "is_day": True,
            "observed_at": "2027-01-01T10:00",
        },
        "rainfall": {
            "last_24h_mm": rain_last,
            "next_24h_mm": rain_next,
            "peak_hourly_next_24h_mm": 4.0,
            "max_probability_next_24h_pct": 75,
        },
        "hourly": [],
        "daily": [],
        "fallback_reason": (
            "Open-Meteo unavailable" if data_source == "fallback_estimate" else None
        ),
    }


def _seed_sample_report(**overrides) -> int:
    defaults = {
        "user_id": None,
        "title": "Sample waterlogging near Kankarbagh bus stand",
        "category": "waterlogging",
        "severity": "moderate",
        "description": "Sample report for prototype display.",
        "lat": PATNA[0],
        "lng": PATNA[1],
        "area_name": "Kankarbagh, Patna",
        "status": "verified",
        "data_label": "sample_prototype",
    }
    defaults.update(overrides)
    with SessionLocal() as db:
        row = FloodReport(**defaults)
        db.add(row)
        db.commit()
        db.refresh(row)
        return row.id


def _submit_real_report(client, headers: dict[str, str], **overrides) -> dict:
    payload = {
        "title": "Waterlogged crossing near Gandhi Maidan",
        "category": "flooded_road",
        "severity": "high",
        "description": "Water is knee-deep across the crossing after heavy rain.",
        "lat": PATNA[0],
        "lng": PATNA[1],
        "area_name": "Gandhi Maidan, Patna",
    }
    payload.update(overrides)
    response = client.post("/api/reports", headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def _report_count() -> int:
    with SessionLocal() as db:
        return len(list(db.scalars(select(FloodReport))))


def test_overview_hides_sample_reports_and_surfaces_live_automated_risk(
    client, user_token, monkeypatch
):
    _seed_sample_report()

    def fake_weather(lat, lng, *, force_refresh=False):
        assert abs(lat - PATNA[0]) < 0.01 and abs(lng - PATNA[1]) < 0.01
        return _snapshot(rain_last=52.0, rain_next=10.0), {
            "hit": False,
            "ttl_seconds": 600,
            "age_seconds": 0.0,
            "expires_in_seconds": 600.0,
        }

    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", fake_weather)
    monkeypatch.setattr(
        live_alerts_service,
        "_http_get_json",
        lambda url, timeout: _sachet_payload(include_mumbai=False),
    )
    headers = {"Authorization": f"Bearer {user_token}"}
    before = _report_count()

    response = client.get(
        "/api/weather/overview",
        params={"lat": PATNA[0], "lng": PATNA[1], "area_name": "Patna"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["recent_reports"] == []
    assert body["reports_summary"]["total"] == 0
    assert body["reports_summary"]["active"] == 0
    signals = body["automated_risk_signals"]
    assert signals
    assert all(item["data_label"] == "automated_live_risk" for item in signals)
    assert all(item["is_live"] is True and item["is_automated"] is True for item in signals)
    assert all("Sample" not in item["title"] for item in signals)

    by_source = {item["source_label"]: item for item in signals}
    assert "open_meteo_weather" in by_source
    rainfall_signal = by_source["open_meteo_weather"]
    assert rainfall_signal["kind"] == "heavy_rain"
    assert rainfall_signal["severity"] == "high"
    assert rainfall_signal["rainfall_mm"] == 52.0
    assert rainfall_signal["rainfall_basis"] == "last_24h"
    assert rainfall_signal["risk_level"] == "high"
    assert "not a user report" in rainfall_signal["description"].lower()

    assert "ndma_sachet" in by_source
    alert_signal = by_source["ndma_sachet"]
    assert alert_signal["severity"] == "high"
    assert alert_signal["source_name"] == "India Meteorological Department"

    # Generating automated signals never writes rows into flood_reports.
    assert _report_count() == before


def test_overview_real_user_reports_take_precedence_and_are_area_scoped(
    client, user_token, monkeypatch
):
    _seed_sample_report()
    headers = {"Authorization": f"Bearer {user_token}"}
    created = _submit_real_report(client, headers)

    def fake_weather(lat, lng, *, force_refresh=False):
        if abs(lat - PATNA[0]) < 0.05 and abs(lng - PATNA[1]) < 0.05:
            return _snapshot(rain_last=52.0, rain_next=10.0), {
                "hit": False,
                "ttl_seconds": 600,
                "age_seconds": 0.0,
                "expires_in_seconds": 600.0,
            }
        return _snapshot(rain_last=20.0, rain_next=5.0), {
            "hit": False,
            "ttl_seconds": 600,
            "age_seconds": 0.0,
            "expires_in_seconds": 600.0,
        }

    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", fake_weather)
    monkeypatch.setattr(
        live_alerts_service,
        "_http_get_json",
        lambda url, timeout: _sachet_payload(include_mumbai=False),
    )

    patna = client.get(
        "/api/weather/overview",
        params={"lat": PATNA[0], "lng": PATNA[1], "area_name": "Patna"},
        headers=headers,
    ).json()
    assert [item["id"] for item in patna["recent_reports"]] == [created["id"]]
    assert patna["recent_reports"][0]["data_label"] == "user_submitted"
    assert patna["reports_summary"]["total"] == 1
    assert patna["reports_summary"]["active"] == 1
    assert patna["recent_reports"][0]["data_label"] != "sample_prototype"
    # Real reports take precedence; no automated fallback is mixed in.
    assert patna["automated_risk_signals"] == []

    delhi = client.get(
        "/api/weather/overview",
        params={"lat": DELHI[0], "lng": DELHI[1], "area_name": "New Delhi"},
        headers=headers,
    ).json()
    assert delhi["recent_reports"] == []
    assert delhi["reports_summary"]["total"] == 0
    delhi_signals = delhi["automated_risk_signals"]
    assert len(delhi_signals) == 1
    assert delhi_signals[0]["source_label"] == "open_meteo_weather"
    assert delhi_signals[0]["area_name"] == "New Delhi"
    assert delhi_signals[0]["data_label"] == "automated_live_risk"


def test_overview_returns_no_automated_signal_when_live_sources_show_no_risk(
    client, user_token, monkeypatch
):
    _seed_sample_report()
    headers = {"Authorization": f"Bearer {user_token}"}

    def fake_weather(lat, lng, *, force_refresh=False):
        return _snapshot(rain_last=2.0, rain_next=1.0), {
            "hit": False,
            "ttl_seconds": 600,
            "age_seconds": 0.0,
            "expires_in_seconds": 600.0,
        }

    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", fake_weather)
    monkeypatch.setattr(
        live_alerts_service,
        "_http_get_json",
        lambda url, timeout: _sachet_payload(include_patna=False, include_mumbai=True),
    )

    body = client.get(
        "/api/weather/overview",
        params={"lat": PATNA[0], "lng": PATNA[1], "area_name": "Patna"},
        headers=headers,
    ).json()
    assert body["recent_reports"] == []
    assert body["automated_risk_signals"] == []
    assert body["reports_summary"]["total"] == 0


def test_overview_fallback_weather_never_creates_automated_signal(
    client, user_token, monkeypatch
):
    _seed_sample_report()
    headers = {"Authorization": f"Bearer {user_token}"}

    def fake_weather(lat, lng, *, force_refresh=False):
        return _snapshot(
            rain_last=90.0, rain_next=80.0, data_source="fallback_estimate"
        ), {
            "hit": False,
            "ttl_seconds": 60,
            "age_seconds": 0.0,
            "expires_in_seconds": 60.0,
        }

    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", fake_weather)
    monkeypatch.setattr(live_alerts_service, "_http_get_json", lambda url, timeout: [])

    body = client.get(
        "/api/weather/overview",
        params={"lat": PATNA[0], "lng": PATNA[1], "area_name": "Patna"},
        headers=headers,
    ).json()
    assert body["weather"]["data_source"] == "fallback_estimate"
    assert body["automated_risk_signals"] == []


def test_reports_listing_excludes_samples_and_automated_endpoint_is_read_only(
    client, user_token, monkeypatch
):
    sample_id = _seed_sample_report()
    headers = {"Authorization": f"Bearer {user_token}"}
    created = _submit_real_report(client, headers)

    listed = client.get("/api/reports", headers=headers)
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()]
    assert created["id"] in ids
    assert sample_id not in ids
    assert all(item["data_label"] == "user_submitted" for item in listed.json())

    def fake_weather(lat, lng, *, force_refresh=False):
        return _snapshot(rain_last=40.0, rain_next=5.0), {
            "hit": False,
            "ttl_seconds": 600,
            "age_seconds": 0.0,
            "expires_in_seconds": 600.0,
        }

    monkeypatch.setattr(weather_service, "fetch_weather_with_meta", fake_weather)
    monkeypatch.setattr(live_alerts_service, "_http_get_json", lambda url, timeout: [])

    before = _report_count()
    signals = client.get(
        "/api/reports/automated-risk",
        params={"lat": PATNA[0], "lng": PATNA[1], "area_name": "Patna"},
        headers=headers,
    )
    assert signals.status_code == 200
    payload = signals.json()
    assert len(payload) == 1
    assert payload[0]["data_label"] == "automated_live_risk"
    assert payload[0]["is_live"] is True
    assert _report_count() == before

    # The original real report remains unchanged and is still the only listing.
    listed_again = client.get("/api/reports", headers=headers).json()
    assert [item["id"] for item in listed_again] == [created["id"]]
    assert listed_again[0]["title"] == created["title"]
    with SessionLocal() as db:
        sample = db.get(FloodReport, sample_id)
        assert sample is not None and sample.data_label == "sample_prototype"


def test_route_hazards_exclude_seeded_sample_reports(
    client, user_token, monkeypatch
):
    sample_id = _seed_sample_report()
    headers = {"Authorization": f"Bearer {user_token}"}
    created = _submit_real_report(client, headers)
    captured: list[list[int]] = []

    def fake_find_routes(start, destination, hazards):
        captured.append([row.id for row in hazards])
        return {
            "start": start,
            "destination": destination,
            "data_source": "fallback_estimate",
            "fallback_reason": "test stub",
            "disclaimer": "Route information is for awareness only.",
            "hazard_radius_m": 250,
            "hazards_considered": len(hazards),
            "alternatives": [],
            "recommended_index": None,
            "generated_at": datetime.now(timezone.utc),
        }

    monkeypatch.setattr(routing_service, "find_routes", fake_find_routes)
    response = client.post(
        "/api/routes/find",
        headers=headers,
        json={
            "start": {"lat": PATNA[0], "lng": PATNA[1], "label": "Patna"},
            "destination": {
                "lat": PATNA[0] + 0.02,
                "lng": PATNA[1] + 0.02,
                "label": "Kankarbagh",
            },
        },
    )
    assert response.status_code == 200, response.text
    assert captured == [[created["id"]]]
    assert sample_id not in captured[0]
