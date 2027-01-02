"""Live multi-source place search for all of India.

JalSanket uses the keyless, OpenStreetMap-based **Photon** geocoder (India
bounding-box biased) as its primary source because it tolerates typos and finds
local landmarks, sectors, chowks, colleges, villages and towns. If Photon
returns no usable Indian result or is unreachable, the service automatically
falls back to the earlier two-source combination:

* **OpenStreetMap Nominatim** — rich OSM coverage of villages, hamlets,
  neighbourhoods, tehsils and towns. Its public usage policy asks callers to
  identify the app, stay at or below one request per second and cache results;
  this module serialises outbound calls, caches responses in-process and only
  stores India-biased queries (``countrycodes=in``).
* **Open-Meteo geocoding** — fast town/city/locality coverage used both as a
  merge partner and as a fallback when Nominatim is busy or unreachable.

Candidates are filtered to India, given clean deduplicated labels
(Name, Area/City, State), ranked with text/type/context matching, deduplicated
by proximity and returned with a stable source attribution.

If every source fails :class:`GeocodeServiceError` is raised so the UI can say
place search is unavailable instead of inventing places. When one source works
the others are treated as fallbacks, never as errors.
"""

from __future__ import annotations

import json
import logging
import math
import re
import threading
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from app.config import settings
from app.services.geo import haversine_km

logger = logging.getLogger("jalsanket.geocode")

MAX_CACHE_ENTRIES = 512
MAX_RESULTS = 10
DEFAULT_RESULTS = 8
NOMINATIM_REQUEST_LIMIT = 18
OPEN_METEO_REQUEST_LIMIT = 10
PHOTON_REQUEST_LIMIT = 15

# When two sources return the same settlement, prefer the richer hierarchy.
_SOURCE_PRIORITY = {
    "openstreetmap": 3,
    "photon": 2,
    "open_meteo": 1,
}

# OSM place/boundary types that represent a settlement or administrative area
# people can search for. POIs, roads, shops and other amenities are skipped.
_SETTLEMENT_TYPES = {
    "city",
    "town",
    "village",
    "hamlet",
    "suburb",
    "neighbourhood",
    "neighborhood",
    "quarter",
    "locality",
    "isolated_dwelling",
    "farm",
    "allotments",
    "city_district",
    "district",
    "county",
    "municipality",
    "subdistrict",
    "suburb",
    "tehsil",
    "taluk",
    "taluka",
    "block",
    "region",
    "administrative",
}

_TYPE_PRIORITY = {
    "city": 20,
    "town": 18,
    "village": 17,
    "hamlet": 15,
    "suburb": 14,
    "neighbourhood": 14,
    "quarter": 14,
    "locality": 12,
    "isolated_dwelling": 12,
    "farm": 9,
    "allotments": 8,
    "tehsil": 13,
    "taluk": 13,
    "taluka": 13,
    "block": 13,
    "subdistrict": 13,
    "county": 11,
    "municipality": 12,
    "city_district": 10,
    "district": 10,
    "administrative": 10,
    "region": 7,
    # Notable institutions/landmarks found via Photon (kept below settlements
    # unless the query explicitly asks for that kind of place).
    "university": 9,
    "college": 8,
    "school": 6,
    "hospital": 6,
    "station": 6,
    "railway_station": 6,
}


class GeocodeServiceError(Exception):
    """Raised when neither place-search source can be reached or parsed."""


_cache_lock = threading.Lock()
_cache: dict[
    tuple[str, str, int], tuple[float, list[dict[str, Any]], dict[str, Any]]
] = {}
_reverse_cache: dict[
    tuple[float, float, str], tuple[float, dict[str, Any] | None]
] = {}

_throttle_lock = threading.Lock()
_last_outbound_call = 0.0


def clear_geocode_cache() -> None:
    """Drop cached place suggestions and reset throttling (used by tests)."""
    global _last_outbound_call
    with _cache_lock:
        _cache.clear()
        _reverse_cache.clear()
    with _throttle_lock:
        _last_outbound_call = 0.0


def get_geocode_cache_stats() -> dict[str, int]:
    """Small diagnostic helper (number of cached search/reverse entries)."""
    with _cache_lock:
        return {"search": len(_cache), "reverse": len(_reverse_cache)}


def _wait_for_rate_limit() -> None:
    """Space Nominatim calls to stay at or below its ~1 request/second policy."""
    global _last_outbound_call
    min_interval = max(0.0, float(settings.nominatim_min_interval_seconds))
    with _throttle_lock:
        now = time.monotonic()
        wait = min_interval - (now - _last_outbound_call)
        if wait > 0:
            time.sleep(min(wait, min_interval))
        _last_outbound_call = time.monotonic()


def _http_get_json(
    url: str, timeout: float, headers: dict[str, str] | None = None
) -> Any:
    """GET a JSON document. Kept as one function so tests can mock all sources."""
    request = Request(
        url,
        headers=headers
        or {
            "Accept": "application/json",
            "User-Agent": settings.nominatim_user_agent,
        },
    )
    with urlopen(request, timeout=timeout) as response:  # noqa: S310 (fixed hosts)
        charset = response.headers.get_content_charset() or "utf-8"
        body = response.read().decode(charset)
    return json.loads(body)


def _clean_text(value: Any, limit: int = 120) -> str:
    text = " ".join(str(value or "").split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _normalize(value: Any) -> str:
    """Case/accent-insensitive text for matching (keeps all scripts)."""
    raw = unicodedata.normalize("NFKD", str(value or ""))
    raw = "".join(ch for ch in raw if not unicodedata.combining(ch)).casefold()
    return " ".join(re.findall(r"[^\W_]+", raw, flags=re.UNICODE))


def _tokens(value: Any) -> list[str]:
    return [token for token in _normalize(value).split() if token]


# Common spelling confusions in English/Indian place searches. Applied
# word-wise to the query before it is sent upstream and before ranking; the
# original wording is still kept as a fallback so a literal OSM name that
# really contains the typo (e.g. "Thangavelu Engineering Collage") can still
# be found when the normalized query returns nothing.
_TYPO_CORRECTIONS: dict[str, str] = {
    "collage": "college",
    "collages": "college",
    "collge": "college",
    "colleg": "college",
    "knowlage": "knowledge",
    "knowlegde": "knowledge",
    "knowlege": "knowledge",
    "enineering": "engineering",
    "enginering": "engineering",
    "engeneering": "engineering",
    "enginnering": "engineering",
    "univercity": "university",
    "universaty": "university",
    "universty": "university",
    "univerisity": "university",
    "institue": "institute",
    "instute": "institute",
    "institutte": "institute",
    "chowck": "chowk",
    "chauk": "chowk",
    "hospitel": "hospital",
    "hospitl": "hospital",
    "secotr": "sector",
    "secter": "sector",
    "stadiun": "stadium",
    "tecnology": "technology",
    "techonology": "technology",
}

_ROMAN_DIGITS = {
    "1": "I",
    "2": "II",
    "3": "III",
    "4": "IV",
    "5": "V",
    "6": "VI",
    "7": "VII",
    "8": "VIII",
    "9": "IX",
}
_ROMAN_TO_DIGIT = {roman.lower(): digit for digit, roman in _ROMAN_DIGITS.items()}

# Words that carry little location signal on their own. They are kept in the
# query but ignored when measuring how many query tokens a result covers.
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "at",
        "behind",
        "beside",
        "by",
        "for",
        "from",
        "in",
        "inside",
        "near",
        "of",
        "on",
        "opposite",
        "the",
        "to",
        "via",
        "with",
    }
)

# Generic words shared by thousands of results (every second college or
# locality matches "college" or "nagar"), so they weigh less than distinctive
# tokens such as "its", "knowledge", "pari" or "noida".
_GENERIC_QUERY_TOKENS = frozenset(
    {
        "city",
        "college",
        "colony",
        "district",
        "engineering",
        "hospital",
        "india",
        "institute",
        "nagar",
        "park",
        "road",
        "school",
        "sector",
        "station",
        "street",
        "technology",
        "university",
    }
)


def _fix_typo_token(token: str) -> str:
    return _TYPO_CORRECTIONS.get(token, token)


# Dotted initials ("I.T.S.", "A.M.U.") are commonly typed with periods but
# mapped in OSM without them ("ITS College"). Collapse them so both sides
# tokenise to the same abbreviation.
_DOTTED_ABBREVIATION_RE = re.compile(r"(?<![A-Za-z])(?:[A-Za-z]\.){2,}")


def _collapse_dotted_abbreviations(text: str) -> str:
    return _DOTTED_ABBREVIATION_RE.sub(
        lambda match: match.group(0).replace(".", ""), text
    )


def _normalize_query_typos(text: str) -> str:
    """Correct common spelling typos word-wise while keeping punctuation."""
    collapsed = " ".join(str(text or "").split())
    if not collapsed:
        return ""
    collapsed = _collapse_dotted_abbreviations(collapsed)
    return re.sub(
        r"[^\W\d_]+",
        lambda match: _restore_word_case(
            match.group(0), _fix_typo_token(match.group(0).casefold())
        ),
        collapsed,
        flags=re.UNICODE,
    )


