"""Honesty invariants for the live weather, river, coastal and flood-risk APIs.

Every test mocks the upstream Open-Meteo HTTP call, so no real network is used.
The assertions pin the promises the UI relies on:

* live data is only labelled live when a real fetch succeeded;
* cached responses report ``cache.hit = true``;
* upstream failures return labelled fallbacks / unavailable payloads with no
  invented river or sea-level numbers;
* inland points never receive sea-level or wave readings and never trigger a
  Marine API call;
* the Bihar district layer reports a live/fallback count that matches its rows.
"""

from __future__ import annotations

import pytest

from app.config import settings
from app.services import hydrology_service, weather_service

LIVE_WEATHER_PAYLOAD = {
    "latitude": 25.24,
    "longitude": 86.98,
    "elevation": 42.0,
    "timezone": "Asia/Kolkata",
    "timezone_abbreviation": "IST",
    "current": {
        "time": "2026-07-15T05:00",
        "temperature_2m": 30.4,
        "apparent_temperature": 36.1,
        "relative_humidity_2m": 78,
        "precipitation": 1.2,
        "rain": 1.2,
        "wind_speed_10m": 11.5,
        "cloud_cover": 88,
        "weather_code": 61,
        "is_day": 1,
    },
    "hourly": {
        "time": [f"2026-07-15T{hour:02d}:00" for hour in range(8)],
        "precipitation": [2.0] * 8,
        "rain": [1.5] * 8,
        "precipitation_probability": [60, 65, 70, 75, 80, 82, 84, 86],
        "temperature_2m": [28.0 + 0.5 * hour for hour in range(8)],
    },
    "daily": {
        "time": ["2026-07-15", "2026-07-16"],
        "weather_code": [61, 63],
        "temperature_2m_max": [32.0, 31.0],
        "temperature_2m_min": [25.0, 24.0],
        "precipitation_sum": [40.0, 55.0],
        "precipitation_probability_max": [85, 90],
        "wind_speed_10m_max": [18.0, 20.0],
    },
}

LIVE_RIVER_PAYLOAD = {
    "elevation": 36.0,
    "timezone": "Asia/Kolkata",
    "timezone_abbreviation": "IST",
    "daily": {
        "time": ["2026-07-15", "2026-07-16", "2026-07-17"],
        "river_discharge": [4200.5, 4500.0, 3900.25],
        "river_discharge_mean": [4100.0, 4400.0, 3800.0],
        "river_discharge_median": [4000.0, 4300.0, 3700.0],
        "river_discharge_max": [4800.0, 5100.0, 4200.0],
        "river_discharge_min": [3500.0, 3600.0, 3300.0],
    },
}

LIVE_MARINE_PAYLOAD = {
    "elevation": 0.0,
    "timezone": "Asia/Kolkata",
    "timezone_abbreviation": "IST",
    "current": {
        "time": "2026-07-15T05:00",
        "sea_level_height_msl": 1.42,
        "wave_height": 1.8,
        "wave_direction": 245.0,
        "wave_period": 7.6,
    },
}

BHAGALPUR = {"lat": 25.2425, "lng": 86.9842, "area_name": "Bhagalpur"}
PATNA = {"lat": 25.5941, "lng": 85.1376, "area_name": "Patna"}
MUMBAI = {"lat": 19.0760, "lng": 72.8777, "area_name": "Mumbai"}

MARINE_FIELDS = (
    "sea_level_height_msl_m",
    "wave_height_m",
    "wave_direction_deg",
    "wave_period_s",
)


@pytest.fixture(autouse=True)
def _clear_live_caches():
    weather_service.clear_caches()
    hydrology_service.clear_caches()
    yield
    weather_service.clear_caches()
    hydrology_service.clear_caches()


# ---------------------------------------------------------------------------
# Weather
# ---------------------------------------------------------------------------
def test_live_weather_reports_live_then_cache_hit(client, monkeypatch):
    calls: list[str] = []

    def fake_get(url, timeout):
        calls.append(url)
        return LIVE_WEATHER_PAYLOAD

    monkeypatch.setattr(weather_service, "_http_get_json", fake_get)

    response = client.get("/api/weather/live", params=BHAGALPUR)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_open_meteo"
    assert body["is_live"] is True
    assert body["fallback_reason"] is None
    assert body["attribution"]["name"] == "Open-Meteo"
    assert body["location"]["area_name"] == "Bhagalpur"
    assert body["location"]["is_default"] is False
    assert body["current"]["temperature_c"] == 30.4
    assert body["rainfall"]["last_24h_mm"] == 12.0
    assert body["rainfall"]["next_24h_mm"] == 4.0
    assert body["rainfall"]["max_probability_next_24h_pct"] == 86
    assert len(body["hourly"]) == 2
    assert len(body["daily"]) == 2
    assert body["elevation_m"] == 42.0
    assert body["cache"]["hit"] is False
    assert body["cache"]["ttl_seconds"] == settings.weather_cache_ttl_seconds
    assert len(calls) == 1

    second = client.get("/api/weather/live", params=BHAGALPUR).json()
    assert second["data_source"] == "live_open_meteo"
    assert second["is_live"] is True
    assert second["cache"]["hit"] is True
    assert len(calls) == 1


