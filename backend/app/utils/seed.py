"""Seed local JalSanket data (idempotent).

Usage (run from the ``backend`` folder, with the virtualenv active):

    python -m app.utils.seed

Seeds:
  * the admin + demo user accounts from settings,
  * sample relief shelters around Patna, Bhagalpur, Delhi and Mumbai (so every
    built-in city preset has nearby labelled sample entries) and sample community
    flood reports around Patna, Bihar — every seeded shelter/report carries
    ``data_label="sample_prototype"`` and addresses/descriptions say
    "(sample ...)" so nothing pretends to be official or live data. Contact
    phone numbers are intentionally left empty because no real shelter numbers
    have been verified yet,
  * sample timeline events (Phase 3) with ``source_label="sample_prototype"``
    and "Sample" in every title so the timeline is clearly illustrative,
  * sample simulated alerts (Phase 4) with ``source_label="sample_prototype"``
    and "Sample alert:" at the start of every title. No real warnings are
    issued and nothing is sent to any recipient.

Existing rows are preserved, so this is safe to run repeatedly. Re-running the
seed also refreshes the illustrative `updated_at` timestamps of the
`sample_prototype` shelters so demo entries stay recent (minutes, not days).
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal, init_db
from app.models import Alert, FloodReport, Shelter, TimelineEvent, User
from app.utils.security import hash_password


def _seed_accounts() -> list[dict[str, str | None]]:
    return [
        {
            "role": "admin",
            "name": settings.admin_name,
            "email": settings.admin_email,
            "phone": None,
            "password": settings.admin_password,
            "language": "en",
        },
        {
            "role": "user",
            "name": settings.demo_user_name,
            "email": settings.demo_user_email,
            "phone": settings.demo_user_phone,
            "password": settings.demo_user_password,
            "language": "en",
        },
    ]


def _seed_shelters() -> list[dict[str, object]]:
    """Fictional-but-realistic sample shelters for the city presets (sample_prototype).

    Every built-in city preset (Patna, Bhagalpur, New Delhi, Mumbai) has local
    sample entries so the locator can filter by the active location without
    showing shelters from another city as if they were nearby.
    """
    return [
        {
            "name": "Kankarbagh Community Relief Centre",
            "address": "Community Hall, Kankarbagh Main Road, Patna (sample location)",
            "lat": 25.5925,
            "lng": 85.1600,
            "capacity": 150,
            "available_spots": 92,
            "is_operational": True,
            "minutes_since_update": 0,
        },
        {
            "name": "Patliputra Sports Complex Relief Camp",
            "address": "Sports Complex, Patliputra Colony, Patna (sample location)",
            "lat": 25.6250,
            "lng": 85.1100,
            "capacity": 220,
            "available_spots": 140,
            "is_operational": True,
            "minutes_since_update": 4,
        },
        {
            "name": "Danapur Town Hall Shelter",
            "address": "Near Danapur Station Road, Danapur, Patna (sample location)",
            "lat": 25.6300,
            "lng": 85.0450,
            "capacity": 100,
            "available_spots": 38,
            "is_operational": True,
            "minutes_since_update": 7,
        },
        {
            "name": "Rajendra Nagar High School Shelter",
            "address": "Road No. 4, Rajendra Nagar, Patna (sample location)",
            "lat": 25.6135,
            "lng": 85.1350,
            "capacity": 120,
            "available_spots": 120,
            "is_operational": True,
            "minutes_since_update": 3,
        },
        {
            "name": "Gandhi Maidan Emergency Camp",
            "address": "Gandhi Maidan Grounds, Ashok Rajpath, Patna (sample location)",
            "lat": 25.6100,
            "lng": 85.1400,
            "capacity": 300,
            "available_spots": 0,
            "is_operational": True,
            "minutes_since_update": 2,
        },
        {
            "name": "Kurji Multi-Purpose Hall",
            "address": "Kurji, Bailey Road, Patna (sample location)",
            "lat": 25.6200,
            "lng": 85.1080,
            "capacity": 80,
            "available_spots": 55,
            "is_operational": True,
            "minutes_since_update": 6,
        },
        {
            "name": "Kumhrar Community Centre",
            "address": "Kumhrar, Nala Road, Patna (sample location)",
            "lat": 25.5900,
            "lng": 85.1700,
            # Capacity / availability deliberately unknown for this sample row.
            "capacity": None,
            "available_spots": None,
            "is_operational": True,
            "minutes_since_update": 10,
        },
        {
            "name": "Digha Riverside School Shelter",
            "address": "Digha Ghat Road, Patna (sample location)",
            "lat": 25.6350,
            "lng": 85.0850,
            "capacity": 110,
            "available_spots": 30,
            "is_operational": False,
            "minutes_since_update": 12,
        },
        {
            "name": "Gulzarbagh Flood Shelter",
            "address": "Gulzarbagh Main Road, Patna (sample location)",
            "lat": 25.6050,
            "lng": 85.1900,
            "capacity": 140,
            "available_spots": 76,
            "is_operational": True,
            "minutes_since_update": 8,
        },
        # --- Bhagalpur (built-in city preset) ---------------------------------
        {
            "name": "Bhagalpur Town Hall Relief Centre",
            "address": "Town Hall, Near Ghantaghar, Bhagalpur (sample location)",
            "lat": 25.2450,
            "lng": 86.9900,
            "capacity": 160,
            "available_spots": 95,
            "is_operational": True,
            "minutes_since_update": 4,
        },
        {
            "name": "T.N.B. College Indoor Shelter",
            "address": "Tilka Manjhi Bhagalpur University Campus, Bhagalpur (sample location)",
            "lat": 25.2365,
            "lng": 86.9780,
            "capacity": 200,
            "available_spots": 130,
            "is_operational": True,
            "minutes_since_update": 6,
        },
        {
            "name": "Barari Riverside Community Hall",
            "address": "Barari Ghat Road, Bhagalpur (sample location)",
            "lat": 25.2560,
            "lng": 87.0120,
            "capacity": 90,
            "available_spots": 0,
            "is_operational": False,
            "minutes_since_update": 11,
        },
        # --- New Delhi (built-in city preset) ---------------------------------
        {
            "name": "Connaught Place Community Hall",
            "address": "Block A, Connaught Place, New Delhi (sample location)",
            "lat": 28.6315,
            "lng": 77.2167,
            "capacity": 180,
            "available_spots": 110,
            "is_operational": True,
            "minutes_since_update": 3,
        },
        {
            "name": "Kasturba Gandhi Marg School Shelter",
            "address": "Kasturba Gandhi Marg, New Delhi (sample location)",
            "lat": 28.6185,
            "lng": 77.2320,
            "capacity": 140,
            "available_spots": 84,
            "is_operational": True,
            "minutes_since_update": 5,
        },
        {
            "name": "Lajpat Nagar Relief Camp",
            "address": "Lajpat Nagar II, New Delhi (sample location)",
            "lat": 28.5670,
            "lng": 77.2430,
            "capacity": 220,
            "available_spots": 150,
            "is_operational": True,
            "minutes_since_update": 7,
        },
        # --- Mumbai (built-in city preset) ------------------------------------
        {
            "name": "Andheri Sports Complex Shelter",
            "address": "Veera Desai Road, Andheri West, Mumbai (sample location)",
            "lat": 19.1180,
            "lng": 72.8380,
            "capacity": 260,
            "available_spots": 140,
            "is_operational": True,
            "minutes_since_update": 4,
        },
        {
            "name": "Bandra Municipal School Shelter",
            "address": "Bandra West, Mumbai (sample location)",
            "lat": 19.0607,
            "lng": 72.8362,
            "capacity": 150,
            "available_spots": 42,
            "is_operational": True,
            "minutes_since_update": 6,
        },
        {
            "name": "Powai Community Hall",
            "address": "Hiranandani Gardens, Powai, Mumbai (sample location)",
            "lat": 19.1176,
            "lng": 72.9060,
            "capacity": 120,
            "available_spots": 70,
            "is_operational": True,
            "minutes_since_update": 8,
        },
    ]


def _seed_reports() -> list[dict[str, object]]:
    """Sample community reports around Patna (sample_prototype, no real author)."""
    return [
        {
            "title": "Waterlogging near Kankarbagh bus stand",
            "category": "waterlogging",
            "severity": "moderate",
            "description": (
                "Knee-deep water on the main road near the bus stand after steady rain. "
                "Sample report for prototype display."
            ),
            "lat": 25.5930,
            "lng": 85.1615,
            "area_name": "Kankarbagh",
            "status": "unverified",
            "hours_ago": 1,
            "minutes_ago": 20,
        },
        {
            "title": "Water rising near Kurji flyover",
            "category": "rising_water",
            "severity": "high",
            "description": (
                "Water has reached the service road and is rising slowly near the flyover. "
                "Sample report for prototype display."
            ),
            "lat": 25.6205,
            "lng": 85.1085,
            "area_name": "Kurji",
            "status": "verified",
            "hours_ago": 3,
            "minutes_ago": 10,
        },
        {
            "title": "Flooded road at Danapur main crossing",
            "category": "flooded_road",
            "severity": "high",
            "description": (
                "The main crossing is flooded and traffic is moving very slowly. "
                "Sample report for prototype display."
            ),
            "lat": 25.6295,
            "lng": 85.0465,
            "area_name": "Danapur",
            "status": "verified",
            "hours_ago": 5,
            "minutes_ago": 40,
        },
        {
            "title": "Drain overflow on Boring Road",
            "category": "waterlogging",
            "severity": "low",
            "description": (
                "Water is spilling from a blocked drain onto one side of the road. "
                "Sample report for prototype display."
            ),
            "lat": 25.6155,
            "lng": 85.1210,
            "area_name": "Boring Road",
            "status": "unverified",
            "hours_ago": 0,
            "minutes_ago": 45,
        },
        {
            "title": "Waterlogged street in Rajendra Nagar",
            "category": "waterlogging",
            "severity": "moderate",
            "description": (
                "Street is waterlogged near the market area; scooters are being pushed through. "
                "Sample report for prototype display."
            ),
            "lat": 25.6140,
            "lng": 85.1360,
            "area_name": "Rajendra Nagar",
            "status": "verified",
            "hours_ago": 8,
            "minutes_ago": 15,
        },
        {
            "title": "Flooded stretch near Gandhi Maidan",
            "category": "flooded_road",
            "severity": "moderate",
            "description": (
                "A low stretch along the road is flooded after overnight rain. "
                "Sample report for prototype display."
            ),
            "lat": 25.6105,
            "lng": 85.1410,
            "area_name": "Gandhi Maidan",
            "status": "unverified",
            "hours_ago": 11,
            "minutes_ago": 30,
        },
        {
            "title": "Rising water near Patliputra bridge approach",
            "category": "rising_water",
            "severity": "moderate",
            "description": (
                "Water is collecting on the approach road and rising slowly. "
                "Sample report for prototype display."
            ),
            "lat": 25.6240,
            "lng": 85.1110,
            "area_name": "Patliputra",
            "status": "unverified",
            "hours_ago": 2,
            "minutes_ago": 5,
        },
        {
            "title": "Water entering lanes in Kumhrar",
            "category": "waterlogging",
            "severity": "high",
            "description": (
                "Water has entered several lanes in the low-lying pocket. "
                "Sample report for prototype display."
            ),
            "lat": 25.5905,
            "lng": 85.1690,
            "area_name": "Kumhrar",
            "status": "unverified",
            "hours_ago": 14,
            "minutes_ago": 20,
        },
        {
            "title": "Road flooded near Digha Ghat",
            "category": "flooded_road",
            "severity": "high",
            "description": (
                "The road toward the ghat is flooded and local traffic is being diverted. "
                "Sample report for prototype display."
            ),
            "lat": 25.6345,
            "lng": 85.0860,
            "area_name": "Digha",
            "status": "verified",
            "hours_ago": 26,
            "minutes_ago": 10,
        },
        {
            "title": "Blocked drain near Gulzarbagh market",
            "category": "other",
            "severity": "low",
            "description": (
                "A blocked drain is causing minor waterlogging near the market. "
                "Sample report for prototype display."
            ),
            "lat": 25.6055,
            "lng": 85.1895,
            "area_name": "Gulzarbagh",
            "status": "rejected",
            "hours_ago": 19,
            "minutes_ago": 0,
        },
    ]


def _seed_alerts() -> list[dict[str, object]]:
    """Simulated demo alerts around Patna (sample_prototype, never real warnings)."""
    return [
        {
            "title": "Sample alert: Heavy rain and localised waterlogging likely",
            "message": (
                "Sample demo alert — not a real weather warning. Slow-moving "
                "rain may cause waterlogging on low-lying roads. Keep documents "
                "and medicines in a waterproof bag and avoid underpasses."
            ),
            "severity": "high",
            "alert_type": "rainfall",
            "area_name": "Kankarbagh, Patna",
            "hours_ago": 1.5,
        },
        {
            "title": "Sample alert: Rising water near the riverfront",
            "message": (
                "Sample demo alert — not a real flood warning. River-side paths "
                "may be unsafe. Move to higher ground and follow any instructions "
                "from local authorities."
            ),
            "severity": "high",
            "alert_type": "flood",
            "area_name": "Gandhi Ghat, Patna",
            "hours_ago": 4.0,
        },
        {
            "title": "Sample alert: Waterlogged road reported near bus stand",
            "message": (
                "Sample demo alert. A low-lying stretch near the bus stand may "
                "be waterlogged. Plan extra travel time and never drive through "
                "water you cannot see clearly."
            ),
            "severity": "moderate",
            "alert_type": "waterlogging",
            "area_name": "Mithapur, Patna",
            "hours_ago": 7.0,
        },
        {
            "title": "Sample alert: Blocked route near the underpass",
            "message": (
                "Sample demo alert. A railway underpass may be closed because of "
                "standing water. Use an alternate road and follow any barricades "
                "set up by local authorities."
            ),
            "severity": "moderate",
            "alert_type": "road_blockage",
            "area_name": "Rajendra Nagar, Patna",
            "hours_ago": 11.0,
        },
        {
            "title": "Sample alert: Keep your emergency kit ready",
            "message": (
                "Sample demo alert. This is a good time to check your go-bag: "
                "drinking water, torch, power bank, medicines, important "
                "documents and a family contact plan."
            ),
            "severity": "low",
            "alert_type": "advisory",
            "area_name": "Patna",
            "hours_ago": 20.0,
        },
    ]


def _seed_sample_alerts(db) -> tuple[int, int]:
    created = skipped = 0
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for row in _seed_alerts():
        title = str(row["title"])
        existing = db.scalar(
            select(Alert).where(
                Alert.title == title, Alert.source_label == "sample_prototype"
            )
        )
        if existing is not None:
            skipped += 1
            continue
        db.add(
            Alert(
                title=title,
                message=str(row["message"]),
                severity=str(row["severity"]),
                alert_type=str(row["alert_type"]),
                area_name=str(row["area_name"]),
                source_label="sample_prototype",
                created_by_user_id=None,
                issued_at=now - timedelta(hours=float(row["hours_ago"])),
            )
        )
        created += 1
    db.commit()
    return created, skipped


def _seed_sample_shelters(db) -> tuple[int, int]:
    """Create missing sample shelters and refresh demo timestamps to "minutes ago".

    Existing sample rows keep their saved status/capacity values, but their
    illustrative `updated_at` is refreshed so re-seeding keeps the demo data
    looking current instead of aging into "Updated 5 d ago".
    """
    created = refreshed = 0
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    for row in _seed_shelters():
        name = str(row["name"])
        recent_updated_at = now_naive - timedelta(
            minutes=int(row.get("minutes_since_update", 0))
        )
        existing = db.scalar(
            select(Shelter).where(
                Shelter.name == name, Shelter.data_label == "sample_prototype"
            )
        )
        if existing is not None:
            existing.updated_at = recent_updated_at
            refreshed += 1
            continue
        db.add(
            Shelter(
                name=name,
                address=str(row["address"]),
                lat=float(row["lat"]),
                lng=float(row["lng"]),
                contact_phone=None,  # never invent phone numbers for sample shelters
                capacity=row["capacity"],
                available_spots=row["available_spots"],
                is_operational=bool(row["is_operational"]),
                data_label="sample_prototype",
                updated_at=recent_updated_at,
            )
        )
        created += 1
    db.commit()
    return created, refreshed


def _seed_sample_reports(db) -> tuple[int, int]:
    created = skipped = 0
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for row in _seed_reports():
        title = str(row["title"])
        existing = db.scalar(
            select(FloodReport).where(
                FloodReport.title == title,
                FloodReport.data_label == "sample_prototype",
            )
        )
        if existing is not None:
            skipped += 1
            continue
        created_at = now - timedelta(
            hours=int(row["hours_ago"]), minutes=int(row["minutes_ago"])
        )
        db.add(
            FloodReport(
                user_id=None,  # sample rows are not attributed to any real user
                title=title,
                category=str(row["category"]),
                severity=str(row["severity"]),
                description=str(row["description"]),
                lat=float(row["lat"]),
                lng=float(row["lng"]),
                area_name=str(row["area_name"]),
                status=str(row["status"]),
                data_label="sample_prototype",
                created_at=created_at,
            )
        )
        created += 1
    db.commit()
    return created, skipped


def _seed_timeline_events() -> list[dict[str, object]]:
    """Illustrative timeline entries (sample_prototype — never real alerts)."""
    return [
        {
            "event_type": "alert",
            "title": "Sample alert: waterlogging risk around low-lying Patna crossings",
            "details": (
                "Illustrative prototype alert only — not an official warning. Exercise "
                "caution near underpasses and low-lying roads after persistent rain."
            ),
            "area_name": "Patna",
            "hours_ago": 1.0,
        },
        {
            "event_type": "rainfall",
            "title": "Sample rainfall update: steady showers over central Patna",
            "details": (
                "Illustrative update for prototype display: light-to-moderate rain may "
                "continue for a few hours. This is sample text, not live weather data."
            ),
            "area_name": "Patna",
            "hours_ago": 1.5,
        },
        {
            "event_type": "report",
            "title": "Sample report: waterlogging near Kankarbagh bus stand",
            "details": (
                "Knee-deep water on the main road near the bus stand after steady rain. "
                "Sample report for prototype display."
            ),
            "area_name": "Kankarbagh",
            "hours_ago": 1.8,
        },
        {
            "event_type": "risk_change",
            "title": "Sample risk level changed from Low to Moderate for central Patna",
            "details": (
                "Illustrative prototype risk indicator moved from Low to Moderate based "
                "on sample rainfall totals. Not an official flood warning."
            ),
            "area_name": "Patna",
            "hours_ago": 3.2,
        },
        {
            "event_type": "report",
            "title": "Sample report: water rising near Kurji flyover",
            "details": (
                "Water has reached the service road and is rising slowly near the "
                "flyover. Sample report for prototype display."
            ),
            "area_name": "Kurji",
            "hours_ago": 3.5,
        },
        {
            "event_type": "admin_update",
            "title": "Sample admin note: sample reports marked verified for demonstration",
            "details": (
                "Two illustrative reports were marked Verified to show how the status "
                "trail works. Real submissions stay Unverified until a human "
                "administrator reviews them."
            ),
            "area_name": "Patna",
            "hours_ago": 4.8,
        },
        {
            "event_type": "report",
            "title": "Sample report: flooded road at Danapur main crossing",
            "details": (
                "The main crossing is flooded and traffic is moving very slowly. "
                "Sample report for prototype display."
            ),
            "area_name": "Danapur",
            "hours_ago": 5.7,
        },
        {
            "event_type": "rainfall",
            "title": "Sample rainfall update: heavy spell recorded in west Patna",
            "details": (
                "Illustrative 6-hour rainfall total used for the prototype timeline. "
                "Not live weather data."
            ),
            "area_name": "Danapur",
            "hours_ago": 6.0,
        },
        {
            "event_type": "alert",
            "title": "Sample alert: avoid flooded underpass near Danapur crossing",
            "details": (
                "Illustrative prototype alert only — not an official warning. Seek an "
                "alternate route and never walk or drive through fast-moving water."
            ),
            "area_name": "Danapur",
            "hours_ago": 6.4,
        },
        {
            "event_type": "risk_change",
            "title": "Sample risk level changed from Moderate to Elevated for west Patna",
            "details": (
                "Illustrative prototype risk indicator moved from Moderate to Elevated "
                "after a sample heavy-rain band. Not an official flood warning."
            ),
            "area_name": "Danapur",
            "hours_ago": 7.0,
        },
        {
            "event_type": "report",
            "title": "Sample report: waterlogged street in Rajendra Nagar",
            "details": (
                "Street is waterlogged near the market area; scooters are being pushed "
                "through. Sample report for prototype display."
            ),
            "area_name": "Rajendra Nagar",
            "hours_ago": 8.3,
        },
        {
            "event_type": "rainfall",
            "title": "Sample rainfall update: brief respite over Patna",
            "details": (
                "Illustrative update for prototype display: rain easing for a few "
                "hours. This is sample text, not live weather data."
            ),
            "area_name": "Patna",
            "hours_ago": 10.0,
        },
        {
            "event_type": "risk_change",
            "title": "Sample risk level changed from Elevated to Moderate for west Patna",
            "details": (
                "Illustrative prototype risk indicator eased as the sample heavy-rain "
                "band moved away. Not an official flood warning."
            ),
            "area_name": "Danapur",
            "hours_ago": 11.0,
        },
        {
            "event_type": "admin_update",
            "title": "Sample admin note: shelter availability data is illustrative",
            "details": (
                "Capacity numbers shown in this prototype are sample values and have "
                "not been confirmed with shelter managers."
            ),
            "area_name": "Patna",
            "hours_ago": 12.0,
        },
        {
            "event_type": "alert",
            "title": "Sample alert: rising water reported near Patliputra bridge approach",
            "details": (
                "Illustrative prototype alert only — not an official warning. The "
                "approach road may collect water; plan travel with care."
            ),
            "area_name": "Patliputra",
            "hours_ago": 14.0,
        },
        {
            "event_type": "rainfall",
            "title": "Sample rainfall update: monsoon planning estimate for Patna",
            "details": (
                "Illustrative planning estimate only, not measured rainfall. Live "
                "Open-Meteo data appears on the dashboard when available."
            ),
            "area_name": "Patna",
            "hours_ago": 26.0,
        },
        {
            "event_type": "report",
            "title": "Sample report: road flooded near Digha Ghat",
            "details": (
                "The road toward the ghat is flooded and local traffic is being "
                "diverted. Sample report for prototype display."
            ),
            "area_name": "Digha",
            "hours_ago": 26.3,
        },
        {
            "event_type": "admin_update",
            "title": "Sample admin note: prototype timeline initialised",
            "details": (
                "This feed is seeded with sample events so the timeline is not empty "
                "before real reports and system entries accumulate."
            ),
            "area_name": "Patna",
            "hours_ago": 48.0,
        },
    ]


def _seed_sample_timeline_events(db) -> tuple[int, int]:
    created = skipped = 0
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for row in _seed_timeline_events():
        title = str(row["title"])
        existing = db.scalar(
            select(TimelineEvent).where(
                TimelineEvent.title == title,
                TimelineEvent.source_label == "sample_prototype",
            )
        )
        if existing is not None:
            skipped += 1
            continue
        db.add(
            TimelineEvent(
                event_type=str(row["event_type"]),
                title=title,
                details=str(row["details"]),
                source_label="sample_prototype",
                area_name=str(row["area_name"]),
                timestamp=now - timedelta(hours=float(row["hours_ago"])),
            )
        )
        created += 1
    db.commit()
    return created, skipped


def seed_database() -> dict[str, str]:
    """Create the seed accounts, sample shelters, reports and timeline events.

    Existing rows are preserved, so this is safe to run repeatedly and will not
    overwrite passwords changed later (or admin-verified data). The illustrative
    `updated_at` timestamps of existing `sample_prototype` shelters are refreshed
    so demo timestamps stay recent.
    """
    init_db()  # creates missing tables and upgrades an older SQLite flood_reports table
    results: dict[str, str] = {}

    with SessionLocal() as db:
        for account in _seed_accounts():
            email = str(account["email"]).strip().lower()
            existing = db.scalar(select(User).where(User.email == email))
            if existing is not None:
                results[str(account["role"])] = f"already exists ({email})"
                continue

            password = str(account["password"])
            # Keep seed passwords compatible with the registration rules.
            if (
                len(password) < 8
                or not any(ch.isalpha() for ch in password)
                or not any(ch.isdigit() for ch in password)
            ):
                raise ValueError(
                    f"Seed password for {email} must be at least 8 characters and "
                    "include at least one letter and one number."
                )

            user = User(
                name=str(account["name"]).strip(),
                email=email,
                phone=account["phone"],
                password_hash=hash_password(password),
                role=str(account["role"]),
                preferred_language=str(account["language"]),
                email_verified=True,
                email_verified_at=datetime.now(timezone.utc),
            )
            db.add(user)
            db.commit()
            results[str(account["role"])] = f"created ({email})"

        shelter_created, shelter_refreshed = _seed_sample_shelters(db)
        results["shelters"] = (
            f"created {shelter_created} sample shelters "
            f"({shelter_refreshed} existing demo timestamps refreshed)"
        )
        report_created, report_skipped = _seed_sample_reports(db)
        results["reports"] = (
            f"created {report_created} sample reports "
            f"({report_skipped} already existed)"
        )
        timeline_created, timeline_skipped = _seed_sample_timeline_events(db)
        results["timeline"] = (
            f"created {timeline_created} sample timeline events "
            f"({timeline_skipped} already existed)"
        )
        alert_created, alert_skipped = _seed_sample_alerts(db)
        results["alerts"] = (
            f"created {alert_created} sample simulated alerts "
            f"({alert_skipped} already existed)"
        )

    return results


def main() -> None:
    print("Seeding JalSanket database ...")
    for key, result in seed_database().items():
        print(f"  [{key}] {result}")
    print("Done. Existing demo shelter timestamps were refreshed.")


if __name__ == "__main__":
    main()