def _restore_word_case(original: str, corrected: str) -> str:
    if corrected == original.casefold():
        return original
    if original.isupper():
        return corrected.upper()
    if original[:1].isupper():
        return corrected[:1].upper() + corrected[1:]
    return corrected


def _match_tokens(value: Any) -> list[str]:
    """Typo-corrected, case/accent-insensitive tokens used only for ranking.

    Roman numeral tokens are canonicalised to digits so "Knowledge Park III"
    and "Knowledge Park 3" tokenise identically.
    """
    text = _collapse_dotted_abbreviations(str(value or ""))
    tokens: list[str] = []
    for token in _normalize(text).split():
        token = _fix_typo_token(token)
        tokens.append(_ROMAN_TO_DIGIT.get(token, token))
    return tokens


def _language(value: str | None) -> str:
    return "hi" if str(value or "").lower().startswith("hi") else "en"


def _accept_language(lang: str) -> str:
    return "hi,en;q=0.6" if lang == "hi" else "en,hi;q=0.4"


def _primary_query(cleaned: str) -> str:
    """The place-name part Open-Meteo can match (it does not parse commas)."""
    first = cleaned.split(",", 1)[0].strip()
    return first or cleaned


def _country_is_india(row: dict[str, Any]) -> bool:
    code = str(row.get("country_code") or "").strip().upper()
    if code:
        return code == "IN"
    country = _normalize(row.get("country"))
    return country in {"india", "bharat"}


def _compose_label(parts: list[Any]) -> str:
    label_parts: list[str] = []
    seen: set[str] = set()
    for part in parts:
        text = _clean_text(part, 120)
        if not text:
            continue
        key = _normalize(text)
        if not key or key in seen:
            continue
        # "Patna district" after "Patna" is useful context, but avoid exact
        # duplicates created by admin levels repeating the same name.
        seen.add(key)
        label_parts.append(text)
    return _clean_text(", ".join(label_parts), 240)


def _open_meteo_type(row: dict[str, Any]) -> str:
    code = str(row.get("feature_code") or "").upper()
    population = _as_int(row.get("population")) or 0
    if code.startswith("PPLX"):
        return "neighbourhood"
    if code in {"PPLL", "PPLS"}:
        return "locality"
    if code in {"PPLF", "PPLR", "PPLW", "PPLQ", "PPLH"}:
        return "hamlet"
    if code.startswith("PPLA") or code in {"PPLC", "PPLG"}:
        return "city"
    if code in {"PPL", "PP"}:
        if population >= 100_000:
            return "city"
        if population >= 10_000:
            return "town"
        return "village"
    if population >= 100_000:
        return "city"
    if population >= 10_000:
        return "town"
    return "locality"


def _as_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _as_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _valid_coords(lat: Any, lng: Any) -> tuple[float, float] | None:
    lat_value = _as_float(lat)
    lng_value = _as_float(lng)
    if lat_value is None or lng_value is None:
        return None
    if not (-90.0 <= lat_value <= 90.0 and -180.0 <= lng_value <= 180.0):
        return None
    return lat_value, lng_value


# ---------------------------------------------------------------------------
# Open-Meteo geocoding source
# ---------------------------------------------------------------------------
def _parse_open_meteo(
    row: dict[str, Any], *, requested_lang: str
) -> dict[str, Any] | None:
    if not isinstance(row, dict) or not _country_is_india(row):
        return None
    coords = _valid_coords(row.get("latitude"), row.get("longitude"))
    if coords is None:
        return None
    name = _clean_text(row.get("name"), 120)
    if not name:
        return None
    lat, lng = coords

    state = _clean_text(row.get("admin1"), 100) or None
    district = _clean_text(
        row.get("admin2") or row.get("admin3") or row.get("admin4"), 100
    ) or None
    block = _clean_text(
        row.get("admin3") if row.get("admin2") else row.get("admin4"), 100
    ) or None
    if block and _normalize(block) == _normalize(district):
        block = None
    country = _clean_text(row.get("country"), 80) or "India"
    label = _compose_label([name, block, district, state, country])
    place_type = _open_meteo_type(row)
    source_id = row.get("id") or f"{lat:.4f},{lng:.4f}"
    population = _as_int(row.get("population")) or 0
    return {
        "place_id": f"om:{source_id}",
        "name": name,
        "label": label,
        "lat": round(lat, 5),
        "lng": round(lng, 5),
        "region": state,
        "state": state,
        "district": district,
        "block": block,
        "country": country,
        "country_code": "IN",
        "postcode": None,
        "category": "place",
        "type": place_type,
        "source": "open_meteo",
        "name_hi": _clean_text(row.get("name"), 120)
        if requested_lang == "hi"
        else None,
        "_importance": 0.0,
        "_population": population,
    }


def _fetch_open_meteo(
    cleaned: str, *, limit: int, lang: str
) -> list[dict[str, Any]]:
    cleaned = _normalize_query_typos(cleaned)
    name = _primary_query(cleaned)
    url = f"{settings.open_meteo_geocoding_url}?{urlencode({
        'name': name,
        'count': min(OPEN_METEO_REQUEST_LIMIT, max(limit, 8)),
        'language': lang,
        'format': 'json',
    })}"
    payload = _http_get_json(
        url,
        settings.weather_timeout_seconds,
        headers={
            "Accept": "application/json",
            "User-Agent": settings.nominatim_user_agent,
        },
    )
    rows = payload.get("results") if isinstance(payload, dict) else None
    results = [
        place
        for place in (
            _parse_open_meteo(row, requested_lang=lang)
            for row in (rows or [])
            if isinstance(row, dict)
        )
        if place is not None
    ]
    # Open-Meteo does not understand comma qualifiers; if a multi-word name
    # returns nothing, try the first word ("Rampur Bihar" -> "Rampur").
    if not results and " " in name and "," not in cleaned:
        first_word = name.split(" ", 1)[0]
        if len(first_word) >= 2:
            url = f"{settings.open_meteo_geocoding_url}?{urlencode({
                'name': first_word,
                'count': min(OPEN_METEO_REQUEST_LIMIT, max(limit, 8)),
                'language': lang,
                'format': 'json',
            })}"
            payload = _http_get_json(
                url,
                settings.weather_timeout_seconds,
                headers={
                    "Accept": "application/json",
                    "User-Agent": settings.nominatim_user_agent,
                },
            )
            rows = payload.get("results") if isinstance(payload, dict) else None
            results = [
                place
                for place in (
                    _parse_open_meteo(row, requested_lang=lang)
                    for row in (rows or [])
                    if isinstance(row, dict)
                )
                if place is not None
            ]
    return results


# ---------------------------------------------------------------------------
# Photon (Komoot) fuzzy autocomplete source — primary
# ---------------------------------------------------------------------------
# OSM tag values that describe "some feature exists" rather than a place type.
_GENERIC_OSM_VALUES = {"yes", "no", "unclassified", "unknown", "other"}


def _photon_place_type(props: dict[str, Any]) -> str | None:
    osm_key = _clean_text(props.get("osm_key"), 40).lower()
    osm_value = _clean_text(props.get("osm_value"), 60).lower()
    feature_type = _clean_text(props.get("type"), 40).lower()
    if osm_value in _GENERIC_OSM_VALUES:
        return None
    if osm_key == "place" and osm_value:
        return osm_value
    if osm_value:
        return osm_value.replace(" ", "_")
    return feature_type or None


def _parse_photon(
    feature: Any, *, index: int, requested_lang: str
) -> dict[str, Any] | None:
    """Convert one Photon GeoJSON feature into the shared place shape."""
    if not isinstance(feature, dict):
        return None
    props = feature.get("properties") if isinstance(feature.get("properties"), dict) else {}
    geometry = feature.get("geometry") if isinstance(feature.get("geometry"), dict) else {}
    coords_raw = geometry.get("coordinates")
    if not isinstance(coords_raw, (list, tuple)) or len(coords_raw) < 2:
        return None
    # GeoJSON coordinates are [longitude, latitude].
    coords = _valid_coords(coords_raw[1], coords_raw[0])
    if coords is None:
        return None

    code = str(
        props.get("countrycode") or props.get("country_code") or ""
    ).strip().upper()
    if code:
        if code != "IN":
            return None
    elif _normalize(props.get("country")) not in {"india", "bharat"}:
        return None

    lat, lng = coords
    name = _clean_text(
        props.get("name")
        or props.get("locality")
        or props.get("street")
        or props.get("city"),
        120,
    )
    if not name:
        return None

    state = _clean_text(props.get("state"), 100) or None
    district_raw = _clean_text(props.get("district") or props.get("county"), 100) or None
    city = _clean_text(props.get("city"), 100) or None
    area = _clean_text(props.get("locality") or props.get("suburb"), 100) or None
    country = _clean_text(props.get("country"), 80) or "India"

    if area and _normalize(area) == _normalize(name):
        area = None
    if city and _normalize(city) == _normalize(name):
        city = None
    district = district_raw
    if district and _normalize(district) in {
        _normalize(name),
        _normalize(city),
        _normalize(area),
    }:
        district = None

    # Clean, deduplicated display label: Name, Area/City, State, Country.
    primary_area = area or city or district
    secondary_area = (
        city
        if area and city and _normalize(city) != _normalize(area)
        else None
    )
    label = _compose_label([name, primary_area, secondary_area, state, country])
    if not label:
        label = name

    block = area or city
    if block and _normalize(block) in {
        _normalize(name),
        _normalize(district or ""),
    }:
        block = None

    osm_type = str(props.get("osm_type") or "").strip()
    osm_id = str(props.get("osm_id") or "").strip()
    if osm_type and osm_id:
        place_id = f"photon:{osm_type}{osm_id}"
    else:
        place_id = f"photon:{lat:.5f},{lng:.5f}"

    category = _clean_text(props.get("osm_key"), 40).lower() or "place"
    place_type = _photon_place_type(props)
    return {
        "place_id": place_id,
        "name": name,
        "label": label,
        "lat": round(lat, 5),
        "lng": round(lng, 5),
        "region": state,
        "state": state,
        "district": district or city,
        "block": block,
        "country": country,
        "country_code": "IN",
        "postcode": _clean_text(props.get("postcode"), 20) or None,
        "category": category,
        "type": place_type,
        "source": "photon",
        "name_hi": name if requested_lang == "hi" else None,
        "_importance": 0.0,
        "_population": 0,
        # Structured location hints used only for relevance ranking (stripped
        # from API output by _clean_output).
        "_street": _clean_text(props.get("street"), 120) or None,
        "_locality": area,
        "_city": city,
        # Preserve Photon's relevance order as a ranking signal.
        "_rank_bonus": max(0.0, float(PHOTON_REQUEST_LIMIT - index)),
    }