def test_live_weather_defaults_to_bhagalpur_without_coordinates(client, monkeypatch):
    monkeypatch.setattr(weather_service, "_http_get_json", lambda url, timeout: LIVE_WEATHER_PAYLOAD)

    body = client.get("/api/weather/live").json()
    assert body["location"]["is_default"] is True
    assert body["location"]["area_name"] == settings.live_weather_default_area_name
    assert body["location"]["lat"] == pytest.approx(settings.live_weather_default_lat)
    assert body["location"]["lng"] == pytest.approx(settings.live_weather_default_lng)
    assert body["is_live"] is True


def test_weather_upstream_failure_returns_labelled_fallback(client, monkeypatch):
    def fake_get(url, timeout):
        raise weather_service.URLError("offline")

    monkeypatch.setattr(weather_service, "_http_get_json", fake_get)

    response = client.get("/api/weather/live", params=BHAGALPUR)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "fallback_estimate"
    assert body["is_live"] is False
    assert body["fallback_reason"]
    assert body["cache"]["hit"] is False
    assert body["cache"]["ttl_seconds"] <= 60

    # /current shares the same short-lived fallback snapshot and stays honest.
    current = client.get("/api/weather/current", params=BHAGALPUR).json()
    assert current["data_source"] == "fallback_estimate"
    assert current["is_live"] is False
    assert current["fallback_reason"]
    assert current["cache"]["hit"] is True


# ---------------------------------------------------------------------------
# River discharge
# ---------------------------------------------------------------------------
def test_river_discharge_live_then_cached(client, monkeypatch):
    calls: list[str] = []

    def fake_get(url, timeout):
        calls.append(url)
        assert settings.open_meteo_flood_url in url
        return LIVE_RIVER_PAYLOAD

    monkeypatch.setattr(hydrology_service, "_http_get_json", fake_get)

    response = client.get("/api/water/river", params=BHAGALPUR)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_open_meteo_flood"
    assert body["is_live"] is True
    assert body["unit"] == "m³/s"
    assert body["today"]["date"] == "2026-07-15"
    assert body["today"]["river_discharge_m3s"] == 4200.5
    assert body["peak_discharge_m3s"] == 5100.0
    assert body["peak_date"] == "2026-07-16"
    assert len(body["daily"]) == 3
    assert "not an official gauge reading" in body["note"].lower()
    assert body["cache"]["hit"] is False
    assert len(calls) == 1

    second = client.get("/api/water/river", params=BHAGALPUR).json()
    assert second["cache"]["hit"] is True
    assert len(calls) == 1


def test_river_upstream_failure_invents_no_numbers(client, monkeypatch):
    def fake_get(url, timeout):
        raise hydrology_service.URLError("offline")

    monkeypatch.setattr(hydrology_service, "_http_get_json", fake_get)

    response = client.get("/api/water/river", params=PATNA)
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "unavailable"
    assert body["is_live"] is False
    assert body["today"] is None
    assert body["daily"] == []
    assert body["peak_discharge_m3s"] is None
    assert body["peak_date"] is None
    assert body["elevation_m"] is None
    assert body["fallback_reason"]
    assert body["cache"]["ttl_seconds"] <= 60


# ---------------------------------------------------------------------------
# Coastal / sea-level context
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("params", [PATNA, BHAGALPUR])
def test_inland_coastal_context_has_no_sea_level_numbers(client, monkeypatch, params):
    def fail_if_called(url, timeout):
        raise AssertionError("Marine API must not be called for an inland point")

    monkeypatch.setattr(hydrology_service, "_http_get_json", fail_if_called)

    response = client.get("/api/water/coastal", params=params)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "inland"
    assert body["data_source"] == "not_applicable_inland"
    assert body["is_live"] is False
    assert body["sea_level_applicable"] is False
    assert body["distance_to_coast_km"] > settings.coast_distance_threshold_km
    assert body["fallback_reason"] is None
    for field in (*MARINE_FIELDS, "observed_at"):
        assert body[field] is None, f"{field} must be null for inland points"
    assert "not applicable" in body["note"].lower()
    assert body["cache"]["hit"] is False


