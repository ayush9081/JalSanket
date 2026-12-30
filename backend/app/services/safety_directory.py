"""Feature 3 reference directory of Bihar relief camps, safe shelters and helplines.

This is a deliberately transparent static directory, separate from the seeded
``shelters`` table used by the existing Shelter Locator (whose 18 sample rows
and API contract must stay unchanged). It lists well-known public buildings and
open grounds in major and flood-prone Bihar districts as *reference locations*.
It is not an official or live government camp list:

* capacity is only reported when published (currently not published for any
  entry, so ``capacity`` is ``None`` and ``capacity_status="not_published"``);
* operational status is never invented (``operational_status="not_verified"``);
* helplines are limited to numbers published by official Government of India /
  Government of Bihar sources. A clean statewide public SDRF helpline could
  not be confirmed, so the SDRF row carries no number and points to 1070 / 112.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone

from app.services.geo import haversine_km

DATA_LABEL = "reference_directory"

DIRECTORY_NOTE = (
    "Prototype reference directory of public buildings and open grounds that "
    "may be used as relief camps or safe shelters. It is not an official or "
    "live government camp list. Capacity and operational status are shown only "
    "when published; otherwise they are marked as not published or not "
    "verified. Always confirm with the district administration or call 1070 "
    "before travelling."
)

HELPLINE_NOTE = (
    "Published Government of India and Government of Bihar helpline numbers "
    "for convenience only. Numbers and availability can change - if unsure, "
    "call 112. Tap-to-call works only on a phone."
)

SDRF_NOTE = (
    "No single verified statewide public Bihar SDRF helpline could be "
    "confirmed from official sources. Call 1070 or 112 and ask for SDRF "
    "assistance instead."
)

# Districts ordered roughly by flood relevance / as listed in the directory.
DISTRICT_ORDER: tuple[str, ...] = (
    "Patna",
    "Bhagalpur",
    "Darbhanga",
    "Muzaffarpur",
    "Purnia",
    "Katihar",
    "Gaya",
    "Saharsa",
    "Samastipur",
    "Supaul",
    "Khagaria",
    "Begusarai",
    "Vaishali",
    "Saran",
    "East Champaran",
    "West Champaran",
    "Sitamarhi",
    "Madhepura",
)

# Each row: (id, name, district, kind, address, lat, lng)
_CAMP_ROWS: tuple[tuple[str, str, str, str, str, float, float], ...] = (
    # Patna
    (
        "patna-gandhi-maidan",
        "Gandhi Maidan Grounds",
        "Patna",
        "relief_camp",
        "Gandhi Maidan, Ashok Rajpath, Patna",
        25.6108,
        85.1446,
    ),
    (
        "patna-patliputra-sports-complex",
        "Patliputra Sports Complex",
        "Patna",
        "relief_camp",
        "Patliputra Colony, Patna",
        25.6256,
        85.1092,
    ),
    (
        "patna-kankarbagh-community-hall",
        "Kankarbagh Community Hall",
        "Patna",
        "safe_shelter",
        "Kankarbagh Main Road, Patna",
        25.5925,
        85.1600,
    ),
    (
        "patna-danapur-town-hall",
        "Danapur Town Hall",
        "Patna",
        "safe_shelter",
        "Near Danapur Station Road, Danapur, Patna",
        25.6300,
        85.0450,
    ),
    # Bhagalpur
    (
        "bhagalpur-tnb-college",
        "T.N.B. College Campus",
        "Bhagalpur",
        "relief_camp",
        "T.N.B. College Road, Bhagalpur",
        25.2490,
        87.0070,
    ),
    (
        "bhagalpur-town-hall",
        "Bhagalpur Town Hall",
        "Bhagalpur",
        "safe_shelter",
        "Town Hall, Bhagalpur",
        25.2445,
        86.9890,
    ),
    (
        "bhagalpur-barari-community-hall",
        "Barari Riverside Community Hall",
        "Bhagalpur",
        "safe_shelter",
        "Barari Ghat area, Bhagalpur",
        25.2560,
        87.0120,
    ),
    # Darbhanga
    (
        "darbhanga-lnmu-campus",
        "L.N.M.U. Campus",
        "Darbhanga",
        "relief_camp",
        "Lalit Narayan Mithila University, Darbhanga",
        26.1660,
        85.9050,
    ),
    (
        "darbhanga-dmch-campus",
        "Darbhanga Medical College Campus",
        "Darbhanga",
        "safe_shelter",
        "Darbhanga Medical College and Hospital Campus, Darbhanga",
        26.1430,
        85.9020,
    ),
    (
        "darbhanga-town-hall",
        "Darbhanga Town Hall",
        "Darbhanga",
        "safe_shelter",
        "Town Hall, Darbhanga",
        26.1570,
        85.8990,
    ),
    # Muzaffarpur
    (
        "muzaffarpur-bra-bihar-university",
        "B.R. Ambedkar Bihar University Campus",
        "Muzaffarpur",
        "relief_camp",
        "B.R. Ambedkar Bihar University, Muzaffarpur",
        26.1197,
        85.3906,
    ),
    (
        "muzaffarpur-mit-campus",
        "MIT Campus, Brahmapura",
        "Muzaffarpur",
        "safe_shelter",
        "Muzaffarpur Institute of Technology, Brahmapura, Muzaffarpur",
        26.1375,
        85.4420,
    ),
    (
        "muzaffarpur-town-hall",
        "Muzaffarpur Town Hall",
        "Muzaffarpur",
        "safe_shelter",
        "Town Hall, Muzaffarpur",
        26.1210,
        85.3890,
    ),
    # Purnia
    (
        "purnia-purnea-university",
        "Purnea University Campus",
        "Purnia",
        "relief_camp",
        "Purnea University, Purnia",
        25.7836,
        87.4753,
    ),
    (
        "purnia-college",
        "Purnia College Campus",
        "Purnia",
        "safe_shelter",
        "Purnia College, Purnia",
        25.7780,
        87.4680,
    ),
    # Katihar
    (
        "katihar-medical-college",
        "Katihar Medical College Campus",
        "Katihar",
        "relief_camp",
        "Katihar Medical College, Katihar",
        25.5450,
        87.5740,
    ),
    (
        "katihar-town-hall",
        "Katihar Town Hall",
        "Katihar",
        "safe_shelter",
        "Town Hall, Katihar",
        25.5385,
        87.5710,
    ),
    # Gaya
    (
        "gaya-magadh-university",
        "Magadh University Campus",
        "Gaya",
        "relief_camp",
        "Magadh University, Bodh Gaya, Gaya",
        24.6970,
        84.9910,
    ),
    (
        "gaya-college",
        "Gaya College Campus",
        "Gaya",
        "safe_shelter",
        "Gaya College, Gaya",
        24.7800,
        85.0000,
    ),
    (
        "gaya-gandhi-maidan",
        "Gandhi Maidan, Gaya",
        "Gaya",
        "relief_camp",
        "Gandhi Maidan, Gaya",
        24.7955,
        85.0002,
    ),
    # Saharsa
    (
        "saharsa-college",
        "Saharsa College Campus",
        "Saharsa",
        "relief_camp",
        "Saharsa College, Saharsa",
        25.8800,
        86.6000,
    ),
    (
        "saharsa-town-hall",
        "Saharsa Town Hall",
        "Saharsa",
        "safe_shelter",
        "Town Hall, Saharsa",
        25.8780,
        86.5980,
    ),
    # Samastipur
    (
        "samastipur-college",
        "Samastipur College Campus",
        "Samastipur",
        "relief_camp",
        "Samastipur College, Samastipur",
        25.8621,
        85.7811,
    ),
    (
        "samastipur-nagar-parishad-hall",
        "Samastipur Nagar Parishad Hall",
        "Samastipur",
        "safe_shelter",
        "Nagar Parishad Campus, Samastipur",
        25.8600,
        85.7790,
    ),
    # Supaul
    (
        "supaul-college",
        "Supaul College Campus",
        "Supaul",
        "relief_camp",
        "Supaul College, Supaul",
        26.1250,
        86.6050,
    ),
    (
        "supaul-town-hall",
        "Supaul Town Hall",
        "Supaul",
        "safe_shelter",
        "Town Hall, Supaul",
        26.1230,
        86.6040,
    ),
    # Khagaria
    (
        "khagaria-college",
        "Khagaria College Campus",
        "Khagaria",
        "relief_camp",
        "Khagaria College, Khagaria",
        25.5060,
        86.4720,
    ),
    (
        "khagaria-town-hall",
        "Khagaria Town Hall",
        "Khagaria",
        "safe_shelter",
        "Town Hall, Khagaria",
        25.5020,
        86.4670,
    ),
    # Begusarai
    (
        "begusarai-gd-college",
        "G.D. College Campus",
        "Begusarai",
        "relief_camp",
        "G.D. College, Begusarai",
        25.4160,
        86.1300,
    ),
    (
        "begusarai-town-hall",
        "Begusarai Town Hall",
        "Begusarai",
        "safe_shelter",
        "Town Hall, Begusarai",
        25.4180,
        86.1270,
    ),
    # Vaishali
    (
        "vaishali-collectorate-ground",
        "Vaishali Collectorate Ground",
        "Vaishali",
        "relief_camp",
        "Collectorate Campus, Hajipur, Vaishali",
        25.6920,
        85.2090,
    ),
    (
        "vaishali-hajipur-town-hall",
        "Hajipur Town Hall",
        "Vaishali",
        "safe_shelter",
        "Town Hall, Hajipur, Vaishali",
        25.6900,
        85.2050,
    ),
    # Saran
    (
        "saran-jp-university",
        "J.P. University Campus",
        "Saran",
        "relief_camp",
        "Jai Prakash University, Chhapra, Saran",
        25.7900,
        84.7600,
    ),
    (
        "saran-chhapra-town-hall",
        "Chhapra Town Hall",
        "Saran",
        "safe_shelter",
        "Town Hall, Chhapra, Saran",
        25.7810,
        84.7470,
    ),
    # East Champaran
    (
        "east-champaran-mjk-college",
        "M.J.K. College Campus",
        "East Champaran",
        "relief_camp",
        "M.J.K. College, Motihari, East Champaran",
        26.6510,
        84.9200,
    ),
    (
        "east-champaran-motihari-town-hall",
        "Motihari Town Hall",
        "East Champaran",
        "safe_shelter",
        "Town Hall, Motihari, East Champaran",
        26.6480,
        84.9170,
    ),
    # West Champaran
    (
        "west-champaran-medical-college",
        "Bettiah Medical College Campus",
        "West Champaran",
        "relief_camp",
        "Government Medical College, Bettiah, West Champaran",
        26.7960,
        84.5100,
    ),
    (
        "west-champaran-bettiah-town-hall",
        "Bettiah Town Hall",
        "West Champaran",
        "safe_shelter",
        "Town Hall, Bettiah, West Champaran",
        26.8020,
        84.5020,
    ),
    # Sitamarhi
    (
        "sitamarhi-rb-college",
        "R.B. College Campus",
        "Sitamarhi",
        "relief_camp",
        "R.B. College, Sitamarhi",
        26.5900,
        85.4850,
    ),
    (
        "sitamarhi-town-hall",
        "Sitamarhi Town Hall",
        "Sitamarhi",
        "safe_shelter",
        "Town Hall, Sitamarhi",
        26.5940,
        85.4900,
    ),
    # Madhepura
    (
        "madhepura-college",
        "Madhepura College Campus",
        "Madhepura",
        "relief_camp",
        "Madhepura College, Madhepura",
        25.9230,
        86.7900,
    ),
    (
        "madhepura-town-hall",
        "Madhepura Town Hall",
        "Madhepura",
        "safe_shelter",
        "Town Hall, Madhepura",
        25.9200,
        86.7860,
    ),
)

RELIEF_CAMPS: tuple[dict[str, object], ...] = tuple(
    {
        "id": row[0],
        "name": row[1],
        "district": row[2],
        "kind": row[3],
        "address": row[4],
        "lat": row[5],
        "lng": row[6],
        # No current capacity has been verified from an official source.
        "capacity": None,
        "capacity_status": "not_published",
        # Camps open or closed right now are not tracked; never guess.
        "operational_status": "not_verified",
        "data_label": DATA_LABEL,
    }
    for row in _CAMP_ROWS
)

# Published helplines. Sources checked: NDRF (MHA), NDMA, NDM India and
# Bihar Police / ERSS pages. SDRF is intentionally listed as a reference row
# without a phone number because no clean official public number was verified.
HELPLINES: tuple[dict[str, object], ...] = (
    {
        "id": "emergency_112",
        "category": "emergency",
        "name": "National Emergency Helpline (ERSS)",
        "number": "112",
        "dial": "112",
        "description": (
            "Single emergency number for police, fire, ambulance and disaster "
            "response anywhere in India."
        ),
        "source": "Government of India ERSS / Bihar Police",
        "source_url": "https://br.erss.in/",
        "verified_public_number": True,
    },
    {
        "id": "police_100",
        "category": "police",
        "name": "Bihar Police Helpline",
        "number": "100",
        "dial": "100",
        "description": (
            "Police control room helpline. Bihar Police also routes emergency "
            "police calls through 112."
        ),
        "source": "Bihar Police",
        "source_url": "http://police.bihar.gov.in/En/ERSS_112_En.aspx",
        "verified_public_number": True,
    },
    {
        "id": "ambulance_108",
        "category": "ambulance",
        "name": "Ambulance / Medical Emergency",
        "number": "108",
        "dial": "108",
        "description": (
            "Emergency ambulance and medical response helpline. Bihar Police's "
            "published helpline list also shows 102 for ambulance services."
        ),
        "source": "Bihar Police helpline list / national ambulance service",
        "source_url": "https://motiharipolice.bihar.gov.in/en/helpline",
        "verified_public_number": True,
    },
    {
        "id": "fire_101",
        "category": "fire",
        "name": "Fire Brigade",
        "number": "101",
        "dial": "101",
        "description": "Fire and rescue emergency helpline.",
        "source": "Bihar Police helpline list",
        "source_url": "https://motiharipolice.bihar.gov.in/en/helpline",
        "verified_public_number": True,
    },
    {
        "id": "disaster_1070",
        "category": "disaster",
        "name": "Bihar Disaster Helpline",
        "number": "1070",
        "dial": "1070",
        "description": (
            "State relief and natural-calamity helpline for flood and disaster "
            "assistance in Bihar."
        ),
        "source": "Bihar Police helpline list / Bihar Disaster Management",
        "source_url": "https://motiharipolice.bihar.gov.in/en/helpline",
        "verified_public_number": True,
    },
    {
        "id": "seoc_2294204",
        "category": "state_control_room",
        "name": "Bihar State Emergency Operations Centre (SEOC)",
        "number": "0612-2294204",
        "dial": "+916122294204",
        "description": (
            "State Emergency Operations Centre line at the Bihar Disaster "
            "Management Authority, Patna."
        ),
        "source": "National Disaster Management Database (NDM India)",
        "source_url": "https://ndmindia.mha.gov.in/database",
        "verified_public_number": True,
    },
    {
        "id": "seoc_2294205",
        "category": "state_control_room",
        "name": "Bihar State Emergency Operations Centre (SEOC) - line 2",
        "number": "0612-2294205",
        "dial": "+916122294205",
        "description": (
            "Second published State Emergency Operations Centre line for "
            "flood and disaster assistance."
        ),
        "source": "National Disaster Management Database (NDM India)",
        "source_url": "https://ndmindia.mha.gov.in/database",
        "verified_public_number": True,
    },
    {
        "id": "bsdma_2217305",
        "category": "state_control_room",
        "name": "Bihar State Disaster Management Authority Control Room",
        "number": "0612-2217305",
        "dial": "+916122217305",
        "description": (
            "State control room number listed by the National Disaster "
            "Management Authority for Bihar."
        ),
        "source": "National Disaster Management Authority (NDMA)",
        "source_url": "https://ndma.gov.in/en/bihar-sdma-office",
        "verified_public_number": True,
    },
    {
        "id": "ndrf_helpline",
        "category": "ndrf",
        "name": "NDRF Helpline",
        "number": "+91-9711077372",
        "dial": "+919711077372",
        "description": (
            "National Disaster Response Force public helpline for flood and "
            "disaster rescue support."
        ),
        "source": "National Disaster Response Force (MHA)",
        "source_url": "https://ndrf.mha.gov.in/en/help.html",
        "verified_public_number": True,
    },
    {
        "id": "ndrf_control_room_1",
        "category": "ndrf",
        "name": "NDRF Control Room - line 1",
        "number": "011-23438091",
        "dial": "+911123438091",
        "description": "NDRF headquarters control room, New Delhi.",
        "source": "National Disaster Response Force (MHA)",
        "source_url": "https://ndrf.mha.gov.in/en/contact-us.html",
        "verified_public_number": True,
    },
    {
        "id": "ndrf_control_room_2",
        "category": "ndrf",
        "name": "NDRF Control Room - line 2",
        "number": "011-23438136",
        "dial": "+911123438136",
        "description": "NDRF headquarters control room, second published line.",
        "source": "National Disaster Response Force (MHA)",
        "source_url": "https://ndrf.mha.gov.in/en/contact-us.html",
        "verified_public_number": True,
    },
    {
        "id": "sdrf_reference",
        "category": "sdrf",
        "name": "Bihar SDRF (State Disaster Response Force)",
        "number": None,
        "dial": None,
        "description": (
            "No single verified statewide public SDRF helpline could be "
            "confirmed. Call 1070 or 112 and ask for SDRF assistance."
        ),
        "source": "NDMA / Bihar State Disaster Management Authority",
        "source_url": "https://ndma.gov.in/en/bihar-sdma-office",
        "verified_public_number": False,
    },
)


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def helpline_payload() -> list[dict[str, object]]:
    """Return fresh copies so callers can never mutate the static directory."""
    return [dict(item) for item in HELPLINES]


def district_summaries() -> list[dict[str, object]]:
    counts: dict[str, int] = {}
    for camp in RELIEF_CAMPS:
        district = str(camp["district"])
        counts[district] = counts.get(district, 0) + 1
    ordered = [name for name in DISTRICT_ORDER if name in counts]
    ordered.extend(sorted(name for name in counts if name not in DISTRICT_ORDER))
    return [
        {"name": name, "slug": slugify(name), "camp_count": counts[name]}
        for name in ordered
    ]


def filter_camps(
    *,
    district: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> list[dict[str, object]]:
    """Filter reference camps by district and optionally attach distance_km.

    Ordering follows ``DISTRICT_ORDER`` (then name) without coordinates, or
    nearest-first (with name tie-break) when coordinates are supplied.
    """
    district_key = slugify(district) if district and district.strip() else None
    rows: list[dict[str, object]] = []
    for camp in RELIEF_CAMPS:
        if district_key and slugify(str(camp["district"])) != district_key:
            continue
        item = dict(camp)
        if lat is not None and lng is not None:
            item["distance_km"] = round(
                haversine_km(
                    float(lat),
                    float(lng),
                    float(camp["lat"]),
                    float(camp["lng"]),
                ),
                2,
            )
        else:
            item["distance_km"] = None
        rows.append(item)

    if lat is not None and lng is not None:
        rows.sort(
            key=lambda row: (
                float(row["distance_km"]),
                str(row["name"]).lower(),
            )
        )
    else:
        order = {name: index for index, name in enumerate(DISTRICT_ORDER)}
        rows.sort(
            key=lambda row: (
                order.get(str(row["district"]), len(order)),
                str(row["name"]).lower(),
            )
        )
    return rows


def camps_payload(
    *,
    district: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
) -> dict[str, object]:
    now = _utcnow()
    camps = filter_camps(district=district, lat=lat, lng=lng)
    districts = district_summaries()
    helplines = helpline_payload()
    filter_echo = None
    if district or (lat is not None and lng is not None):
        filter_echo = {
            "district": " ".join(str(district).split()) if district else None,
            "lat": lat,
            "lng": lng,
        }
    return {
        "generated_at": now,
        "data_label": DATA_LABEL,
        "is_official_list": False,
        "count": len(camps),
        "total_count": len(RELIEF_CAMPS),
        "districts": districts,
        "camps": camps,
        "filter": filter_echo,
        "directory_note": DIRECTORY_NOTE,
        "helplines": helplines,
        "helpline_note": HELPLINE_NOTE,
        "sdrf_note": SDRF_NOTE,
    }


def helplines_payload() -> dict[str, object]:
    helplines = helpline_payload()
    return {
        "generated_at": _utcnow(),
        "count": len(helplines),
        "callable_count": sum(1 for item in helplines if item.get("dial")),
        "helplines": helplines,
        "helpline_note": HELPLINE_NOTE,
        "sdrf_note": SDRF_NOTE,
    }