def _fetch_photon_once(
    query: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    params = {
        "q": query,
        "limit": min(30, max(PHOTON_REQUEST_LIMIT, limit)),
        # Photon rejects unsupported language codes (e.g. "hi"), so always ask
        # for its default English transliteration and filter to India via bbox.
        "lang": "en",
        "bbox": settings.photon_india_bbox,
    }
    url = f"{settings.photon_search_url}?{urlencode(params)}"
    payload = _http_get_json(
        url,
        settings.photon_timeout_seconds,
        headers={
            "Accept": "application/json",
            "User-Agent": settings.nominatim_user_agent,
        },
    )
    if not isinstance(payload, dict):
        return []
    features = payload.get("features")
    if not isinstance(features, list):
        return []
    parsed: list[dict[str, Any]] = []
    for index, feature in enumerate(features):
        place = _parse_photon(feature, index=index, requested_lang=language)
        if place is not None:
            parsed.append(place)
    return parsed


def _roman_variant_query(cleaned: str) -> str | None:
    """Turn a standalone digit ("Knowledge Park 3") into its Roman form ("III")."""
    if not re.search(r"\b[1-9]\b", cleaned):
        return None
    parts = re.split(r"(\b[1-9]\b)", cleaned)
    converted = "".join(_ROMAN_DIGITS.get(part, part) for part in parts)
    return converted if converted != cleaned else None


def _mentions_digit(places: list[dict[str, Any]], digit: str) -> bool:
    pattern = re.compile(rf"(?<!\d){re.escape(digit)}(?!\d)")
    return any(
        pattern.search(str(place.get("name") or ""))
        or pattern.search(str(place.get("label") or ""))
        for place in places
    )


def _fetch_photon_query(
    query: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    """Run one Photon query, retrying Roman numerals for digit landmarks."""
    results = _fetch_photon_once(query, limit=limit, language=language)
    # Indian landmarks often use Roman numerals ("Knowledge Park III"), while
    # people type digits ("Knowledge Park 3"). If none of Photon's matches
    # mention the digit, retry once with the Roman variant and merge.
    digits = re.findall(r"\b([1-9])\b", query)
    if digits:
        missing = [digit for digit in digits if not _mentions_digit(results, digit)]
        if missing:
            variant = _roman_variant_query(query)
            if variant:
                extra = _fetch_photon_once(variant, limit=limit, language=language)
                if extra:
                    results = results + extra
    return results


def _fetch_photon(
    cleaned: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    normalized = _normalize_query_typos(cleaned)
    results = _fetch_photon_query(normalized, limit=limit, language=language)
    # Keep the user's original wording as a fallback: some OSM features are
    # literally mapped with a misspelling ("... Engineering Collage").
    if not results and _normalize(normalized) != _normalize(cleaned):
        results = _fetch_photon_query(cleaned, limit=limit, language=language)
    return results


# ---------------------------------------------------------------------------
# OpenStreetMap Nominatim source
# ---------------------------------------------------------------------------
def _nominatim_place_type(row: dict[str, Any]) -> str | None:
    place_type = str(row.get("type") or "").strip().lower() or None
    addresstype = str(row.get("addresstype") or "").strip().lower() or None
    if place_type in {"administrative", "boundary"} and addresstype:
        return addresstype
    return place_type or addresstype


def _parse_nominatim(row: Any, *, language: str) -> dict[str, Any] | None:
    if not isinstance(row, dict):
        return None
    coords = _valid_coords(row.get("lat"), row.get("lon"))
    if coords is None:
        coords = _valid_coords(row.get("latitude"), row.get("longitude"))
    if coords is None:
        return None
    lat, lng = coords

    address = row.get("address") if isinstance(row.get("address"), dict) else {}
    country_code = str(address.get("country_code") or "").strip().upper()
    if country_code and country_code != "IN":
        return None
    country = _clean_text(address.get("country"), 80) or "India"
    if not country_code and _normalize(country) not in {"india", "bharat"}:
        return None

    category = _clean_text(row.get("category") or row.get("class"), 40).lower() or None
    place_type = _nominatim_place_type(row)
    if category not in {"place", "boundary"} and place_type not in _SETTLEMENT_TYPES:
        return None

    display = _clean_text(row.get("display_name"), 240)
    name = _clean_text(row.get("name"), 120)
    if not name:
        name = _clean_text(display.split(",", 1)[0], 120)
    if not name:
        return None

    state = _clean_text(
        address.get("state") or address.get("region") or address.get("province"), 100
    ) or None
    district = _clean_text(
        address.get("state_district")
        or address.get("district")
        or address.get("city_district"),
        100,
    ) or None
    block = _clean_text(
        address.get("county")
        or address.get("subdistrict")
        or address.get("municipality")
        or address.get("city"),
        100,
    ) or None
    # The city can duplicate the settlement name itself; keep it only when it
    # adds context (e.g. a village inside a larger city).
    if block and _normalize(block) == _normalize(name):
        block = None
    if block and district and _normalize(block) == _normalize(district):
        block = None

    label = display or _compose_label([name, block, district, state, country])
    if not label:
        label = name

    place_id_raw = row.get("place_id")
    osm_type = str(row.get("osm_type") or "").strip()
    osm_id = str(row.get("osm_id") or "").strip()
    if osm_type and osm_id:
        place_id = f"osm:{osm_type}{osm_id}"
    elif place_id_raw is not None:
        place_id = f"osm:{place_id_raw}"
    else:
        place_id = f"osm:{lat:.5f},{lng:.5f}"

    population = _as_int(row.get("population")) or 0
    importance = _as_float(row.get("importance")) or 0.0
    return {
        "place_id": place_id,
        "name": name,
        "label": label,
        "lat": round(lat, 5),
        "lng": round(lng, 5),
        "region": state,
        "state": state,
        "district": district,
        "block": block,
        "country": country,
        "country_code": "IN",
        "postcode": _clean_text(address.get("postcode"), 20) or None,
        "category": category,
        "type": place_type,
        "source": "openstreetmap",
        "name_hi": name if language == "hi" else None,
        "_importance": importance,
        "_population": population,
        # Ranking-only structured hints (stripped by _clean_output).
        "_street": _clean_text(address.get("road"), 120) or None,
        "_locality": _clean_text(
            address.get("suburb")
            or address.get("neighbourhood")
            or address.get("quarter"),
            100,
        )
        or None,
        "_city": _clean_text(
            address.get("city") or address.get("town") or address.get("village"), 100
        )
        or None,
    }


def _fetch_nominatim_raw(
    query: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    params = {
        "format": "jsonv2",
        "q": query,
        "limit": limit,
        "addressdetails": 1,
        "countrycodes": "in",
        "dedupe": 1,
        "accept-language": _accept_language(language),
    }
    url = f"{settings.nominatim_search_url}?{urlencode(params)}"
    _wait_for_rate_limit()
    payload = _http_get_json(
        url,
        settings.nominatim_timeout_seconds,
        headers={
            "User-Agent": settings.nominatim_user_agent,
            "Accept": "application/json",
            "Accept-Language": _accept_language(language),
        },
    )
    if not isinstance(payload, list):
        raise ValueError("Unexpected Nominatim response shape.")
    parsed: list[dict[str, Any]] = []
    for row in payload:
        place = _parse_nominatim(row, language=language)
        if place is not None:
            parsed.append(place)
    return parsed


def _fetch_nominatim_once_with_primary(
    query: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    results = _fetch_nominatim_raw(query, limit=limit, language=language)
    # A qualifier can be too strict for OSM (a village may be mapped without
    # its tehsil or district in the address). Retry once with just the primary
    # place name after applying the normal Nominatim throttle.
    if not results and "," in query:
        primary = _primary_query(query)
        if primary and _normalize(primary) != _normalize(query):
            results = _fetch_nominatim_raw(
                primary, limit=limit, language=language
            )
    return results


def _fetch_nominatim(
    cleaned: str, *, limit: int, language: str
) -> list[dict[str, Any]]:
    normalized = _normalize_query_typos(cleaned)
    results = _fetch_nominatim_once_with_primary(
        normalized, limit=limit, language=language
    )
    # Keep the original wording as a fallback for OSM names that literally
    # contain a misspelling.
    if not results and _normalize(normalized) != _normalize(cleaned):
        results = _fetch_nominatim_once_with_primary(
            cleaned, limit=limit, language=language
        )
    return results


# ---------------------------------------------------------------------------
# Region awareness (city / district / area / state mentions in a query)
# ---------------------------------------------------------------------------
# Row shape: (key, aliases, cities, state, nearby_cities)
# * aliases: phrases in the user's query that signal this region. Longer
#   phrases are matched first ("greater noida" beats "noida", "delhi ncr"
#   beats "delhi") and a matched phrase is consumed so overlapping mentions
#   never double-boost a result.
# * cities: place-hierarchy names that count as an exact match for the region
#   (checked against name, street, locality, city, block, district, state and
#   label). Empty for pure state/UT rows, which match place["state"] instead.
# * state: Indian state/UT that earns a smaller same-state boost.
# * nearby_cities: neighbouring cities that earn a small proximity boost.
_REGION_ROWS: tuple[
    tuple[
        str,
        tuple[str, ...],
        tuple[str, ...],
        str | None,
        tuple[str, ...],
    ],
    ...,
] = (
    # Delhi NCR
    (
        "greater_noida",
        (
            "greater noida",
            "greater noida west",
            "gautam buddha nagar",
            "gautam buddh nagar",
            "gb nagar",
            "noida extension",
            "knowledge park",
            "pari chowk",
            "surajpur",
            "dadri",
            "shafipur",
            "namoli",
        ),
        (
            "greater noida",
            "gautam buddha nagar",
            "gb nagar",
            "dadri",
            "surajpur",
            "knowledge park",
        ),
        "uttar pradesh",
        ("noida", "ghaziabad", "delhi"),
    ),
    (
        "noida",
        ("noida",),
        ("noida",),
        "uttar pradesh",
        ("greater noida", "ghaziabad", "gurugram", "gurgaon", "faridabad", "delhi"),
    ),
    (
        "delhi",
        ("delhi", "new delhi", "dilli"),
        ("delhi", "new delhi"),
        "delhi",
        ("noida", "greater noida", "ghaziabad", "gurugram", "gurgaon", "faridabad"),
    ),
    (
        "ncr",
        ("delhi ncr", "ncr", "national capital region"),
        (
            "delhi",
            "new delhi",
            "noida",
            "greater noida",
            "ghaziabad",
            "gurugram",
            "gurgaon",
            "faridabad",
        ),
        None,
        (),
    ),
    (
        "ghaziabad",
        ("ghaziabad",),
        ("ghaziabad",),
        "uttar pradesh",
        ("noida", "greater noida", "delhi", "meerut"),
    ),
    (
        "gurugram",
        ("gurugram", "gurgaon"),
        ("gurugram", "gurgaon"),
        "haryana",
        ("delhi", "faridabad", "noida"),
    ),
    (
        "faridabad",
        ("faridabad",),
        ("faridabad",),
        "haryana",
        ("delhi", "gurugram", "gurgaon", "noida"),
    ),
    ("meerut", ("meerut",), ("meerut",), "uttar pradesh", ("ghaziabad", "noida", "delhi")),
    # Bihar
    (
        "patna",
        (
            "patna",
            "kankarbagh",
            "patliputra",
            "danapur",
            "kurji",
            "kumhrar",
            "gulzarbagh",
        ),
        ("patna",),
        "bihar",
        ("bhagalpur",),
    ),
    ("bhagalpur", ("bhagalpur",), ("bhagalpur",), "bihar", ("patna",)),
    ("gaya", ("gaya", "bodh gaya", "bodhgaya"), ("gaya",), "bihar", ("patna",)),
    ("muzaffarpur", ("muzaffarpur",), ("muzaffarpur",), "bihar", ("patna",)),
    ("darbhanga", ("darbhanga",), ("darbhanga",), "bihar", ("patna",)),
    ("purnia", ("purnia",), ("purnia",), "bihar", ()),
    # Maharashtra
    (
        "mumbai",
        (
            "mumbai",
            "bombay",
            "bandra",
            "andheri",
            "goregaon",
            "juhu",
            "colaba",
            "worli",
            "powai",
            "thane",
            "navi mumbai",
        ),
        ("mumbai", "navi mumbai", "thane"),
        "maharashtra",
        ("pune", "navi mumbai", "thane"),
    ),
    (
        "pune",
        ("pune", "poona", "pimpri chinchwad"),
        ("pune", "pimpri chinchwad"),
        "maharashtra",
        ("mumbai", "thane", "navi mumbai"),
    ),
    ("nagpur", ("nagpur",), ("nagpur",), "maharashtra", ("pune", "nashik")),
    ("nashik", ("nashik", "nasik"), ("nashik",), "maharashtra", ("mumbai", "pune")),
    (
        "aurangabad",
        ("aurangabad", "chhatrapati sambhajinagar"),
        ("aurangabad", "chhatrapati sambhajinagar"),
        "maharashtra",
        ("pune", "nashik"),
    ),
    # Karnataka
    (
        "bengaluru",
        ("bengaluru", "bangalore", "bengalooru"),
        ("bengaluru", "bangalore"),
        "karnataka",
        ("mysuru", "mysore", "hubballi", "mangaluru"),
    ),
    ("mysuru", ("mysuru", "mysore"), ("mysuru", "mysore"), "karnataka", ("bengaluru", "bangalore")),
    (
        "mangaluru",
        ("mangaluru", "mangalore"),
        ("mangaluru", "mangalore"),
        "karnataka",
        ("bengaluru", "bangalore", "mysuru"),
    ),
    ("hubballi", ("hubballi", "hubli"), ("hubballi", "hubli"), "karnataka", ("bengaluru", "bangalore")),
    ("belagavi", ("belagavi", "belgaum"), ("belagavi", "belgaum"), "karnataka", ("hubballi", "hubli")),
    # Tamil Nadu & Puducherry
    (
        "chennai",
        ("chennai", "madras"),
        ("chennai",),
        "tamil nadu",
        ("coimbatore", "madurai", "puducherry", "pondicherry"),
    ),
    ("coimbatore", ("coimbatore", "kovai"), ("coimbatore",), "tamil nadu", ("chennai", "madurai")),
    ("madurai", ("madurai",), ("madurai",), "tamil nadu", ("chennai", "coimbatore")),
    (
        "tiruchirappalli",
        ("tiruchirappalli", "trichy", "tiruchirapalli"),
        ("tiruchirappalli",),
        "tamil nadu",
        ("chennai", "madurai"),
    ),
    ("salem", ("salem",), ("salem",), "tamil nadu", ("coimbatore", "chennai")),
    (
        "puducherry",
        ("puducherry", "pondicherry"),
        ("puducherry", "pondicherry"),
        "puducherry",
        ("chennai",),
    ),
    # West Bengal
    ("kolkata", ("kolkata", "calcutta"), ("kolkata",), "west bengal", ("howrah", "durgapur", "siliguri")),
    ("howrah", ("howrah",), ("howrah",), "west bengal", ("kolkata",)),
    ("durgapur", ("durgapur",), ("durgapur",), "west bengal", ("kolkata", "asansol")),
    ("asansol", ("asansol",), ("asansol",), "west bengal", ("durgapur", "kolkata")),
    ("siliguri", ("siliguri",), ("siliguri",), "west bengal", ("kolkata",)),
    # Telangana & Andhra Pradesh
    (
        "hyderabad",
        ("hyderabad", "secunderabad"),
        ("hyderabad", "secunderabad"),
        "telangana",
        ("warangal",),
    ),
    ("warangal", ("warangal",), ("warangal",), "telangana", ("hyderabad",)),
    ("visakhapatnam", ("visakhapatnam", "vizag"), ("visakhapatnam",), "andhra pradesh", ("vijayawada",)),
    ("vijayawada", ("vijayawada",), ("vijayawada",), "andhra pradesh", ("visakhapatnam", "guntur")),
    ("guntur", ("guntur",), ("guntur",), "andhra pradesh", ("vijayawada",)),
    ("tirupati", ("tirupati",), ("tirupati",), "andhra pradesh", ("chennai",)),
    # Gujarat
    ("ahmedabad", ("ahmedabad", "amdavad"), ("ahmedabad",), "gujarat", ("gandhinagar", "vadodara", "surat")),
    ("gandhinagar", ("gandhinagar",), ("gandhinagar",), "gujarat", ("ahmedabad",)),
    ("surat", ("surat",), ("surat",), "gujarat", ("ahmedabad", "vadodara")),
    ("vadodara", ("vadodara", "baroda"), ("vadodara", "baroda"), "gujarat", ("ahmedabad", "surat")),
    ("rajkot", ("rajkot",), ("rajkot",), "gujarat", ("ahmedabad",)),
    # Rajasthan
    ("jaipur", ("jaipur",), ("jaipur",), "rajasthan", ("ajmer", "kota", "delhi")),
    ("jodhpur", ("jodhpur",), ("jodhpur",), "rajasthan", ("jaipur",)),
    ("udaipur", ("udaipur",), ("udaipur",), "rajasthan", ("jaipur",)),
    ("kota", ("kota",), ("kota",), "rajasthan", ("jaipur",)),
    ("ajmer", ("ajmer",), ("ajmer",), "rajasthan", ("jaipur",)),
    # Uttar Pradesh
    ("lucknow", ("lucknow",), ("lucknow",), "uttar pradesh", ("kanpur", "varanasi", "prayagraj", "delhi")),
    ("kanpur", ("kanpur",), ("kanpur",), "uttar pradesh", ("lucknow",)),
    (
        "varanasi",
        ("varanasi", "banaras", "benares", "kashi"),
        ("varanasi",),
        "uttar pradesh",
        ("prayagraj", "patna"),
    ),
    ("prayagraj", ("prayagraj", "allahabad"), ("prayagraj", "allahabad"), "uttar pradesh", ("varanasi", "lucknow")),
    ("agra", ("agra",), ("agra",), "uttar pradesh", ("mathura", "delhi", "noida")),
    ("mathura", ("mathura", "vrindavan"), ("mathura", "vrindavan"), "uttar pradesh", ("agra",)),
    ("gorakhpur", ("gorakhpur",), ("gorakhpur",), "uttar pradesh", ("lucknow", "patna")),
    ("bareilly", ("bareilly",), ("bareilly",), "uttar pradesh", ("lucknow",)),
    ("aligarh", ("aligarh",), ("aligarh",), "uttar pradesh", ("agra", "mathura", "delhi")),
    # Madhya Pradesh
    ("bhopal", ("bhopal",), ("bhopal",), "madhya pradesh", ("indore", "ujjain")),
    ("indore", ("indore",), ("indore",), "madhya pradesh", ("bhopal", "ujjain")),
    ("gwalior", ("gwalior",), ("gwalior",), "madhya pradesh", ("agra", "bhopal")),
    ("jabalpur", ("jabalpur",), ("jabalpur",), "madhya pradesh", ("bhopal",)),
    ("ujjain", ("ujjain",), ("ujjain",), "madhya pradesh", ("indore", "bhopal")),
    # Kerala
    (
        "kochi",
        ("kochi", "cochin", "ernakulam"),
        ("kochi", "ernakulam"),
        "kerala",
        ("thiruvananthapuram", "thrissur", "kozhikode"),
    ),
    (
        "thiruvananthapuram",
        ("thiruvananthapuram", "trivandrum"),
        ("thiruvananthapuram",),
        "kerala",
        ("kochi", "kollam"),
    ),
    ("kozhikode", ("kozhikode", "calicut"), ("kozhikode",), "kerala", ("kochi", "thrissur")),
    ("thrissur", ("thrissur", "trichur"), ("thrissur",), "kerala", ("kochi", "kozhikode")),
    ("kollam", ("kollam", "quilon"), ("kollam",), "kerala", ("thiruvananthapuram", "kochi")),
    # Chandigarh, Punjab & Himachal Pradesh
    (
        "chandigarh",
        ("chandigarh",),
        ("chandigarh",),
        "chandigarh",
        ("mohali", "panchkula", "ludhiana", "delhi"),
    ),
    ("mohali", ("mohali", "sas nagar"), ("mohali",), "punjab", ("chandigarh", "ludhiana")),
    ("amritsar", ("amritsar",), ("amritsar",), "punjab", ("jalandhar", "ludhiana", "chandigarh")),
    ("ludhiana", ("ludhiana",), ("ludhiana",), "punjab", ("jalandhar", "amritsar", "chandigarh")),
    ("jalandhar", ("jalandhar",), ("jalandhar",), "punjab", ("ludhiana", "amritsar")),
    ("dehradun", ("dehradun", "doon"), ("dehradun",), "uttarakhand", ("haridwar", "rishikesh")),
    ("haridwar", ("haridwar", "hardwar"), ("haridwar",), "uttarakhand", ("dehradun", "rishikesh")),
    ("rishikesh", ("rishikesh",), ("rishikesh",), "uttarakhand", ("haridwar", "dehradun")),
    ("shimla", ("shimla", "simla"), ("shimla",), "himachal pradesh", ("chandigarh", "dharamshala", "manali")),
    ("dharamshala", ("dharamshala", "dharamsala"), ("dharamshala",), "himachal pradesh", ("shimla", "manali")),
    ("manali", ("manali",), ("manali",), "himachal pradesh", ("shimla", "dharamshala")),
    # Jammu & Kashmir
    ("jammu", ("jammu",), ("jammu",), "jammu and kashmir", ("srinagar", "amritsar")),
    ("srinagar", ("srinagar",), ("srinagar",), "jammu and kashmir", ("jammu",)),
    # Jharkhand, Chhattisgarh & Odisha
    ("ranchi", ("ranchi",), ("ranchi",), "jharkhand", ("jamshedpur", "dhanbad", "patna")),
    ("jamshedpur", ("jamshedpur", "tatanagar"), ("jamshedpur",), "jharkhand", ("ranchi", "dhanbad")),
    ("dhanbad", ("dhanbad",), ("dhanbad",), "jharkhand", ("ranchi", "jamshedpur")),
    ("raipur", ("raipur",), ("raipur",), "chhattisgarh", ("bilaspur",)),
    ("bilaspur", ("bilaspur",), ("bilaspur",), "chhattisgarh", ("raipur",)),
    ("bhubaneswar", ("bhubaneswar", "bhubaneshwar"), ("bhubaneswar",), "odisha", ("cuttack", "puri")),
    ("cuttack", ("cuttack",), ("cuttack",), "odisha", ("bhubaneswar",)),
    ("puri", ("puri",), ("puri",), "odisha", ("bhubaneswar",)),
    # North East & Goa
    ("guwahati", ("guwahati", "gauhati"), ("guwahati",), "assam", ("shillong", "dibrugarh")),
    ("dibrugarh", ("dibrugarh",), ("dibrugarh",), "assam", ("guwahati",)),
    ("shillong", ("shillong",), ("shillong",), "meghalaya", ("guwahati",)),
    ("imphal", ("imphal",), ("imphal",), "manipur", ()),
    ("aizawl", ("aizawl",), ("aizawl",), "mizoram", ("imphal",)),
    ("kohima", ("kohima",), ("kohima",), "nagaland", ("imphal",)),
    ("agartala", ("agartala",), ("agartala",), "tripura", ("guwahati",)),
    ("gangtok", ("gangtok",), ("gangtok",), "sikkim", ("siliguri",)),
    ("itanagar", ("itanagar",), ("itanagar",), "arunachal pradesh", ("guwahati",)),
    ("panaji", ("panaji", "panjim"), ("panaji", "panjim"), "goa", ("margao",)),
)

# State/UT names: typing a state boosts results in it even without a city.
# Entries whose key is already a city row (Delhi, Chandigarh, Puducherry) are
# skipped because those rows already carry the state field.
_INDIAN_STATE_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("andhra pradesh", ("andhra pradesh", "andhra")),
    ("arunachal pradesh", ("arunachal pradesh", "arunachal")),
    ("assam", ("assam",)),
    ("bihar", ("bihar",)),
    ("chhattisgarh", ("chhattisgarh", "chattisgarh")),
    ("goa", ("goa",)),
    ("gujarat", ("gujarat",)),
    ("haryana", ("haryana",)),
    ("himachal pradesh", ("himachal pradesh", "himachal")),
    ("jharkhand", ("jharkhand",)),
    ("karnataka", ("karnataka",)),
    ("kerala", ("kerala",)),
    ("madhya pradesh", ("madhya pradesh",)),
    ("maharashtra", ("maharashtra",)),
    ("manipur", ("manipur",)),
    ("meghalaya", ("meghalaya",)),
    ("mizoram", ("mizoram",)),
    ("nagaland", ("nagaland",)),
    ("odisha", ("odisha", "orissa")),
    ("punjab", ("punjab",)),
    ("rajasthan", ("rajasthan",)),
    ("sikkim", ("sikkim",)),
    ("tamil nadu", ("tamil nadu", "tamilnadu")),
    ("telangana", ("telangana",)),
    ("tripura", ("tripura",)),
    ("uttar pradesh", ("uttar pradesh",)),
    ("uttarakhand", ("uttarakhand", "uttaranchal")),
    ("west bengal", ("west bengal",)),
    ("delhi", ("delhi",)),
    ("jammu and kashmir", ("jammu and kashmir",)),
    ("ladakh", ("ladakh",)),
    ("chandigarh", ("chandigarh",)),
    ("puducherry", ("puducherry",)),
    ("andaman and nicobar islands", ("andaman and nicobar islands", "andaman")),
    ("lakshadweep", ("lakshadweep",)),
    (
        "dadra and nagar haveli and daman and diu",
        ("dadra and nagar haveli", "daman and diu"),
    ),
)

_REGION_FULL_BONUS = 55.0
_REGION_SAME_STATE_BONUS = 14.0
_REGION_NEARBY_BONUS = 10.0


def _make_region_entry(
    key: str,
    aliases: tuple[str, ...],
    cities: tuple[str, ...],
    state: str | None,
    nearby: tuple[str, ...],
) -> dict[str, Any]:
    def to_phrases(values: tuple[str, ...]) -> tuple[tuple[str, ...], ...]:
        phrases: list[tuple[str, ...]] = []
        for value in values:
            tokens = tuple(_match_tokens(value))
            if tokens and tokens not in phrases:
                phrases.append(tokens)
        return tuple(phrases)

    return {
        "key": key,
        "aliases": to_phrases(aliases),
        "cities": to_phrases(cities),
        "state": tuple(_match_tokens(state)) if state else (),
        "nearby": to_phrases(nearby),
    }


def _build_region_alias_index() -> list[tuple[tuple[str, ...], dict[str, Any]]]:
    entries: list[dict[str, Any]] = []
    city_keys: set[str] = set()
    for key, aliases, cities, state, nearby in _REGION_ROWS:
        city_keys.add(key)
        entries.append(_make_region_entry(key, aliases, cities, state, nearby))
    for state, aliases in _INDIAN_STATE_ALIASES:
        if state in city_keys:
            continue
        entries.append(
            _make_region_entry(
                f"state:{state.replace(' ', '_')}", aliases, (), state, ()
            )
        )
    index: list[tuple[tuple[str, ...], dict[str, Any]]] = []
    for entry in entries:
        for alias in entry["aliases"]:
            index.append((alias, entry))
    # Longest phrases win: "greater noida" before "noida", "delhi ncr"
    # before "delhi" and "ncr".
    index.sort(
        key=lambda item: (len(item[0]), sum(len(token) for token in item[0])),
        reverse=True,
    )
    return index


_REGION_ALIAS_INDEX = _build_region_alias_index()


def _contains_phrase(
    haystack: list[str] | tuple[str, ...], phrase: tuple[str, ...]
) -> bool:
    size = len(phrase)
    if not size or size > len(haystack):
        return False
    if size == 1:
        return phrase[0] in haystack
    for start in range(len(haystack) - size + 1):
        if tuple(haystack[start : start + size]) == phrase:
            return True
    return False


def _scan_query_regions(
    query_tokens: list[str],
) -> tuple[list[dict[str, Any]], set[int]]:
    """Match region aliases in the tokenised query.

    Returns the matched region entries and the query token positions they
    consumed, so overlapping aliases never double-boost and consumed tokens
    (e.g. "park" in "Knowledge Park") are not mistaken for POI intent.
    """
    if not query_tokens:
        return [], set()
    consumed = [False] * len(query_tokens)
    found: list[dict[str, Any]] = []
    for alias_tokens, entry in _REGION_ALIAS_INDEX:
        size = len(alias_tokens)
        if size > len(query_tokens):
            continue
        for start in range(len(query_tokens) - size + 1):
            if any(consumed[start : start + size]):
                continue
            if tuple(query_tokens[start : start + size]) == alias_tokens:
                for position in range(start, start + size):
                    consumed[position] = True
                found.append(entry)
                break
    return found, {index for index, flag in enumerate(consumed) if flag}


def _detect_query_regions(cleaned: str) -> list[dict[str, Any]]:
    """Return gazetteer regions explicitly mentioned in the query."""
    found, _consumed = _scan_query_regions(_match_tokens(cleaned))
    return found


def _query_rank_context(cleaned: str) -> dict[str, Any]:
    """Precompute the typo-corrected query, regions and consumed tokens."""
    normalized = _normalize_query_typos(cleaned)
    query_tokens = _match_tokens(normalized)
    regions, consumed_positions = _scan_query_regions(query_tokens)
    return {
        "query": normalized,
        "tokens": query_tokens,
        "regions": regions,
        "consumed_tokens": frozenset(
            query_tokens[position] for position in consumed_positions
        ),
    }


def _place_location_tokens(place: dict[str, Any]) -> list[str]:
    """Tokens from every location field a result exposes."""
    parts = [
        place.get("label"),
        place.get("block"),
        place.get("district"),
        place.get("state"),
        place.get("postcode"),
        place.get("_street"),
        place.get("_locality"),
        place.get("_city"),
    ]
    return _match_tokens(" ".join(str(part) for part in parts if part))


def _place_region_tokens(place: dict[str, Any]) -> list[str]:
    """Location tokens used to match a query's city/area/state.

    Deliberately excludes the place's own name: "Delhi Public School, Patna"
    must not satisfy a "Delhi" query through its name, and Technopolis
    Knowledge Park in Mumbai must not count as Greater Noida. Label tokens
    that are not part of the name are kept as a fallback for sources without
    structured locality fields.
    """
    name_tokens = set(_match_tokens(place.get("name")))
    label_tokens = [
        token
        for token in _match_tokens(place.get("label"))
        if token not in name_tokens
    ]
    parts = [
        place.get("block"),
        place.get("district"),
        place.get("state"),
        place.get("postcode"),
        place.get("_street"),
        place.get("_locality"),
        place.get("_city"),
    ]
    tokens = _match_tokens(" ".join(str(part) for part in parts if part))
    return list(dict.fromkeys(tokens + label_tokens))


def _region_bonus(
    place: dict[str, Any], regions: list[dict[str, Any]]
) -> float:
    if not regions:
        return 0.0
    location_tokens = _place_region_tokens(place)
    name_tokens = tuple(_match_tokens(place.get("name")))
    state_tokens = tuple(_match_tokens(place.get("state")))
    best = 0.0
    for entry in regions:
        cities = entry["cities"]
        state = entry["state"]
        if cities and any(
            _contains_phrase(location_tokens, city) or name_tokens == city
            for city in cities
        ):
            return _REGION_FULL_BONUS
        if state and state_tokens and state_tokens == state:
            if not cities:
                return _REGION_FULL_BONUS
            best = max(best, _REGION_SAME_STATE_BONUS)
            continue
        if entry["nearby"] and any(
            _contains_phrase(location_tokens, nearby)
            for nearby in entry["nearby"]
        ):
            best = max(best, _REGION_NEARBY_BONUS)
    return best


# ---------------------------------------------------------------------------
# Token relevance, POI intent and scoring
# ---------------------------------------------------------------------------
_POI_INTENT_TYPES: dict[str, frozenset[str]] = {
    "college": frozenset(
        {
            "college",
            "university",
            "school",
            "educational_institution",
            "education",
            "college_university",
        }
    ),
    "university": frozenset({"university", "college", "institute"}),
    "institute": frozenset(
        {"institute", "college", "university", "educational_institution", "education"}
    ),
    "school": frozenset({"school", "college", "kindergarten", "high_school", "education"}),
    "hospital": frozenset(
        {"hospital", "clinic", "doctors", "health_centre", "nursing_home"}
    ),
    "station": frozenset(
        {
            "station",
            "railway_station",
            "train_station",
            "bus_stop",
            "bus_station",
            "subway_entrance",
            "halt",
            "tram_stop",
            "metro_station",
        }
    ),
    "park": frozenset({"park", "garden", "playground", "sports_centre", "theme_park"}),
    "mall": frozenset(
        {"mall", "shopping_centre", "shopping_mall", "supermarket", "department_store"}
    ),
    "market": frozenset({"market", "marketplace", "mall"}),
    "temple": frozenset({"temple", "hindu_temple", "place_of_worship"}),
    "mosque": frozenset({"mosque", "place_of_worship"}),
    "church": frozenset({"church", "place_of_worship"}),
    "hotel": frozenset({"hotel", "guest_house", "motel", "hostel"}),
    "airport": frozenset({"airport", "aerodrome", "terminal"}),
    "bank": frozenset({"bank", "atm"}),
}


def _significant_query_tokens(query: str) -> list[str]:
    tokens: list[str] = []
    for token in _match_tokens(query):
        if token in _STOPWORDS:
            continue
        if len(token) < 2 and not token.isdigit():
            continue
        if token not in tokens:
            tokens.append(token)
    return tokens


def _query_token_weight(token: str) -> float:
    if token in _GENERIC_QUERY_TOKENS or token.rstrip("s") in _GENERIC_QUERY_TOKENS:
        return 0.5
    return 1.0


def _poi_intent_targets(tokens: list[str]) -> frozenset[str]:
    targets: set[str] = set()
    for token in tokens:
        for key in (token, token.rstrip("s")):
            mapped = _POI_INTENT_TYPES.get(key)
            if mapped:
                targets.update(mapped)
    return frozenset(targets)


def _bounded_edit_distance(first: str, second: str, max_distance: int) -> int:
    if first == second:
        return 0
    if abs(len(first) - len(second)) > max_distance:
        return max_distance + 1
    previous = list(range(len(second) + 1))
    for row, char_a in enumerate(first, 1):
        current = [row]
        row_min = row
        for column, char_b in enumerate(second, 1):
            cost = 0 if char_a == char_b else 1
            value = min(
                previous[column] + 1,
                current[column - 1] + 1,
                previous[column - 1] + cost,
            )
            current.append(value)
            if value < row_min:
                row_min = value
        if row_min > max_distance:
            return max_distance + 1
        previous = current
    return previous[-1]


def _token_match_quality(token: str, candidate_tokens: list[str]) -> float:
    """How well one query token matches a result's text tokens (0..1)."""
    if token in candidate_tokens:
        return 1.0
    # Roman numerals stand in for digits ("Knowledge Park 3" -> "... III").
    if token.isdigit() and token in _ROMAN_DIGITS:
        if _ROMAN_DIGITS[token].lower() in candidate_tokens:
            return 1.0
    roman_digit = _ROMAN_TO_DIGIT.get(token)
    if roman_digit and roman_digit in candidate_tokens:
        return 1.0
    if len(token) < 4:
        return 0.0
    # Prefix / substring matches for partial names ("eng" -> engineering,
    # "tech" -> technology) and shortened words.
    best = 0.0
    for candidate in candidate_tokens:
        if len(candidate) < 4:
            continue
        if candidate.startswith(token) or token.startswith(candidate):
            best = max(best, 0.8)
        elif len(token) >= 5 and (
            token in candidate or (len(candidate) >= 5 and candidate in token)
        ):
            best = max(best, 0.65)
    if best >= 0.8:
        return best
    # Small edit-distance allowance for typos outside the dictionary.
    max_distance = 1 if len(token) <= 7 else 2
    for candidate in candidate_tokens:
        if len(candidate) < 5 or abs(len(candidate) - len(token)) > max_distance:
            continue
        if _bounded_edit_distance(token, candidate, max_distance) <= max_distance:
            best = max(best, 0.72)
    return best


def _place_context_tokens(place: dict[str, Any]) -> list[str]:
    """All searchable tokens for a result: name, street, locality, city, state."""
    name_tokens = _match_tokens(place.get("name"))
    location_tokens = _place_location_tokens(place)
    return list(dict.fromkeys(name_tokens + location_tokens))


def _score(
    place: dict[str, Any],
    cleaned: str,
    context: dict[str, Any] | None = None,
) -> float:
    if context is None:
        context = _query_rank_context(cleaned)
    query = context["query"]
    regions = context["regions"]
    primary = _primary_query(query)
    query_tokens = _significant_query_tokens(query)
    primary_tokens = _significant_query_tokens(primary)
    context_tokens = _place_context_tokens(place)
    name_tokens = _match_tokens(place.get("name"))
    location_tokens = _place_location_tokens(place)
    name_norm = " ".join(name_tokens)
    primary_norm = " ".join(primary_tokens)
    combined_norm = " ".join(context_tokens)

    score = 0.0
    # 1. Whole-name / phrase matching.
    if name_norm and name_norm == primary_norm:
        score += 64.0
    elif name_norm and primary_norm and (
        name_norm.startswith(primary_norm) or primary_norm.startswith(name_norm)
    ):
        score += 44.0
    elif primary_norm and len(primary_norm) >= 3 and primary_norm in combined_norm:
        score += 28.0

    # 2. Weighted token coverage across name, street, locality, city and state.
    # Name matches weigh slightly more than a match buried in the hierarchy
    # ("Knowledge Park III" should beat a random park inside that district).
    if query_tokens:
        total_weight = 0.0
        matched_weight = 0.0
        all_matched = True
        for token in query_tokens:
            weight = _query_token_weight(token)
            total_weight += weight
            quality = max(
                _token_match_quality(token, name_tokens),
                _token_match_quality(token, location_tokens) * 0.9,
            )
            if quality <= 0.0:
                all_matched = False
            matched_weight += weight * quality
        coverage = matched_weight / total_weight if total_weight else 0.0
        score += 56.0 * coverage
        if all_matched:
            score += 12.0

    # 3. City / district / area / state mentioned in the query.
    score += _region_bonus(place, regions)

    # 4. Type, explicit POI intent and source signals.
    place_type = str(place.get("type") or "").lower()
    consumed_tokens = context.get("consumed_tokens", frozenset())
    poi_targets = _poi_intent_targets(
        [token for token in query_tokens if token not in consumed_tokens]
    )
    type_priority = float(_TYPE_PRIORITY.get(place_type, 4))
    if poi_targets:
        if place_type in poi_targets:
            score += 18.0
        if place_type in _SETTLEMENT_TYPES:
            # The user asked for an institution/landmark (college, hospital,
            # station...), so a settlement that merely shares the city name
            # must not outrank an actual matching place.
            type_priority *= 0.3
    score += type_priority
    source = place.get("source")
    if source == "openstreetmap":
        score += 2.5
    elif source == "photon":
        # Keep a light version of Photon's own relevance order as a
        # tie-breaker; our typo/region/token scoring should dominate it.
        score += min(10.0, (_as_float(place.get("_rank_bonus")) or 0.0) * 0.6)

    population = _as_int(place.get("_population")) or 0
    if population > 0:
        score += min(12.0, math.log10(population + 1) * 2.2)
    importance = _as_float(place.get("_importance")) or 0.0
    if importance > 0:
        score += min(5.0, importance * 5.0)
    return score


def _names_compatible(first: dict[str, Any], second: dict[str, Any]) -> bool:
    a = _normalize(first.get("name"))
    b = _normalize(second.get("name"))
    if not a or not b:
        return False
    if a == b:
        return True
    # "Patna" vs "Patna district" / "Patna Rural" can be the same settlement.
    return (
        len(min(a, b, key=len)) >= 4
        and (a in b or b in a)
        and abs(len(a) - len(b)) <= 12
    )


def _merge_missing(primary: dict[str, Any], other: dict[str, Any]) -> None:
    for field in (
        "state",
        "region",
        "district",
        "block",
        "postcode",
        "category",
        "type",
        "name_hi",
        "_street",
        "_locality",
        "_city",
    ):
        if not primary.get(field) and other.get(field):
            primary[field] = other[field]
    if not primary.get("label") and other.get("label"):
        primary["label"] = other["label"]


def _merge_and_rank(
    candidates: list[dict[str, Any]], cleaned: str, limit: int
) -> list[dict[str, Any]]:
    context = _query_rank_context(cleaned)
    scores = {id(place): _score(place, cleaned, context) for place in candidates}
    scored = sorted(
        ((scores[id(place)], place) for place in candidates),
        key=lambda item: (
            item[0],
            _SOURCE_PRIORITY.get(item[1].get("source"), 0),
            item[1].get("name", ""),
        ),
        reverse=True,
    )
    accepted: list[tuple[float, dict[str, Any]]] = []
    for score, place in scored:
        duplicate_index: int | None = None
        for index, (existing_score, existing) in enumerate(accepted):
            same_id = existing.get("place_id") == place.get("place_id")
            close = (
                haversine_km(
                    float(existing["lat"]),
                    float(existing["lng"]),
                    float(place["lat"]),
                    float(place["lng"]),
                )
                <= 5.0
                and _names_compatible(existing, place)
            )
            if same_id or close:
                duplicate_index = index
                break
        if duplicate_index is None:
            accepted.append((score, place))
            continue
        existing_score, existing = accepted[duplicate_index]
        # Prefer the richer entry (Nominatim usually has the finer hierarchy)
        # but never lose a better score from the other source.
        new_priority = _SOURCE_PRIORITY.get(place.get("source"), 0)
        existing_priority = _SOURCE_PRIORITY.get(existing.get("source"), 0)
        if new_priority > existing_priority:
            _merge_missing(place, existing)
            accepted[duplicate_index] = (max(score, existing_score), place)
        else:
            _merge_missing(existing, place)
            accepted[duplicate_index] = (max(score, existing_score), existing)

    merged = [place for _score, place in accepted]
    merged.sort(
        key=lambda place: (
            _score(place, cleaned, context),
            _SOURCE_PRIORITY.get(place.get("source"), 0),
            place.get("name", ""),
        ),
        reverse=True,
    )
    return merged[:limit]


def _clean_output(place: dict[str, Any]) -> dict[str, Any]:
    cleaned = {key: value for key, value in place.items() if not key.startswith("_")}
    # name_hi is an internal hint only; keep all public fields aligned.
    cleaned.pop("name_hi", None)
    return cleaned


def _run_source(
    fn, *args: Any, **kwargs: Any
) -> tuple[bool, list[dict[str, Any]]]:
    try:
        return True, list(fn(*args, **kwargs))
    except Exception as exc:  # noqa: BLE001 — one failing source must never break search
        logger.warning(
            "Place source %s failed: %s", getattr(fn, "__name__", fn), exc
        )
        return False, []


def _store_cache(
    key: tuple[str, str, int],
    results: list[dict[str, Any]],
    meta: dict[str, Any],
) -> None:
    with _cache_lock:
        if len(_cache) >= MAX_CACHE_ENTRIES:
            _cache.clear()
        _cache[key] = (
            time.monotonic() + max(1, settings.place_search_cache_ttl_seconds),
            results,
            meta,
        )


def search_places_with_meta(
    query: str, *, count: int = DEFAULT_RESULTS, language: str = "en"
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Search Indian places, preferring Photon and falling back to OSM.

    Photon (fuzzy, landmark-ready, India-bbox biased) answers first. When it
    returns no usable Indian result or fails, OpenStreetMap Nominatim and
    Open-Meteo are queried and merged as before.

    Returns ``(results, meta)`` where ``meta`` contains the sources that
    answered and whether a source was degraded/unavailable.
    """
    cleaned = " ".join(str(query or "").split())[:120]
    if len(cleaned) < 2:
        return [], {"sources": [], "degraded": False}
    lang = _language(language)
    limit = max(1, min(int(count), MAX_RESULTS))
    key = (cleaned.casefold(), lang, limit)
    now = time.monotonic()

    with _cache_lock:
        cached = _cache.get(key)
    if cached is not None and now < cached[0]:
        return [dict(item) for item in cached[1]], dict(cached[2])

    # Primary source: Photon.
    photon_ok, photon_results = _run_source(
        _fetch_photon, cleaned, limit=limit, language=lang
    )
    if photon_results:
        merged = _merge_and_rank(photon_results, cleaned, limit)
        results = [_clean_output(place) for place in merged]
        meta = {"sources": ["photon"], "degraded": not photon_ok}
        _store_cache(key, results, meta)
        return results, meta

    # Automatic fallback: Open-Meteo + Nominatim (merged as before).
    with ThreadPoolExecutor(max_workers=2, thread_name_prefix="place-search") as pool:
        om_future = pool.submit(
            _run_source,
            _fetch_open_meteo,
            cleaned,
            limit=limit,
            lang=lang,
        )
        osm_future = pool.submit(
            _run_source,
            _fetch_nominatim,
            cleaned,
            limit=NOMINATIM_REQUEST_LIMIT,
            language=lang,
        )
        om_ok, om_results = om_future.result()
        osm_ok, osm_results = osm_future.result()

    sources_ok: list[str] = []
    if om_ok:
        sources_ok.append("open_meteo")
    if osm_ok:
        sources_ok.append("openstreetmap")
    if not sources_ok:
        raise GeocodeServiceError("Place search is temporarily unavailable.")

    merged = _merge_and_rank(om_results + osm_results, cleaned, limit)
    results = [_clean_output(place) for place in merged]
    meta = {
        "sources": sorted(sources_ok),
        "degraded": len(sources_ok) < 2 or not photon_ok,
    }
    _store_cache(key, results, meta)
    return results, meta


def search_places(
    query: str, *, count: int = DEFAULT_RESULTS, language: str = "en"
) -> list[dict[str, Any]]:
    """Return ranked place suggestions (list shape used by existing routers)."""
    results, _meta = search_places_with_meta(
        query, count=count, language=language
    )
    return results


def search_route_places(
    query: str, *, count: int = DEFAULT_RESULTS, language: str = "en"
) -> list[dict[str, Any]]:
    """Backward-compatible route-planner alias returning the unified shape."""
    return search_places(query, count=count, language=language)


# ---------------------------------------------------------------------------
# Reverse geocoding (GPS / map point -> human-readable village/town label)
# ---------------------------------------------------------------------------
_REVERSE_SETTLEMENT_KEYS: tuple[tuple[str, str], ...] = (
    ("village", "village"),
    ("hamlet", "hamlet"),
    ("isolated_dwelling", "hamlet"),
    ("suburb", "suburb"),
    ("neighbourhood", "neighbourhood"),
    ("quarter", "quarter"),
    ("locality", "locality"),
    ("town", "town"),
    ("city", "city"),
    ("municipality", "town"),
    ("city_district", "city_district"),
    ("county", "county"),
    ("state_district", "district"),
)


def _parse_reverse_nominatim(
    payload: dict[str, Any],
    *,
    lat: float,
    lng: float,
    language: str,
) -> dict[str, Any] | None:
    """Parse a Nominatim reverse response into the shared place shape.

    Unlike forward search (which only keeps settlements), reverse lookup may
    return a street/building; in that case the surrounding village, suburb or
    town from ``address`` is used as the concise name.
    """
    address = payload.get("address") if isinstance(payload.get("address"), dict) else {}
    display = _clean_text(payload.get("display_name"), 240)

    name: str | None = None
    place_type: str | None = None
    for key, mapped_type in _REVERSE_SETTLEMENT_KEYS:
        candidate = _clean_text(address.get(key), 120)
        if candidate:
            name = candidate
            place_type = mapped_type
            break
    from_settlement = bool(name)
    if not name:
        name = _clean_text(payload.get("name"), 120)
    if not name and display:
        # Skip street/building prefixes to find a useful short label.
        for segment in [part.strip() for part in display.split(",")]:
            if segment and not segment.isdigit():
                name = _clean_text(segment, 120)
                break
    if not name:
        return None

    country = _clean_text(address.get("country"), 80) or None
    country_code = str(address.get("country_code") or "").strip().upper() or None
    state = _clean_text(
        address.get("state") or address.get("region") or address.get("province"), 100
    ) or None
    district = _clean_text(
        address.get("state_district")
        or address.get("district")
        or address.get("city_district"),
        100,
    ) or None
    block = _clean_text(
        address.get("county")
        or address.get("subdistrict")
        or address.get("municipality")
        or address.get("city"),
        100,
    ) or None
    if block and _normalize(block) in {_normalize(name), _normalize(district)}:
        block = None

    osm_type = str(payload.get("osm_type") or "").strip()
    osm_id = str(payload.get("osm_id") or "").strip()
    if osm_type and osm_id:
        place_id = f"osm:{osm_type}{osm_id}"
    elif payload.get("place_id") is not None:
        place_id = f"osm:{payload['place_id']}"
    else:
        place_id = f"osm:{lat:.5f},{lng:.5f}"

    label = display or _compose_label([name, block, district, state, country]) or name
    return {
        "place_id": place_id,
        "name": name,
        "label": label,
        "lat": round(lat, 5),
        "lng": round(lng, 5),
        "region": state,
        "state": state,
        "district": district,
        "block": block,
        "country": country,
        "country_code": country_code,
        "postcode": _clean_text(address.get("postcode"), 20) or None,
        "category": (
            "place"
            if from_settlement
            else _clean_text(payload.get("category") or payload.get("class"), 40)
            or "place"
        ),
        "type": place_type or _clean_text(payload.get("type"), 40) or None,
        "source": "openstreetmap",
        "name_hi": name if language == "hi" else None,
    }


def reverse_place(
    lat: float, lng: float, *, language: str = "en"
) -> dict[str, Any] | None:
    """Resolve coordinates to the nearest Indian settlement using Nominatim."""
    coords = _valid_coords(lat, lng)
    if coords is None:
        raise GeocodeServiceError("Invalid coordinates.")
    lat_value, lng_value = coords
    lang = _language(language)
    key = (round(lat_value, 5), round(lng_value, 5), lang)
    now = time.monotonic()
    with _cache_lock:
        cached = _reverse_cache.get(key)
    if cached is not None and now < cached[0]:
        return dict(cached[1]) if cached[1] is not None else None

    params = {
        "format": "jsonv2",
        "lat": f"{lat_value:.5f}",
        "lon": f"{lng_value:.5f}",
        # Zoom 14 resolves the neighbourhood/suburb/village around the point
        # while still returning city, district and state context.
        "zoom": 14,
        "addressdetails": 1,
        "countrycodes": "in",
        "accept-language": _accept_language(lang),
    }
    url = f"{settings.nominatim_reverse_url}?{urlencode(params)}"
    try:
        _wait_for_rate_limit()
        payload = _http_get_json(
            url,
            settings.nominatim_timeout_seconds,
            headers={
                "User-Agent": settings.nominatim_user_agent,
                "Accept": "application/json",
                "Accept-Language": _accept_language(lang),
            },
        )
    except HTTPError as exc:
        logger.warning("Nominatim reverse returned HTTP %s", exc.code)
        raise GeocodeServiceError("Reverse place lookup is temporarily unavailable.") from exc
    except (URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("Nominatim reverse failed: %s", exc)
        raise GeocodeServiceError("Reverse place lookup is temporarily unavailable.") from exc

    if not isinstance(payload, dict) or payload.get("error"):
        result = None
    else:
        row = dict(payload)
        # Keep the caller's exact coordinates (the map pin / GPS point), and
        # the full display name as the label.
        result = _parse_reverse_nominatim(
            row,
            lat=lat_value,
            lng=lng_value,
            language=lang,
        )
        if result is not None:
            result = _clean_output(result)

    with _cache_lock:
        if len(_reverse_cache) >= MAX_CACHE_ENTRIES:
            _reverse_cache.clear()
        _reverse_cache[key] = (
            time.monotonic() + max(1, settings.place_search_cache_ttl_seconds),
            result,
        )
    return dict(result) if result is not None else None