def test_coastal_point_outside_india_has_no_sea_level_numbers(client, monkeypatch):
    def fail_if_called(url, timeout):
        raise AssertionError("Marine API must not be called outside India coverage")

    monkeypatch.setattr(hydrology_service, "_http_get_json", fail_if_called)

    body = client.get("/api/water/coastal", params={"lat": 51.5074, "lng": -0.1278}).json()
    assert body["status"] == "outside_coverage"
    assert body["data_source"] == "outside_coverage"
    assert body["is_live"] is False
    assert body["sea_level_applicable"] is False
    assert body["distance_to_coast_km"] is None
    for field in (*MARINE_FIELDS, "observed_at"):
        assert body[field] is None


def test_coastal_live_marine_then_cached(client, monkeypatch):
    calls: list[str] = []

    def fake_get(url, timeout):
        calls.append(url)
        assert settings.open_meteo_marine_url in url
        return LIVE_MARINE_PAYLOAD

    monkeypatch.setattr(hydrology_service, "_http_get_json", fake_get)

    response = client.get("/api/water/coastal", params=MUMBAI)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "coastal"
    assert body["data_source"] == "live_open_meteo_marine"
    assert body["is_live"] is True
    assert body["sea_level_applicable"] is True
    assert body["distance_to_coast_km"] <= settings.coast_distance_threshold_km
    assert body["sea_level_height_msl_m"] == 1.42
    assert body["wave_height_m"] == 1.8
    assert body["wave_direction_deg"] == 245.0
    assert body["wave_period_s"] == 7.6
    assert body["observed_at"] == "2026-07-15T05:00"
    assert body["cache"]["hit"] is False
    assert len(calls) == 1

    second = client.get("/api/water/coastal", params=MUMBAI).json()
    assert second["data_source"] == "live_open_meteo_marine"
    assert second["cache"]["hit"] is True
    assert len(calls) == 1


def test_coastal_upstream_failure_invents_no_numbers(client, monkeypatch):
    def fake_get(url, timeout):
        raise hydrology_service.URLError("offline")

    monkeypatch.setattr(hydrology_service, "_http_get_json", fake_get)

    response = client.get("/api/water/coastal", params=MUMBAI)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "coastal"
    assert body["data_source"] == "unavailable"
    assert body["is_live"] is False
    assert body["sea_level_applicable"] is True
    for field in MARINE_FIELDS:
        assert body[field] is None
    assert body["observed_at"] is None
    assert body["fallback_reason"]
    assert body["cache"]["ttl_seconds"] <= 60


# ---------------------------------------------------------------------------
# Bihar district flood-risk layer
# ---------------------------------------------------------------------------
def test_flood_risk_districts_are_live_when_upstream_works(client, monkeypatch):
    monkeypatch.setattr(
        weather_service, "_http_get_json", lambda url, timeout: LIVE_WEATHER_PAYLOAD
    )

    response = client.get("/api/flood-risk/districts")
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "live_open_meteo"
    assert body["total_count"] == len(body["districts"]) == 16
    assert body["live_count"] == 16
    assert body["cache_ttl_seconds"] == settings.weather_cache_ttl_seconds
    assert "heavy_24h_mm" in body["thresholds"]
    for district in body["districts"]:
        assert district["is_live"] is True
        assert district["data_source"] == "live_open_meteo"
        assert district["fallback_reason"] is None
        assert district["rainfall"]["last_24h_mm"] == 12.0
        assert district["current"]["temperature_c"] == 30.4
        assert district["risk"]["level_key"] in {"low", "moderate", "high", "critical"}
        assert district["risk"]["level"] == district["risk"]["level"].capitalize()


def test_flood_risk_districts_are_labelled_fallback_when_upstream_down(client, monkeypatch):
    def fake_get(url, timeout):
        raise weather_service.URLError("offline")

    monkeypatch.setattr(weather_service, "_http_get_json", fake_get)

    response = client.get("/api/flood-risk/districts")
    assert response.status_code == 200
    body = response.json()
    assert body["data_source"] == "fallback_estimate"
    assert body["total_count"] == len(body["districts"]) == 16
    assert body["live_count"] == 0
    for district in body["districts"]:
        assert district["is_live"] is False
        assert district["data_source"] == "fallback_estimate"
        assert district["fallback_reason"]
