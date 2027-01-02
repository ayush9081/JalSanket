"""India-wide multi-source place search, reverse geocoding and timeline filters.

All upstream HTTP calls are mocked; no test touches the real SQLite database.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from urllib.error import URLError

import pytest

from app.config import settings
from app.services import geocode_service, live_alerts_service, weather_service

AUTH = {"Authorization": "Bearer {token}"}


@pytest.fixture(autouse=True)
def _reset_geocode(monkeypatch):
    geocode_service.clear_geocode_cache()
    live_alerts_service.clear_caches()
    weather_service.clear_caches()
    monkeypatch.setattr(settings, "nominatim_min_interval_seconds", 0.0)
    yield
    geocode_service.clear_geocode_cache()
    live_alerts_service.clear_caches()
    weather_service.clear_caches()


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _nominatim_row(
    *,
    name: str,
    display: str,
    lat: float,
    lng: float,
    place_type: str = "village",
    category: str = "place",
    state: str = "Bihar",
    district: str = "Patna",
    county: str = "Patna Rural",
    country_code: str = "in",
    osm_id: int = 101,
) -> dict:
    return {
        "place_id": osm_id + 1000,
        "osm_type": "node",
        "osm_id": osm_id,
        "lat": str(lat),
        "lon": str(lng),
        "category": category,
        "type": place_type,
        "addresstype": place_type,
        "name": name,
        "display_name": display,
        "importance": 0.4,
        "address": {
            "village": name if place_type == "village" else None,
            "hamlet": name if place_type == "hamlet" else None,
            "suburb": name if place_type == "suburb" else None,
            "county": county,
            "state_district": district,
            "state": state,
            "country": "India",
            "country_code": country_code,
            "postcode": "800001",
        },
    }


def _open_meteo_payload() -> dict:
    return {
        "results": [
            {
                "id": 555,
                "name": "Kurjī",
                "latitude": 25.642,
                "longitude": 85.101,
                "feature_code": "PPL",
                "country_code": "IN",
                "admin1": "Bihar",
                "admin2": "Patna district",
                "admin3": "Patna Rural",
                "country": "India",
                "population": 5000,
            },
            {
                "id": 777,
                "name": "Kurji",
                "latitude": 18.8,
                "longitude": 82.6,
                "feature_code": "PPL",
                "country_code": "IN",
                "admin1": "Odisha",
                "admin2": "Koraput District",
                "admin3": "Nandapur",
                "country": "India",
            },
            {
                "id": 888,
                "name": "Kurji",
                "latitude": 48.0,
                "longitude": 20.0,
                "feature_code": "PPL",
                "country_code": "HU",
                "admin1": "Borsod",
                "country": "Hungary",
            },
        ]
    }


def _photon_feature(
    *,
    name: str,
    lon: float,
    lat: float,
    city: str | None = None,
    district: str | None = None,
    county: str | None = None,
    locality: str | None = None,
    street: str | None = None,
    state: str | None = "Uttar Pradesh",
    country_code: str = "IN",
    osm_type: str = "N",
    osm_id: int = 501,
    osm_key: str = "place",
    osm_value: str = "suburb",
    feature_type: str = "district",
) -> dict:
    props = {
        "name": name,
        "city": city,
        "district": district,
        "county": county,
        "locality": locality,
        "street": street,
        "state": state,
        "country": "India" if country_code == "IN" else "Nepal",
        "countrycode": country_code,
        "postcode": "201310",
        "osm_type": osm_type,
        "osm_id": osm_id,
        "osm_key": osm_key,
        "osm_value": osm_value,
        "type": feature_type,
    }
    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [lon, lat]},
        "properties": props,
    }


def test_photon_primary_parses_fuzzy_landmarks_and_filters_india(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        if "photon" not in url:
            raise AssertionError("fallback sources must not run when Photon answers")
        return {
            "type": "FeatureCollection",
            "features": [
                _photon_feature(
                    name="Pari Chowk",
                    lon=77.5081,
                    lat=28.4631,
                    city="Greater Noida",
                    district="Shafipur",
                    osm_type="N",
                    osm_id=11,
                    osm_key="railway",
                    osm_value="station",
                    feature_type="house",
                ),
                # Same chowk mapped twice nearby -> deduplicated to one entry.
                _photon_feature(
                    name="Pari Chowk",
                    lon=77.5110,
                    lat=28.4650,
                    city="Greater Noida",
                    district="Sector 20",
                    osm_type="W",
                    osm_id=12,
                    osm_key="highway",
                    osm_value="secondary",
                    feature_type="street",
                ),
                _photon_feature(
                    name="Sector 62",
                    lon=77.3643,
                    lat=28.6211,
                    city="Noida",
                    county="Dadri",
                    osm_type="R",
                    osm_id=13,
                    osm_value="suburb",
                ),
                # Foreign feature sneaking into results is dropped.
                _photon_feature(
                    name="Pari Chowk Nepal",
                    lon=84.0,
                    lat=28.2,
                    state="Bagmati",
                    country_code="NP",
                    osm_id=14,
                ),
                # Malformed feature (no geometry) is skipped safely.
                {
                    "type": "Feature",
                    "geometry": None,
                    "properties": {"name": "Broken", "countrycode": "IN"},
                },
            ],
        }

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta(
        "Knowlage park 3", count=5
    )

    assert results
    assert all(place["source"] == "photon" for place in results)
    assert all(place["country_code"] == "IN" for place in results)
    assert all("Nepal" not in place["name"] for place in results)
    assert meta == {"sources": ["photon"], "degraded": False}
    # Common typos are corrected before querying Photon, with the India bbox.
    assert any("photon.komoot.io" in url for url in calls)
    assert any(
        "Knowledge+park+3" in url or "Knowledge%20park%203" in url
        for url in calls
    )
    assert not any("Knowlage" in url for url in calls)
    assert any("bbox=" in url for url in calls)
    assert any("lang=en" in url for url in calls)
    assert not any("nominatim" in url for url in calls)
    assert not any("open-meteo" in url for url in calls)

    pari = [place for place in results if place["name"] == "Pari Chowk"]
    assert len(pari) == 1
    assert pari[0]["label"] == "Pari Chowk, Greater Noida, Uttar Pradesh, India"
    assert pari[0]["state"] == "Uttar Pradesh"
    assert pari[0]["district"] == "Shafipur"

    sector = next(place for place in results if place["name"] == "Sector 62")
    assert sector["label"] == "Sector 62, Noida, Uttar Pradesh, India"
    assert sector["place_id"] == "photon:R13"


def test_photon_retries_with_roman_numeral_for_landmark_digits(monkeypatch):
    seen: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        seen.append(url)
        if "III" in url or "III" in url.replace("+", " "):
            return {
                "type": "FeatureCollection",
                "features": [
                    _photon_feature(
                        name="Knowledge Park III",
                        lon=77.4814,
                        lat=28.4785,
                        locality="Namoli",
                        state="Uttar Pradesh",
                        osm_key="place",
                        osm_value="suburb",
                        osm_id=88,
                    )
                ],
            }
        return {
            "type": "FeatureCollection",
            "features": [
                _photon_feature(
                    name="Technopolis Knowledge Park",
                    lon=72.8633,
                    lat=19.1163,
                    city="Mumbai",
                    state="Maharashtra",
                    osm_key="landuse",
                    osm_value="commercial",
                    osm_id=87,
                ),
                # Leisure parks inside the "Knowledge Park" district must not
                # outrank the locality itself just because they are tagged
                # type=park and the query contains the word "park".
                _photon_feature(
                    name="Central Park",
                    lon=77.486,
                    lat=28.474,
                    city="Greater Noida",
                    district="Knowledge Park III",
                    state="Uttar Pradesh",
                    osm_key="leisure",
                    osm_value="park",
                    osm_id=89,
                ),
                _photon_feature(
                    name="Tugalpur Park",
                    lon=77.49,
                    lat=28.475,
                    locality="Tugalpur",
                    district="Knowledge Park III",
                    state="Uttar Pradesh",
                    osm_key="leisure",
                    osm_value="park",
                    osm_id=90,
                ),
            ],
        }

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("Knowledge Park 3", count=5)

    assert any("Knowledge+Park+III" in url or "Knowledge%20Park%20III" in url for url in seen)
    names = [place["name"] for place in results]
    assert "Knowledge Park III" in names
    assert names[0] == "Knowledge Park III"
    assert results[0]["label"] == "Knowledge Park III, Namoli, Uttar Pradesh, India"


def test_photon_generic_yes_type_is_omitted():
    assert (
        geocode_service._photon_place_type(
            {"osm_key": "highway", "osm_value": "yes", "type": "other"}
        )
        is None
    )
    assert (
        geocode_service._photon_place_type(
            {"osm_key": "place", "osm_value": "suburb", "type": "district"}
        )
        == "suburb"
    )


def test_photon_failure_falls_back_to_nominatim_and_open_meteo(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "photon" in url:
            raise URLError("photon unreachable")
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Kurji",
                    display="Kurji, Digha, Patna, Bihar, 800010, India",
                    lat=25.6426,
                    lng=85.1005,
                    place_type="suburb",
                    state="Bihar",
                    district="Patna",
                    county="Patna Rural",
                    osm_id=44,
                )
            ]
        return _open_meteo_payload()

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta("Kurji, Patna", count=6)

    assert results
    assert results[0]["name"] == "Kurji"
    assert results[0]["source"] == "openstreetmap"
    assert any(place["source"] == "open_meteo" for place in results)
    assert meta["sources"] == ["open_meteo", "openstreetmap"]
    assert meta["degraded"] is True


def test_photon_empty_result_falls_back_to_nominatim(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        if "photon" in url:
            # Valid Photon response with no usable Indian features.
            return {
                "type": "FeatureCollection",
                "features": [
                    _photon_feature(
                        name="Kathmandu",
                        lon=85.3,
                        lat=27.7,
                        state="Bagmati",
                        country_code="NP",
                    )
                ],
            }
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Mawlynnong",
                    display="Mawlynnong, Meghalaya, India",
                    lat=25.198,
                    lng=91.916,
                    place_type="hamlet",
                    state="Meghalaya",
                    district="East Khasi Hills",
                    county="Pynursla",
                )
            ]
        return {"results": []}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta("Mawlynnong", count=5)

    assert [place["name"] for place in results] == ["Mawlynnong"]
    assert results[0]["source"] == "openstreetmap"
    assert any("photon" in url for url in calls)
    assert any("nominatim" in url for url in calls)
    assert "openstreetmap" in meta["sources"]


def test_places_endpoint_returns_photon_results(client, user_token, monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "photon" in url:
            return {
                "type": "FeatureCollection",
                "features": [
                    _photon_feature(
                        name="Pari Chowk",
                        lon=77.5081,
                        lat=28.4631,
                        city="Greater Noida",
                        district="Shafipur",
                        osm_key="highway",
                        osm_value="secondary",
                        feature_type="street",
                    )
                ],
            }
        raise AssertionError("fallback must not run when Photon answers")

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    response = client.get(
        "/api/places/search",
        params={"q": "Pari Chowk"},
        headers=_headers(user_token),
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["sources"] == ["photon"]
    assert payload["degraded"] is False
    place = payload["results"][0]
    assert place["name"] == "Pari Chowk"
    assert place["source"] == "photon"
    assert place["label"] == "Pari Chowk, Greater Noida, Uttar Pradesh, India"


def test_search_places_merges_sources_and_filters_to_india(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Mawlynnong",
                    display=(
                        "Mawlynnong, Pynursla, East Khasi Hills, "
                        "Meghalaya, 793110, India"
                    ),
                    lat=25.198,
                    lng=91.916,
                    place_type="hamlet",
                    state="Meghalaya",
                    district="East Khasi Hills",
                    county="Pynursla",
                    osm_id=1,
                ),
                # POIs and roads are not settlements and must be dropped.
                _nominatim_row(
                    name="Mawlynnong Viewpoint",
                    display="Mawlynnong Viewpoint, Meghalaya, India",
                    lat=25.2,
                    lng=91.92,
                    place_type="viewpoint",
                    category="tourism",
                    state="Meghalaya",
                    district="East Khasi Hills",
                    county="Pynursla",
                    osm_id=2,
                ),
                _nominatim_row(
                    name="Mawlynnong",
                    display="Mawlynnong, Nepal",
                    lat=27.7,
                    lng=85.3,
                    country_code="np",
                    osm_id=3,
                ),
            ]
        return {"results": []}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("Mawlynnong", count=6)

    assert len(results) == 1
    place = results[0]
    assert place["name"] == "Mawlynnong"
    assert place["type"] == "hamlet"
    assert place["state"] == "Meghalaya"
    assert place["source"] == "openstreetmap"
    assert place["country_code"] == "IN"
    assert all(place_id is not None for place_id in [place["place_id"]])
    assert any("countrycodes=in" in url for url in calls)
    assert any("nominatim" in url for url in calls)
    assert any("open-meteo" in url for url in calls)


def test_search_merges_duplicate_settlement_and_keeps_osm_hierarchy(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Kurji",
                    display="Kurji, Digha, Patna, Bihar, 800010, India",
                    lat=25.6426,
                    lng=85.1005,
                    place_type="suburb",
                    state="Bihar",
                    district="Patna",
                    county="Patna Rural",
                    osm_id=44,
                )
            ]
        return _open_meteo_payload()

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("Kurji, Patna", count=6)

    # The Bihar result is ranked first (query context match), and the nearby
    # Open-Meteo duplicate is merged into the richer OSM entry.
    assert results[0]["name"] == "Kurji"
    assert results[0]["source"] == "openstreetmap"
    assert results[0]["state"] == "Bihar"
    bihar = [
        place
        for place in results
        if place.get("state") == "Bihar" and abs(place["lat"] - 25.642) < 0.05
    ]
    assert len(bihar) == 1
    # Foreign (Hungary) Open-Meteo row is never returned.
    assert all(place.get("country_code") == "IN" for place in results)
    # Odisha Kurji is still available as a separate place.
    assert any(place.get("state") == "Odisha" for place in results)


def test_search_falls_back_to_open_meteo_when_nominatim_fails(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "nominatim" in url:
            raise URLError("nominatim unreachable")
        return _open_meteo_payload()

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta("Kurji", count=5)

    assert results
    assert all(place["source"] == "open_meteo" for place in results)
    assert meta["sources"] == ["open_meteo"]
    assert meta["degraded"] is True


def test_search_falls_back_to_nominatim_when_open_meteo_fails(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "open-meteo" in url:
            raise URLError("open-meteo unreachable")
        return [
            _nominatim_row(
                name="Mawlynnong",
                display="Mawlynnong, Meghalaya, India",
                lat=25.198,
                lng=91.916,
                place_type="hamlet",
                state="Meghalaya",
                district="East Khasi Hills",
                county="Pynursla",
            )
        ]

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta("Mawlynnong", count=5)

    assert [place["name"] for place in results] == ["Mawlynnong"]
    assert meta["sources"] == ["openstreetmap"]
    assert meta["degraded"] is True


def test_search_raises_when_both_sources_fail(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        raise URLError("offline")

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    with pytest.raises(geocode_service.GeocodeServiceError):
        geocode_service.search_places("Patna")


def test_places_endpoint_returns_rich_place_and_reverse_geocodes(client, user_token, monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "/reverse" in url:
            return {
                "place_id": 9001,
                "osm_type": "node",
                "osm_id": 77,
                "lat": "25.5941",
                "lon": "85.1376",
                "category": "amenity",
                "type": "bank",
                "display_name": "Bank, Rajendra Nagar, Patna, Bihar, 800016, India",
                "address": {
                    "suburb": "Rajendra Nagar",
                    "city": "Patna",
                    "county": "Patna Rural",
                    "state_district": "Patna",
                    "state": "Bihar",
                    "postcode": "800016",
                    "country": "India",
                    "country_code": "in",
                },
            }
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Mawlynnong",
                    display="Mawlynnong, Meghalaya, 793110, India",
                    lat=25.198,
                    lng=91.916,
                    place_type="hamlet",
                    state="Meghalaya",
                    district="East Khasi Hills",
                    county="Pynursla",
                )
            ]
        return {"results": []}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    headers = _headers(user_token)

    assert client.get("/api/places/search", params={"q": "Mawlynnong"}).status_code == 401
    assert client.get("/api/places/reverse", params={"lat": 25.59, "lng": 85.13}).status_code == 401

    search = client.get(
        "/api/places/search", params={"q": "Mawlynnong"}, headers=headers
    )
    assert search.status_code == 200
    payload = search.json()
    assert payload["query"] == "Mawlynnong"
    assert payload["degraded"] is False
    assert payload["results"][0]["name"] == "Mawlynnong"
    assert payload["results"][0]["type"] == "hamlet"
    assert payload["results"][0]["state"] == "Meghalaya"
    assert payload["results"][0]["district"] == "East Khasi Hills"
    assert payload["results"][0]["source"] == "openstreetmap"

    reverse = client.get(
        "/api/places/reverse",
        params={"lat": 25.5941, "lng": 85.1376},
        headers=headers,
    )
    assert reverse.status_code == 200
    place = reverse.json()["place"]
    assert place["name"] == "Rajendra Nagar"
    assert place["type"] == "suburb"
    assert place["category"] == "place"
    assert place["state"] == "Bihar"
    assert place["label"].startswith("Bank, Rajendra Nagar")
    # The caller's exact coordinates are preserved on reverse lookup.
    assert place["lat"] == 25.5941
    assert place["lng"] == 85.1376


def test_legacy_geocode_endpoints_use_unified_search(client, user_token, monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        if "nominatim" in url:
            return [
                _nominatim_row(
                    name="Kurji",
                    display="Kurji, Patna, Bihar, India",
                    lat=25.6426,
                    lng=85.1005,
                    place_type="suburb",
                )
            ]
        return _open_meteo_payload()

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    headers = _headers(user_token)

    weather = client.get(
        "/api/weather/geocode", params={"q": "Kurji, Patna"}, headers=headers
    )
    assert weather.status_code == 200
    assert weather.json()["results"][0]["name"] == "Kurji"
    assert weather.json()["results"][0]["source"] == "openstreetmap"

    route = client.get(
        "/api/routes/geocode", params={"q": "Kurji, Patna"}, headers=headers
    )
    assert route.status_code == 200
    assert route.json()["results"][0]["name"] == "Kurji"
    assert route.json()["results"][0]["state"] == "Bihar"


def test_geocode_endpoints_return_503_when_both_sources_fail(
    client, user_token, monkeypatch
):
    def fake_http(url: str, timeout: float, headers=None):
        raise URLError("offline")

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    headers = _headers(user_token)
    for path in ("/api/places/search", "/api/weather/geocode", "/api/routes/geocode"):
        response = client.get(path, params={"q": "Patna"}, headers=headers)
        assert response.status_code == 503


def test_timeline_area_filter_supports_selected_place_coordinates(
    client, user_token, monkeypatch
):
    def sachet_payload() -> list[dict]:
        now = datetime.now(timezone.utc)
        issued = (now - timedelta(hours=1)).strftime("%a %b %d %H:%M:%S UTC %Y")
        expires = (now + timedelta(hours=8)).strftime("%a %b %d %H:%M:%S UTC %Y")
        return [
            {
                "identifier": 3001,
                "severity": "HIGH",
                "disaster_type": "Heavy Rain",
                "area_description": "Patna district of Bihar",
                "warning_message": "Heavy rain likely over Patna.",
                "alert_source": "IMD",
                "effective_start_time": issued,
                "effective_end_time": expires,
                "centroid": "85.1376,25.5941",
                "actual_lang": "en",
            },
            {
                "identifier": 3002,
                "severity": "HIGH",
                "disaster_type": "Flood",
                "area_description": "Mumbai, Maharashtra",
                "warning_message": "Waterlogging possible.",
                "alert_source": "Maharashtra SDMA",
                "effective_start_time": issued,
                "effective_end_time": expires,
                "centroid": "72.8777,19.0760",
                "actual_lang": "en",
            },
        ]

    monkeypatch.setattr(
        live_alerts_service, "_http_get_json", lambda url, timeout: sachet_payload()
    )
    monkeypatch.setattr(
        weather_service,
        "fetch_weather_with_meta",
        lambda lat, lng, force_refresh=False: (
            {
                "data_source": "fallback_estimate",
                "fetched_at": "2027-01-01T04:30:00+00:00",
                "current": {},
                "rainfall": {"last_24h_mm": 0.0, "next_24h_mm": 0.0},
            },
            {"hit": False, "ttl_seconds": 60},
        ),
    )
    headers = _headers(user_token)
    response = client.get(
        "/api/timeline",
        params={"lat": 25.5941, "lng": 85.1376, "radius_km": 25},
        headers=headers,
    )
    assert response.status_code == 200
    titles = [item["title"] for item in response.json()]
    assert any("Patna" in title for title in titles)
    assert not any("Mumbai" in title for title in titles)

    # A selected place's text label continues to work as before.
    by_name = client.get(
        "/api/timeline", params={"area": "Mumbai"}, headers=headers
    )
    assert by_name.status_code == 200
    assert any("Mumbai" in item["title"] for item in by_name.json())
    assert not any("Patna" in item["title"] for item in by_name.json())


# ---------------------------------------------------------------------------
# Typo normalization, region-aware ranking and multi-field token scoring
# ---------------------------------------------------------------------------
def _its_region_features() -> list[dict]:
    """Photon-style fixtures mixing ITS Greater Noida with other states."""
    return [
        # Same college name in another state, listed first by Photon: region
        # awareness must still lift the Greater Noida campus above it.
        _photon_feature(
            name="ITS Engineering College",
            lon=76.27,
            lat=9.97,
            city="Kochi",
            district="Ernakulam",
            locality="Kakkanad",
            state="Kerala",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=702,
        ),
        _photon_feature(
            name="ITS Engineering College",
            lon=77.49,
            lat=28.47,
            city="Greater Noida",
            district="Gautam Buddha Nagar",
            locality="Knowledge Park III",
            street="Knowledge Park III Road",
            state="Uttar Pradesh",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=701,
        ),
        _photon_feature(
            name="Rajiv Gandhi College of Engineering",
            lon=79.3,
            lat=20.0,
            city="Chandrapur",
            district="Chandrapur",
            state="Maharashtra",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=703,
        ),
        _photon_feature(
            name="United College of Engineering and Research",
            lon=77.5,
            lat=28.46,
            city="Greater Noida",
            district="Gautam Buddha Nagar",
            locality="Knowledge Park III",
            state="Uttar Pradesh",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=704,
        ),
        _photon_feature(
            name="Noida Institute of Engineering and Technology",
            lon=77.36,
            lat=28.62,
            city="Noida",
            district="Gautam Buddha Nagar",
            state="Uttar Pradesh",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=705,
        ),
    ]


def test_typo_normalization_helpers():
    normalize = geocode_service._normalize_query_typos

    assert normalize("Its engineering collage, greater noida") == (
        "Its engineering college, greater noida"
    )
    assert normalize("KNOWLAGE PARK") == "KNOWLEDGE PARK"
    assert normalize("I.T.S. Engineering Collage") == "ITS Engineering College"
    assert normalize("enineering univercity institue") == (
        "engineering university institute"
    )
    # Words that are not in the typo table are untouched.
    assert normalize("Pari Chowk, Knowledge Park 3") == (
        "Pari Chowk, Knowledge Park 3"
    )
    assert geocode_service._match_tokens("I.T.S. College") == ["its", "college"]


def test_its_engineering_collage_ranks_its_college_first_without_region(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        if "photon" not in url:
            raise AssertionError("fallback sources must not run when Photon answers")
        return {"type": "FeatureCollection", "features": _its_region_features()}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results, meta = geocode_service.search_places_with_meta(
        "its engineering collage", count=5
    )

    assert meta == {"sources": ["photon"], "degraded": False}
    # Both exact-name ITS Engineering College entries outrank every distractor
    # that merely shares "engineering" / "college".
    assert [place["name"] for place in results[:2]] == [
        "ITS Engineering College",
        "ITS Engineering College",
    ]
    top_labels = " | ".join(place["label"] for place in results[:2])
    assert "Knowledge Park III, Greater Noida, Uttar Pradesh" in top_labels
    assert "Kakkanad, Kochi, Kerala" in top_labels
    noida_its = next(
        place for place in results if place["state"] == "Uttar Pradesh"
    )
    assert noida_its["district"] == "Gautam Buddha Nagar"
    # Ranking-only hints never leak into the API payload.
    assert all(not key.startswith("_") for key in results[0])
    # The typo is corrected before Photon is called; no literal fallback needed.
    assert len(calls) == 1
    sent = calls[0].replace("+", " ").replace("%20", " ").lower()
    assert "its engineering college" in sent
    assert "collage" not in sent


def test_its_engineering_college_greater_noida_prefers_region_match(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        if "photon" not in url:
            raise AssertionError("fallback sources must not run when Photon answers")
        return {"type": "FeatureCollection", "features": _its_region_features()}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places(
        "ITS Engineering College Greater Noida", count=5
    )

    names_labels = [(place["name"], place["label"]) for place in results]
    assert names_labels[0] == (
        "ITS Engineering College",
        "ITS Engineering College, Knowledge Park III, Greater Noida, Uttar Pradesh, India",
    )
    noida_its = [
        place
        for place in results
        if place["name"] == "ITS Engineering College"
        and place["state"] == "Uttar Pradesh"
    ]
    kerala_its = [
        place
        for place in results
        if place["name"] == "ITS Engineering College" and place["state"] == "Kerala"
    ]
    assert len(noida_its) == 1
    assert kerala_its, "the Kerala namesake should still be returned, just lower"
    assert results.index(noida_its[0]) < results.index(kerala_its[0])
    united = next(
        place
        for place in results
        if place["name"] == "United College of Engineering and Research"
    )
    chandrapur = next(
        place
        for place in results
        if place["name"] == "Rajiv Gandhi College of Engineering"
    )
    assert results.index(united) < results.index(chandrapur)
    assert any("Greater Noida" in url.replace("+", " ").replace("%20", " ") for url in calls)


def test_engineering_collage_noida_boosts_greater_noida_matches(monkeypatch):
    def fake_http(url: str, timeout: float, headers=None):
        return {"type": "FeatureCollection", "features": _its_region_features()}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("engineering collage noida", count=5)

    by_name = {place["name"]: index for index, place in enumerate(results)}
    # Greater Noida / Noida candidates outrank the Maharashtra distractor even
    # though the distractor's name contains every query token.
    assert by_name["United College of Engineering and Research"] < by_name[
        "Rajiv Gandhi College of Engineering"
    ]
    assert by_name["Noida Institute of Engineering and Technology"] < by_name[
        "Rajiv Gandhi College of Engineering"
    ]
    assert by_name["ITS Engineering College"] < by_name[
        "Rajiv Gandhi College of Engineering"
    ]
    assert all(place["state"] == "Uttar Pradesh" for place in results[:3])
    assert all(place["state"] != "Uttar Pradesh" for place in results[3:])


def test_photon_falls_back_to_original_query_for_literal_typo_names(monkeypatch):
    calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        calls.append(url)
        decoded = url.replace("+", " ").replace("%20", " ").lower()
        if "college" in decoded and "collage" not in decoded:
            return {"type": "FeatureCollection", "features": []}
        return {
            "type": "FeatureCollection",
            "features": [
                _photon_feature(
                    name="Thangavelu Engineering Collage",
                    lon=80.25,
                    lat=13.06,
                    city="Chennai",
                    state="Tamil Nadu",
                    osm_key="amenity",
                    osm_value="college",
                    feature_type="house",
                    osm_id=731,
                )
            ],
        }

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places(
        "Thangavelu engineering collage", count=5
    )

    assert [place["name"] for place in results] == [
        "Thangavelu Engineering Collage"
    ]
    assert len(calls) == 2
    assert "Thangavelu+engineering+college" in calls[0] or (
        "Thangavelu%20engineering%20college" in calls[0]
    )
    # Original wording is used only as the fallback query.
    assert "collage" in calls[1].lower()


def test_fallback_sources_receive_typo_normalized_query(monkeypatch):
    nominatim_calls: list[str] = []
    open_meteo_calls: list[str] = []

    def fake_http(url: str, timeout: float, headers=None):
        if "photon" in url:
            return {"type": "FeatureCollection", "features": []}
        if "nominatim" in url:
            nominatim_calls.append(url)
            return [
                _nominatim_row(
                    name="Kurji",
                    display="Kurji, Digha, Patna, Bihar, 800010, India",
                    lat=25.6426,
                    lng=85.1005,
                    place_type="suburb",
                    state="Bihar",
                    district="Patna",
                    county="Patna Rural",
                    osm_id=44,
                )
            ]
        open_meteo_calls.append(url)
        return {"results": []}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("Kurji collage, Patna", count=5)

    assert results and results[0]["name"] == "Kurji"
    assert nominatim_calls and all("collage" not in url for url in nominatim_calls)
    assert any("college" in url for url in nominatim_calls)
    assert open_meteo_calls
    assert any("Kurji+college" in url or "Kurji%20college" in url for url in open_meteo_calls)


def test_region_detection_handles_aliases_and_consumes_overlapping_mentions():
    def keys(query: str) -> list[str]:
        return [
            entry["key"] for entry in geocode_service._detect_query_regions(query)
        ]

    assert keys("college in Greater Noida") == ["greater_noida"]
    assert keys("college in Noida") == ["noida"]
    assert keys("College Delhi NCR") == ["ncr"]
    assert keys("college in New Delhi") == ["delhi"]
    assert keys("Kurji") == ["patna"]
    assert keys("college Bandra") == ["mumbai"]
    assert keys("engineering college bihar") == ["state:bihar"]
    assert keys("college") == []
    assert keys("Sector 62") == []


def test_region_match_ignores_city_words_inside_unrelated_place_names(monkeypatch):
    features = [
        _photon_feature(
            name="Delhi Public College",
            lon=85.14,
            lat=25.61,
            city="Patna",
            district="Patna",
            state="Bihar",
            osm_key="amenity",
            osm_value="college",
            osm_id=911,
        ),
        _photon_feature(
            name="New Delhi College of Arts",
            lon=77.21,
            lat=28.61,
            city="New Delhi",
            district="New Delhi",
            state="Delhi",
            osm_key="amenity",
            osm_value="college",
            osm_id=912,
        ),
    ]

    def fake_http(url: str, timeout: float, headers=None):
        return {"type": "FeatureCollection", "features": features}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places("college delhi", count=5)

    assert results[0]["name"] == "New Delhi College of Arts"
    assert results[0]["state"] == "Delhi"
    patna_delhi = next(
        place for place in results if place["name"] == "Delhi Public College"
    )
    assert patna_delhi["state"] == "Bihar"
    assert results.index(results[0]) < results.index(patna_delhi)

    # A place literally named after the region still earns the full bonus.
    regions = geocode_service._detect_query_regions("Delhi")
    delhi_place = {
        "name": "Delhi",
        "label": "Delhi, India",
        "state": "Delhi",
        "district": None,
        "block": None,
    }
    assert (
        geocode_service._region_bonus(delhi_place, regions)
        == geocode_service._REGION_FULL_BONUS
    )


def test_region_alias_tokens_are_not_treated_as_poi_intent():
    context = geocode_service._query_rank_context("Knowlage park 3")
    assert "greater_noida" in [entry["key"] for entry in context["regions"]]
    consumed = context["consumed_tokens"]
    poi_tokens = [
        token
        for token in context["tokens"]
        if token not in consumed
    ]
    # "park" belongs to the "Knowledge Park" place alias, so a result is not
    # rewarded merely for being tagged type=park.
    assert "park" not in poi_tokens

    college_context = geocode_service._query_rank_context(
        "its engineering collage greater noida"
    )
    college_poi_tokens = [
        token
        for token in college_context["tokens"]
        if token not in college_context["consumed_tokens"]
    ]
    assert "college" in college_poi_tokens
    assert "engineering" in college_poi_tokens
    assert "greater" not in college_poi_tokens
    assert "noida" not in college_poi_tokens


@pytest.mark.parametrize(
    ("query", "expected_name", "expected_state"),
    [
        ("engineering collage patna", "Patna Engineering College", "Bihar"),
        ("engineering collage bhagalpur", "Bhagalpur Engineering College", "Bihar"),
        ("engineering collage mumbai", "Mumbai Engineering College", "Maharashtra"),
    ],
)
def test_region_qualified_typo_queries_rank_matching_city_first(
    monkeypatch, query, expected_name, expected_state
):
    features = [
        _photon_feature(
            name="Mumbai Engineering College",
            lon=72.88,
            lat=19.07,
            city="Mumbai",
            district="Mumbai Suburban",
            state="Maharashtra",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=801,
        ),
        _photon_feature(
            name="Bhagalpur Engineering College",
            lon=86.98,
            lat=25.24,
            city="Bhagalpur",
            district="Bhagalpur",
            state="Bihar",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=802,
        ),
        _photon_feature(
            name="Patna Engineering College",
            lon=85.14,
            lat=25.59,
            city="Patna",
            district="Patna",
            state="Bihar",
            osm_key="amenity",
            osm_value="college",
            feature_type="house",
            osm_id=803,
        ),
    ]

    def fake_http(url: str, timeout: float, headers=None):
        return {"type": "FeatureCollection", "features": features}

    monkeypatch.setattr(geocode_service, "_http_get_json", fake_http)
    results = geocode_service.search_places(query, count=3)

    assert len(results) == 3
    assert results[0]["name"] == expected_name
    assert results[0]["state"] == expected_state
