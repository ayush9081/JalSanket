# JalSanket — Phase 4 + Feature 1 + Feature 2 + Feature 3

> **Every Second Matters. Every Life Counts.**

AI-powered hyperlocal flood awareness and community preparedness platform, built by **Team NextGen Innovators** for the **PW IOI Next-Gen Innovators Challenge 2.0**.

Phase 1 delivered a working foundation: FastAPI authentication, role-based access and a bilingual (English / हिंदी), fully responsive React frontend. **Phase 2** turned the dashboard into a live weather and neighbourhood situation view (saved locations, live Open-Meteo weather with labelled fallback, prototype flood-risk indicator, rule-based/AI analysis, interactive flood map, shelter locator). **Phase 3** added the community layer: photo-capable flood reports that stay **Unverified** until an administrator reviews them, a **Safe Routes** page that compares OSRM driving alternatives and honestly flags nearby reported road hazards (awareness only — never a safety guarantee), and a **Timeline** feed of alerts, rainfall updates, community reports and risk changes with every sample event clearly labelled. **Phase 4** adds the preparedness and mutual-aid layer: an **Alerts** page with simulated SMS / voice-call dispatch previews (saved for your own review — **nothing is sent**), a private **Family Safety Circle** with self-reported check-ins, structured **Help Requests** kept for your own tracking (**not connected to responders**), and an **Emergency Guide** with published Indian helpline numbers (`tel:` links), before/during/after steps and device-only checklists. **Final polish** makes the Shelter Locator location-aware (only shelters within 100 km of your active location are listed, with an explicit notice when none are nearby), adds free-text place search with autocomplete for the start and destination on **Safe Routes** (OpenStreetMap Nominatim via a backend proxy, with quick-location chips kept as shortcuts), fixes copy, and refines the UI (buttons, cards, badges, navbar, focus states). The **editorial UI refresh** then re-themed the whole frontend to a light, airy editorial look: warm paper surfaces (`#f6f4ef` / `#fbfaf7`), frosted white glass cards, ink typography with **Newsreader** serif display headings, deep emerald pill buttons and accents, a floating glass navbar, a full-bleed riverside hero backdrop (`/river-bg.png`) under a soft warm-cream gradient with a viewport-height centered hero, and new landing sections (quick-access rail, sample advisory preview, honest metrics strip, dark quick-action card and a visible prototype disclaimer). **Email verification** now protects new sign-ups: registering keeps the account in a verification-pending state ("Check your email to verify your account") with a Resend button and a 60-second cooldown, every protected module and API endpoint stays locked until the emailed link (`/verify-email?token=…`) is opened, and the server reports honestly when no email provider is configured instead of pretending an email was sent. **Step 2 — Live data integration** audits where sample data is still used and adds a public, free-tier **Open-Meteo** weather + rainfall endpoint (`GET /api/weather/live`, default **Bhagalpur / Ganga riverside ward**, 10-minute in-memory cache, labelled fallback) wired into a landing live strip and a dedicated dashboard **Live weather & rainfall** card, while river-gauge levels and every other seeded/illustrative dataset stay honestly labelled. **Feature 1 — Interactive flood-risk map** adds a dedicated `/flood-risk` view with **16 major Bihar districts** (Patna, Bhagalpur, Darbhanga, Muzaffarpur, Purnia, Katihar, Gaya and more), each scored into a **four-level flood risk** (Green **Low**, Yellow **Moderate**, Orange **High**, Red **Critical**) from live Open-Meteo rainfall and weather via the new public `GET /api/flood-risk/districts` endpoint; colour-coded zones and district pins open popups with the district name, risk level, rainfall, conditions and last-updated time, a **Locate me** button pins your GPS position with graceful denied / unavailable / timeout / unsupported fallbacks, and every label is available in English and हिंदी. The risk layer is a transparent rainfall-threshold **prototype** (not an official warning and not river-gauge based), and each district keeps its own live/fallback label. **Feature 2 — Real-Time Alert Engine & Family Circle Notifications** adds a live rainfall alert engine on the Dashboard: `POST /api/alert-engine/evaluate` fetches the live Open-Meteo snapshot for your selected area, classifies the evaluated 24 h rainfall (the larger of observed last 24 h and forecast next 24 h) into **Low (< 15 mm)**, **Moderate (15–35 mm)**, **High (35–60 mm)** and **Critical (> 60 mm)**, and at **High (Orange)** or **Critical (Red)** creates/refreshes an active alert and emails your account plus every **verified Family Circle contact** through the existing Resend/SMTP email service, rate-limited by a per-area cooldown. Fallback estimates never create, update or resolve an alert. Family Circle members can optionally store an email address; the owner sends a verification link (`/verify-circle-email?token=…`) and only verified contacts receive alert emails. The Dashboard **Active rainfall alerts** panel shows the current level, rainfall value, timestamp, safety tips and a clearly simulated **Test Alert** button so the alert UI and email flow can be checked without waiting for heavy rain. **Feature 3 — Emergency SOS & Safe Shelter Finder** adds a dedicated `/emergency` page (linked from an entry strip on the Dashboard and Family Circle) with one-tap quick-dial numbers (`112`, `108`, `1070`, `100`, `101`), an **Emergency SOS** button that opens an accessible confirmation dialog (Cancel focused by default, plus a prominent **Call 112** link) before saving the check-in with an optional 300-character message and optional device GPS coordinates, an **I'm Safe** button, honest email-delivery feedback (`sent` / `partial` / `failed` / `unconfigured`), separate duplicate-tap cooldowns (SOS 60 s, I'm Safe 10 s) and a recent-5 check-in history. SOS and "I'm Safe" update the user's own Family Circle safety status (`need_help` / `safe`) and email the account holder plus **verified** Family Circle contacts through the existing Resend/SMTP layer — **nothing is dispatched to police, NDRF, ambulances or any emergency responder**. A **Safe Shelter Finder** lists a transparent reference directory of **42 well-known public buildings and open grounds across 18 Bihar districts** (clearly labelled a reference directory, never an official camp list) with district filtering, optional distance + nearest-first sorting from the active location, honest "Not published" capacity / "Not verified" operational labels and Google Maps links, alongside **12 published national and Bihar helpline numbers** (11 callable `tel:` links; the SDRF card is shown without an invented number and directs you to `1070` or `112`).

---

## What is actually built (honest status)

**Working now**

- **Accounts & security (Phase 1 + email verification):** sign-up, login, logout with bcrypt password hashing and signed JWT access tokens; role-based access (`user` / `admin`); protected routes redirect guests to `/login`; `/admin` redirects non-admins to `/dashboard`.
  - **Email verification:** new sign-ups start unverified. After sign-up the page shows *"Check your email to verify your account"* with a **Resend verification email** button and a 60-second cooldown timer. Until the emailed link (`/verify-email?token=…`, valid 10 minutes) is opened, `ProtectedRoute` shows a verification prompt instead of any protected module and every module API returns `403 {"code": "email_not_verified"}`. The seeded local accounts and any accounts that already existed before this change are treated as verified. When no email provider is configured, nothing is faked: the pending panel says email delivery is not configured, the resend endpoint answers `503 email_delivery_not_configured`, and (in development only) the verification link is written to the backend log for testing. See [Email verification delivery](#email-verification-delivery).
- **Bilingual interface:** English + हिंदी toggle; preference saved locally and synced to the account. Every Phase 2, Phase 3 and Phase 4 string is translated with matching `{placeholder}` names.
- **Saved locations (Phase 2):** 13 built-in presets, device GPS (only when you tap the button), place search (Open-Meteo geocoding via OpenStreetMap), up to 20 saved locations per account.
- **Live weather (`GET /api/weather/overview` + public `GET /api/weather/live`):** current conditions, 24 h rainfall history/forecast and hourly forecast from **Open-Meteo** (free, no API key). Every response carries `data_source`: `live_open_meteo` or `fallback_estimate` — never silently pretending fallback numbers are live.
  - **Step 2 live-data pass:** `GET /api/weather/live` is public (no account needed) and returns weather + rainfall with a **10-minute in-memory cache** (`cache: { hit, ttl_seconds, age_seconds, expires_in_seconds }`), `fetched_at`, `fallback_reason` and Open-Meteo attribution (CC BY 4.0). With no coordinates it defaults to **Bhagalpur's Ganga riverside ward** (`LIVE_WEATHER_DEFAULT_AREA_NAME` / `LAT` / `LNG`); the signed-in dashboard sends the active location's coordinates instead. When Open-Meteo is unreachable it returns a labelled `fallback_estimate` (cached ≤ 60 s).
  - **Where it shows:** the landing page has a public `LiveWeatherStrip` (`#live-weather-strip`, default zone) above the quick-action rail, and `/dashboard` has a dedicated **Live weather & rainfall** card (`#live-weather`) plus **Live Data** badges on the Temperature and Rain metric cards. Everything still seeded/illustrative — river gauge level, flood-risk score, alerts, timeline, shelters, sample reports, the landing preview — stays labelled **Sample data** / **Prototype** / **Not connected**. No public river-gauge API is wired, so the dashboard states that plainly instead of inventing a water level.
- **Prototype risk indicator + AI-assisted analysis:** transparent rainfall-point score (Low / Moderate / Elevated) explicitly labelled a prototype and **not an official flood warning**; optional OpenAI-compatible analysis with a transparent bilingual rule-based fallback.
- **Interactive flood-risk map (`/flood-risk`, Feature 1):**
  - **Dedicated view:** `/map` keeps the hyperlocal shelter/report map untouched and gains a two-tab switcher (**Local map** ↔ **Bihar risk map**); `/flood-risk` is the protected risk view (guests are redirected to `/login`). The desktop header links are unchanged.
  - **16 major Bihar districts:** Patna, Bhagalpur, Darbhanga, Muzaffarpur, Purnia, Katihar, Gaya, Samastipur, Saharsa, Saran, Sitamarhi, Madhubani, Khagaria, Begusarai, Nalanda and Araria, each with a district HQ coordinate and an English / हिंदी name.
  - **Live weather-derived risk:** `GET /api/flood-risk/districts` is **public** (no account or API key), calls Open-Meteo for each district through the existing weather service (shared **10-minute cache**, small thread pool, existing timeout), and scores it into four ordered levels: **Low** (green `#1F8A63`), **Moderate** (yellow `#D9A21B`), **High** (orange `#E07A3F`) and **Critical** (red `#C81E3A`). Thresholds are listed under [Flood-risk response](#flood-risk-response-shape).
  - **Per-district honesty:** every district carries its own `data_source` (`live_open_meteo` or `fallback_estimate`), `is_live`, `fetched_at` and `fallback_reason`; the response `data_source` is `live_open_meteo`, `mixed` or `fallback_estimate` with `live_count` / `total_count`. One district failing does not take the map down — that district is clearly labelled **Fallback** in the list and popup, and the page shows an amber **Partly live** badge when only some districts are live.
  - **Map layer:** translucent colour-coded zones (30 km circles around each district HQ) sit beneath the pins; each district pin and zone opens a popup with the localised district name, risk badge, **Prototype** badge, rainfall last 24 h / next 24 h, peak hourly rain, conditions, temperature, last-updated time, a live/fallback note and the rainfall-threshold disclaimer.
  - **Sidebar:** risk data-source card (badge, live-count summary, cache note), risk-level legend with live district counts, a risk-sorted district list (Critical → Low, then score; each row shows the risk badge, English/हिंदी name, last/next 24 h rain and a **Fallback** chip when applicable; selecting a row flies to the district and opens its popup), the prototype disclaimer and Open-Meteo attribution, plus links back to the local map and dashboard.
  - **Locate me:** requests device GPS only when tapped, drops a pulsing teal pin with a popup showing formatted coordinates, accuracy and a privacy note (nothing is stored on the account), and handles denial, unavailable, timeout and missing-API cases with a plain-language fallback message — the risk layer stays usable in every case.
  - **Bilingual + responsive:** all fixed strings exist in English and हिंदी (district names use `name` / `name_hi`); layout adapts from 320 px phones to wide desktops with ≥ 44 px controls and no horizontal overflow.
- **Dashboard, Flood Map, Shelter Locator (Phase 2, polished):** `/dashboard`, `/map` (Leaflet + OSM, layer toggles, popups, `?focus=` deep links) and `/shelters` (**18 clearly labelled sample shelters** — 9 Patna, 3 Bhagalpur, 3 New Delhi, 3 Mumbai — with search, status filter and location-aware results).
  - **Location-aware shelters:** `/shelters` sends your active location's coordinates to `GET /api/shelters?lat=…&lng=…`, shows only shelters **within 100 km** (`NEARBY_RADIUS_KM`) sorted operational-first then by the backend's `distance_km` (haversine), so a Bhagalpur, Delhi or Mumbai location lists that city's shelters — not Patna's. If nothing is within 100 km (e.g. Chennai) an amber notice says so and the page shows the **nearest 6** shelters by true distance instead of an empty list. A chip shows the radius around the active location; a shelter opened via `?focus=<id>` is always kept visible.
- **Community reporting (`/report`, Phase 3):**
  - Form with **Title, Category** (Waterlogging, Rising Water, Flooded Road, **Blocked Route**, Other), **Severity** (Low / Moderate / High), **Description**, **Area name**, an optional **photo**, and a location chosen by clicking an interactive Leaflet map pin and/or **Use my current location**.
  - The page states prominently that reports stay **Unverified** until an administrator reviews them; the backend **always** saves new reports as `status: "unverified"`, linked to the signed-in user.
  - **Photo upload:** JPG / PNG / WebP only, up to 5 MB, validated on the client (type/size) and again on the server (declared type, extension, decoding, size, magic bytes). Files are stored under `backend/uploads/reports/` with random names and served read-only from `/uploads`. Because the upload travels as JSON base64, **no extra Python package** (no `python-multipart`) is needed.
  - **My Submitted Reports** panel: your own reports (never anyone else's) with **Unverified / Verified / Rejected** status badges, category/severity chips, timestamps, coordinates, description and photo thumbnail.
  - Every submitted report automatically logs a `report` event on the community timeline (`source_label: "user_submitted"`).
- **Safe Routes (`/routes`, Phase 3):**
  - **Free-text place search with autocomplete** for both start and destination: type any village, town, city or locality in India and pick from up to 6 suggestions (ARIA combobox + listbox, 450 ms debounce, minimum 2 characters, Arrow/Enter/Escape keyboard support, clear loading / no-match / error states). Suggestions come from a new backend proxy, `GET /api/routes/geocode?q=&lang=`, which queries **OpenStreetMap Nominatim** (India only, descriptive `User-Agent`, in-process 6 h cache, 1 request/second throttle) and returns `503` when Nominatim is unavailable — the UI then says place search is unavailable instead of inventing places. An "OpenStreetMap contributors" attribution link sits under the fields.
  - **Quick-location chips** (the 13 built-in presets, e.g. Patna, Kankarbagh, Mumbai, New Delhi) remain as one-tap shortcuts under each search box, alongside **Pick start/destination on map** (crosshair + click sets a "Map pin" endpoint) and **Use current location as start**. Swap reverses the endpoints.
  - Calls the free public **OSRM demo server** (`https://router.project-osrm.org/route/v1/driving/...`) for driving route alternatives, then checks each route against active hazard-category reports (`waterlogging`, `flooded_road`, `blocked_route`) within **250 m** (`ROUTE_HAZARD_RADIUS_M`).
  - Shows route alternatives with distance and duration, a **Recommended** flag (fewest flagged hazards, then shortest duration), the selected route and nearby reported hazards highlighted on the map (amber = low/moderate, coral = high), plus a hazard list linking to `/map?focus=report&id=`.
  - **Honest disclaimer always visible** (and always returned by the API): *"Route information is for awareness only — JalSanket cannot guarantee any route is safe. Always follow official emergency instructions."*
  - If OSRM cannot be reached, the response and the page clearly switch to **Fallback estimate · straight-line** with the technical reason shown — never presented as driving directions.
- **Community timeline (`/timeline`, Phase 3):**
  - Newest-first vertical timeline from `GET /api/timeline` covering alerts, rainfall updates, community reports, risk-level changes and admin updates, each with a source label and timestamp.
  - Filter pills (All, Alerts, Rainfall, Reports, Risk changes, Admin updates), debounced area filter, refresh, loading/error/empty states.
  - **18 seeded sample events**, every one with a title starting "Sample", `source_label: "sample_prototype"`, and a visible "Sample data" badge plus a note that it is illustrative, not an official alert. Community reports show as **Community report** with an Unverified note.
- **Alerts & simulated dispatch previews (`/alerts`, Phase 4):**
  - Lists the **5 seeded sample alerts** (all `source_label: "sample_prototype"`, titles starting "Sample alert:") newest first with severity / type chips, area, issued time, and **Sample data** + **Simulated** + **Not an official broadcast** labels. Severity filter pills: All, Low, Moderate, High (counts shown), Refresh, loading skeleton, error + Try again, and an empty state with **Show all severities**.
  - The honesty note is always visible: alerts are sample prototype data, **not official government broadcasts**, and saving a dispatch only creates a preview record on your account — no SMS is sent, no call is placed, nothing is broadcast to carriers or authorities.
  - Per-alert **Simulated dispatch preview** panel: choose **SMS** or **Voice call** (not sent either way), tick who would receive it — **you** (pre-ticked when your account has a phone) and/or **your Family Safety Circle members with a phone number** — and save. Recipients are listed with **masked phone numbers** (`******3210`); full numbers are never returned or stored on the dispatch record.
  - The saved preview text starts with `[SIMULATED SMS — NOT SENT]` or `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]` (Hindi variant when your account language is हिंदी) and the record status is always `simulated`. Without any usable phone number the API answers `422` and the panel explains what to add.
  - **Saved dispatch previews** history lists your simulated previews newest first (channel, alert title, masked recipients, full preview text, saved time), survives reloads and is private to your account.
- **Family Safety Circle (`/family`, Phase 4 + Feature 2 email opt-in):**
  - Private to your account: trusted members you add yourself — name (2–80), relation (2–40), optional phone, **optional email** (≤ 254, shown masked `m***@example.com`), area (≤ 120) and contact note (≤ 120). Up to **30 members** (`409` beyond the limit); phone numbers are validated (7–15 digits, optional `+`) and shown masked (`******3210`).
  - **Email verification opt-in (Feature 2):** adding an email is optional and starts **unverified** (`email_verified: false`). The owner can tap **Send verification email** (resend after a 60-second cooldown) and the contact receives a bilingual link to `/verify-circle-email?token=…` (valid 24 h by default). Opening the link marks the address verified (re-opening it is idempotent and shows "already verified"). Changing or removing the email resets verification; a `PATCH` that sends the unchanged email does not. Only **verified** circle emails receive High/Critical rainfall alert emails. No raw token or hash is ever returned by the API; without a configured email provider the send answers `503 email_delivery_not_configured` and the UI says so instead of faking success.
  - Your own **check-in**: status Safe / Need help / Evacuating / Unknown plus an optional note (≤ 240) and a **last updated** timestamp; saved via `PUT /api/circle/me/status`.
  - Each member card shows status badge, area, masked phone, contact note, last-updated time or "no check-in recorded yet", and lets you **update their status + note**, **edit details**, or **remove** (with an inline confirm step). Everything persists via the API and survives reloads.
  - Honest notes on the page: statuses are **self-reported** and recorded by you or members on your account; the circle does **not** notify emergency services — call **112** in an emergency. The privacy note also explains that once a member verifies an optional email address they receive High and Critical rainfall alert emails.
- **Real-time rainfall alert engine & notifications (Feature 2):**
  - **Live evaluation:** `POST /api/alert-engine/evaluate` (signed-in, verified account) calls the existing Open-Meteo weather service for the selected area and evaluates the 24 h rainfall (`max(observed last 24 h, forecast next 24 h)`, recorded as `rainfall_basis: "last_24h" | "next_24h"`). Thresholds: **Low < 15 mm**, **Moderate 15–35 mm**, **High 35–60 mm** (inclusive of 60), **Critical > 60 mm**; automatic alerts are generated only at **High (Orange)** or **Critical (Red)**.
  - **Live-only alerts, never from fallback:** only `data_source: "live_open_meteo"` can create, refresh, escalate or resolve an alert. A `fallback_estimate` snapshot sets `auto_alert_eligible: false`, never modifies alerts and never sends an alert email; the Dashboard panel shows a labelled fallback state instead of an alert level.
  - **Active alerts + dedupe:** `GET /api/alert-engine/active` returns the signed-in user's non-expired active alerts (optional `lat`+`lng` or `area_name` filter). There is one active row per user + coordinate key (`lat,lng` rounded to 3 decimals); a fresh High/Critical check refreshes it (escalation to Critical updates level/rainfall), a drop below High resolves it, and a stale row expires after `ALERT_ACTIVE_WINDOW_MINUTES` (default 360). Stored separately from the Phase 4 sample `/alerts` table.
  - **Email to you + verified circle:** on a new or escalated High/Critical alert, an email is sent through the existing Resend/SMTP transport (bilingual EN/हिंदी subject, text and HTML with the level, rainfall, area, timestamp, safety tips, threshold note and a prototype disclaimer) to the account holder and every **verified** Family Circle contact. Duplicate spam is prevented by a per-user + area cooldown (`ALERT_EMAIL_COOLDOWN_MINUTES`, default 60) and escalation-only sends: a same-level refresh does not re-email (`email_skipped_reason: "not_required"`), a cooldown block records `email_skipped_reason: "cooldown"`. Delivery status is reported honestly as `sent` / `partial` / `failed` / `unconfigured`, with masked recipient addresses only.
  - **Dashboard `Active rainfall alerts` panel (`#active-alerts`, above `#weather-overview`):** shows the checked area, the live **Low / Moderate / High / Critical** level, evaluated rainfall, observed vs forecast 24 h values and which basis was used, source badge (`Live Open-Meteo` / `Fallback estimate`), checked timestamp, active alert cards (level, rainfall, triggered/updated/expires timestamps, last email status) and level-specific safety tips. States: loading, live clear (Low/Moderate, no automatic alert), active alerts, fallback estimate (never an alert level), and an honest error card with **Try again**. **Re-check now** forces a fresh evaluation and the Dashboard **Refresh** button re-checks too.
  - **Test Alert:** a manual **Test Alert** button (signed-in users) sends a clearly labelled **simulated High (42 mm)** email to the account and verified circle contacts so the alert UI and email flow can be verified on a clear day. It never creates a real alert, never calls Open-Meteo, is rate-limited by `ALERT_TEST_COOLDOWN_SECONDS` (default 30; `429 test_alert_cooldown` with `retry_after_seconds` and `Retry-After`), and the panel shows the honest delivery status, provider, masked recipients and a live cooldown countdown.
  - **Prototype disclaimer:** alerts are a transparent rainfall-threshold prototype indicator — **not** an official government flood warning — and in a real emergency you should call **112**. Sending email alerts never uses SMS, voice calls or push notifications.
- **Help Requests (`/assistance`, Phase 4):**
  - A prominent note states **Not connected to responders**: requests are private to your account, are **not dispatched to emergency services, NDRF, or any responder**, and in danger you should **Call 112 now** (`tel:112`) or **Call 108 for an ambulance** (`tel:108`, plus a link to the Emergency Guide helplines).
  - Structured form: **Need type** (Rescue, Evacuation, Medical help, Food, Drinking water, Other), **Severity** (Low / Moderate / High), **People affected** (whole number 1–500), **Area / locality** (2–120), optional **Location details** (≤ 300), and **Details** (5–2000). Client validation mirrors the API.
  - **Your requests** lists only your own requests with status badges — Open, Resolved, Cancelled — a plain-language meaning for each status, timestamps, and actions **Mark resolved**, **Cancel request** and **Reopen** (status-only changes through `PATCH /api/help-requests/{id}`). Status filter pills: All, Open, Resolved, Cancelled, with count and filtered empty states (**Show all requests**).
  - Every new request is saved as **Open** for your own tracking; status changes only reflect what you mark yourself. The confirmation panel repeats that no responder has been notified.
- **Emergency Guide (`/guide`, Phase 4):**
  - Section jump links (Helplines, Before, During, After, Checklists) with `#` anchors.
  - **Emergency helplines (India):** 7 cards using **published Government of India numbers only** — 112 (National Emergency Helpline), 108 (Emergency Response & Ambulance), 100 (Police Helpline), 101 (Fire and Rescue Services), 1078 (Disaster Management Helpline), 1098 (Childline) and 181 (Women Helpline) — each with a `tel:` link (`Call 112`, …). A note asks you to **verify before relying on them**, and a footnote states JalSanket cannot place calls or route them to a responder.
  - **Before a flood** (7 steps), **During a flood** (7 steps, with an emergency note to call 112 if life is in danger) and **After a flood** (6 steps, with a health note about sewage and disease).
  - Interactive **Go-bag essentials** and **Evacuation** checklists (12 items each) with per-list progress bars (`0 of 12`), remaining count, combined total, and per-list **Reset**. Ticks are saved only in this browser (`localStorage` key `jalsanket_guide_checklists`) — device-only, never synced to the server — and survive reloads.
  - A closing disclaimer states the guide is general preparedness information, not medical, legal or official emergency advice, and to call 112 in an emergency.
- **Navigation (Phase 4):** the desktop header keeps the six base links — Dashboard, Flood Map, Shelters, Report, Safe Routes, Timeline — and adds a **More** dropdown containing Alerts, Family Safety Circle, Help Requests, Emergency Guide and Profile (still a clearly labelled **Planned** item). The mobile drawer lists all live modules, a group label, and Profile (planned). The landing page's six feature cards are all live, and the dashboard shows 10 module cards (**9 live** + Profile planned).

**Not built yet (planned for later phases)**

- Profile management (`/profile`) — still a clearly labelled **Planned** placeholder page.
- Admin moderation tools (report review/verify/reject buttons, alert verification, user management, data-source audit) — the admin console still shows a clearly labelled preview only. Reports therefore stay **Unverified** in the UI; the Verified/Rejected badges exist and read the real `status` field, and the seeded sample reports include verified/rejected examples.
- SMS, voice-call, push and official government broadcast delivery, real responder dispatch for help requests, and circle-member *status* invites/notifications are **deliberately not implemented**. Phase 4 only stores simulated dispatch previews and records on your own account. Feature 2 sends **email only** (live rainfall alerts + Test Alert to the account and verified Family Circle contacts, plus circle email-verification links); it does not integrate with SACHET, NDMA, IMD or any government warning system.

The landing-page hero preview card remains an **Illustrative Preview / Not live data** sample. No live flood statistics, official alerts (all alerts are simulated demo content), real shelter phone numbers, or team-member names are invented anywhere in this repository.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Pydantic v2 + pydantic-settings, bcrypt, python-jose (JWT), Uvicorn, stdlib `urllib.request` for upstream HTTP |
| Database | SQLite by default (`backend/jalsanket.db`); PostgreSQL-ready via `DATABASE_URL` |
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 3, Axios, Lucide icons, Leaflet 1.9, Recharts 3, Oxlint |
| i18n | Lightweight React Context + `src/locales/en.json` and `hi.json` (no i18n library) |
| External data | Open-Meteo forecast API (weather), Open-Meteo geocoding API (location-bar place search), **OSM Nominatim** (free-text route start/destination search via the backend proxy), **OSRM public demo server** (driving routes), OpenStreetMap tiles via Leaflet, optional OpenAI-compatible chat-completions API |
| File uploads | Validated report photos saved to local `backend/uploads/reports/` and served at `/uploads` |

Phase 4, the final polish, email verification, **Feature 1** and **Feature 2** add no new Python or npm packages (the Nominatim proxy, the flood-risk fetches and the alert-engine evaluation reuse the standard library / existing services, and Feature 2 emails go through the existing Resend/SMTP transport) and **no SMS, telephony or push provider**: simulated SMS / voice-call dispatches are database previews only.

---

## Project structure

```text
jalsanket/
├── backend/
│   ├── app/
│   │   ├── main.py                    # FastAPI app, CORS, lifespan, /api/health (v0.4.0), /uploads mount
│   │   ├── config.py                  # pydantic-settings (.env in backend/)
│   │   ├── database.py                # engine, SessionLocal, Base, get_db, SQLite auto-migration
│   │   ├── models/
│   │   │   ├── user.py                # User (role, preferred_language, phone, email_verified, email_verified_at)
│   │   │   ├── email_verification.py  # EmailVerificationToken (SHA-256 hash of the emailed token, expiry, used_at)
│   │   │   ├── location.py            # SavedLocation
│   │   │   ├── shelter.py             # Shelter (data_label, capacity/availability nullable)
│   │   │   ├── report.py              # FloodReport (+ photo_url, blocked_route category)
│   │   │   ├── timeline.py            # TimelineEvent (event_type, source_label, area_name, timestamp)
│   │   │   ├── alert.py               # Alert (simulated demo alerts) + AlertDispatch (saved preview, masked phones)
│   │   │   ├── alert_engine.py        # Feature 2: RainfallAlert (active alert) + AlertNotification (email log/cooldown)
│   │   │   ├── circle.py              # CircleMember (max 30, optional email + verification) + UserSafetyStatus (own check-in)
│   │   │   └── help_request.py        # HelpRequest (private, own-tracking statuses)
│   │   ├── schemas/                   # auth, location, shelter, report, weather, routes, timeline, alert, alert_engine, circle, help_request
│   │   ├── services/
│   │   │   ├── geo.py                 # haversine distance, coordinate helpers
│   │   │   ├── weather_service.py     # Open-Meteo fetch with cache metadata (10 min TTL, fallback ≤ 60 s), fallback, risk scoring, overview + live
│   │   │   ├── flood_risk_service.py  # Feature 1: 16 Bihar districts, 4-level flood-risk rules, per-district live/fallback aggregation
│   │   │   ├── ai_service.py          # optional OpenAI-compatible call + rule-based fallback + cache
│   │   │   ├── uploads.py             # report photo validation + safe random filename storage
│   │   │   ├── routing_service.py     # OSRM fetch + cache, hazard proximity flags, fallback estimate, disclaimer
│   │   │   ├── geocode_service.py     # OSM Nominatim place search proxy: India-only, 6 h cache, 1 req/s throttle, 503 on failure
│   │   │   ├── email.py               # Email transports: Resend (HTTPS API) + SMTP (STARTTLS / SSL), stdlib only; "none" when unconfigured
│   │   │   ├── email_verification.py  # token issue/revoke/verify, 60 s resend cooldown, bilingual EN/HI verification email
│   │   │   ├── alert_engine.py        # Feature 2: 24 h rainfall bands, live-only evaluate, dedupe/expire/resolve, Test Alert, cooldowns
│   │   │   ├── alert_notifications.py # Feature 2: recipient assembly (self + verified circle), masked emails, bilingual alert/test email copy
│   │   │   └── circle_email.py        # Feature 2: circle verification token issue/hash/verify, cooldown, bilingual verification email
│   │   ├── routers/
│   │   │   ├── auth.py                # /api/auth/register, /login, /me, /me/language, /verify-email, /resend-verification, /verification-status
│   │   │   ├── weather.py             # /api/weather/overview, /api/weather/live (public), /api/weather/geocode, /api/locations CRUD
│   │   │   ├── flood_risk.py          # /api/flood-risk/districts (public, Feature 1)
│   │   │   ├── alert_engine.py        # Feature 2: /api/alert-engine/active, /evaluate, /test
│   │   │   ├── shelters.py            # /api/shelters
│   │   │   ├── reports.py             # /api/reports (+ /photo, /my)
│   │   │   ├── routes.py              # /api/routes/find, /api/routes/geocode (Nominatim proxy)
│   │   │   ├── timeline.py            # /api/timeline
│   │   │   ├── alerts.py              # /api/alerts, /api/alerts/dispatches, /api/alerts/{id}/dispatch (simulated)
│   │   │   ├── circle.py              # /api/circle, /me/status, /members CRUD, /members/{id}/email/send, /verify-email (public, Feature 2)
│   │   │   └── help_requests.py       # /api/help-requests (+ status PATCH)
│   │   └── utils/
│   │       ├── security.py            # hashing, JWT, get_current_user, get_current_verified_user, require_admin
│   │       ├── phone.py               # normalize_phone() + mask_phone() (last 4 digits only)
│   │       ├── contact.py             # Feature 2: normalize_email() + mask_email() (m***@example.com)
│   │       └── seed.py                # idempotent seed: accounts + 18 sample shelters (4 cities), reports, timeline events & alerts
│   ├── uploads/reports/               # validated user photos (created on demand, git-ignored)
│   ├── requirements.txt
│   ├── .env.example                   # all Phase 1–4, email, Feature 1 and Feature 2 settings (incl. ALERT_* / CIRCLE_EMAIL_*)
│   └── jalsanket.db                   # created by the seed script (SQLite)
└── frontend/
    ├── src/
    │   ├── App.jsx                    # route map + guards
    │   ├── main.jsx                   # LanguageProvider > AuthProvider > LocationProvider
    │   ├── api/client.js              # Axios instance, JWT header, 401 handling, resolveMediaUrl()
    │   ├── context/                   # AuthContext, LanguageContext, LocationContext
    │   ├── hooks/useWeatherOverview.js, useLiveWeather.js, useFloodRisk.js, useAlerts.js  # useAlerts = Feature 2 alert engine
    │   ├── config/                    # modules.js, locations.js, mapStyles.js (incl. DISTRICT_RISK_TONES)
    │   ├── utils/format.js, apiError.js
    │   ├── locales/                   # en.json, hi.json (1,479 matching keys each)
    │   ├── components/
    │   │   ├── location/LocationBar.jsx
    │   │   ├── weather/DataSourceBadges.jsx
    │   │   ├── alerts/ActiveAlertsPanel.jsx  # Feature 2 dashboard alert panel + Test Alert
    │   │   ├── dashboard/RainfallChart.jsx
    │   │   ├── map/MapView.jsx, mapUtils.js, FloodMapTabs.jsx  # MapView supports risk zones + district/GPS pins
    │   │   ├── brand/, landing/, layout/, ui/, auth/  # auth/: EmailVerificationPending, EmailVerificationGate
    │   └── pages/                     # Landing, About, Login, Signup, VerifyEmailPage, VerifyCircleEmailPage (Feature 2), Dashboard, FloodMapPage, FloodRiskMapPage (Feature 1),
    │                                  # ShelterLocatorPage, ReportPage, SafeRoutePage, TimelinePage,
    │                                  # AlertsPage, FamilyCirclePage (Feature 2 email opt-in), AssistancePage, GuidePage, Admin, ...
    ├── .env.example
    └── package.json
```

---

## Prerequisites (Windows)

- **Python 3.11+** (developed and tested on Python 3.13)
- **Node.js 20.19+ or 22.12+** (developed and tested on Node 26) with npm
- Internet access for live weather (Open-Meteo), map tiles (OpenStreetMap), driving routes (OSRM demo server), route place search (OSM Nominatim via the backend) and optional location-bar place search; the app degrades to labelled fallback estimates / built-in presets / quick-location chips when offline
- Optional: **PostgreSQL 14+** if you prefer it over the SQLite fallback
- PowerShell (the commands below are PowerShell)

> If `python` or `npm` is not recognised, install Python from python.org (tick "Add python.exe to PATH") and Node.js LTS from nodejs.org, then open a **new** terminal.
> In PowerShell, `npm` can be blocked by the execution policy (`npm.ps1 cannot be loaded`). Use `npm.cmd` instead — every `npm` command below works with `npm.cmd`.

---

## Step-by-step setup and run (Windows PowerShell)

### 1. Start the backend

```powershell
cd C:\Users\DELL\jalsanket\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.utils.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- No new Python packages are required for Phase 4, the final polish or email verification — the new endpoints use FastAPI, SQLAlchemy and the standard library only (`urllib.request` for Nominatim and the Resend HTTPS call, `smtplib` for SMTP), and no new npm packages are needed on the frontend either.
- The seed command creates the two local demo accounts **and** the sample data: **18 shelters** (9 Patna, 3 Bhagalpur, 3 New Delhi, 3 Mumbai), 10 flood reports, **18 timeline events** and **5 simulated sample alerts** (2 high, 2 moderate, 1 low), all labelled `sample_prototype`. Every sample shelter address ends with "(sample location)". Every sample alert title starts with "Sample alert:" and the alert bodies say it is a demo alert, not a real warning. Seeding is safe to run repeatedly; existing rows and accounts are never overwritten, and timeline events and alerts are matched by their sample titles. **Upgrading an existing database:** re-running the seed adds the 9 new Bhagalpur / New Delhi / Mumbai sample shelters (matched by name) without touching earlier rows. It also creates `backend\jalsanket.db` on first run if needed.
- **Upgrading an existing Phase 3 database:** `init_db()` (called by the seed script and at backend startup) creates the new Phase 4 tables (`alerts`, `alert_dispatches`, `circle_members`, `user_safety_status`, `help_requests`); existing rows are untouched. Run `python -m app.utils.seed` after upgrading to add the 5 sample alerts (and the Phase 3 sample timeline events if you are coming from Phase 2, whose `flood_reports` table is rebuilt automatically to add `photo_url` and the `blocked_route` category).
- **Upgrading an existing database for email verification:** `init_db()` (called by the seed script and at backend startup) adds the `users.email_verified` / `email_verified_at` columns and the `email_verification_tokens` table. Every account that already exists is grandfathered as verified (with the migration time as `email_verified_at`) so existing logins keep working; only accounts created afterwards start unverified. The seeded admin and demo accounts are created verified. No data is deleted.
- Keep this terminal open. Backend: <http://localhost:8000> · Swagger docs: <http://localhost:8000/docs> · Health: <http://localhost:8000/api/health>

### 2. Start the frontend (open a second PowerShell terminal)

```powershell
cd C:\Users\DELL\jalsanket\frontend
npm.cmd install
npm.cmd run dev
```

Open **<http://localhost:5173>** in your browser. Phase 4, the final polish, email verification and Feature 1 add no new npm packages; if you are coming from Phase 1, re-run `npm.cmd install` once (Phase 2 added `leaflet` and `recharts`).

> Both servers must be running at the same time. The frontend calls `http://localhost:8000` by default.

### 3. Log in with the local demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@jalsanket.example` | `Admin@12345` |
| Community user | `demo@jalsanket.example` | `Demo@12345` |

- In development (`npm run dev`) the login page shows **Local demo accounts** quick-fill buttons.
- These are **local development defaults only**. Before any shared or public deployment, override them in `backend\.env` (see below) and set a strong `JWT_SECRET_KEY`.
- `@jalsanket.example` is a reserved, non-routable demo domain so no real mailbox is involved. The seeded accounts are already marked verified, so they go straight to the dashboard/admin console.
- When you create a new account on `/signup`, it starts **unverified**: you stay on the signup page with a *"Check your email to verify your account"* panel, a **Resend verification email** button and a 60-second cooldown. With no email provider configured (the default), the panel says so and, in development only, the backend log prints the verification link — open it to verify the account and unlock the dashboard.
- To see the admin guard in action: log in as the community user and open `/admin` — you are redirected to `/dashboard`.

### 4. Quick verification

```powershell
# Health (expect version 0.4.0)
Invoke-RestMethod -Uri http://localhost:8000/api/health

# Login and keep the token
$login = Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/auth/login -ContentType 'application/json' -Body '{"email":"demo@jalsanket.example","password":"Demo@12345"}'
$token = $login.access_token
$headers = @{ Authorization = "Bearer $token" }

# Weather + prototype risk + AI analysis (data_source tells you live vs fallback)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/weather/overview?lat=25.5941&lng=85.1376&area_name=Patna&lang=en' -Headers $headers) | Select-Object data_source, generated_at

# Step 2 live weather/rainfall — public, no token; no coords = default Bhagalpur / Ganga riverside ward
$live = Invoke-RestMethod -Uri 'http://localhost:8000/api/weather/live'
$live | Select-Object data_source, is_live, fetched_at
$live.location | Select-Object area_name, lat, lng, is_default
$live.rainfall
$live.cache
(Invoke-RestMethod -Uri 'http://localhost:8000/api/weather/live?lat=25.2425&lng=86.9842&area_name=Bhagalpur,%20Bihar') | Select-Object data_source, is_live

# Feature 1 district flood-risk map — public, no token; 16 major Bihar districts, live weather-derived prototype bands
$risk = Invoke-RestMethod -Uri 'http://localhost:8000/api/flood-risk/districts'
$risk | Select-Object data_source, live_count, total_count, cache_ttl_seconds
$risk.districts | Select-Object name, @{n='level';e={$_.risk.level}}, @{n='score';e={$_.risk.score}}, @{n='rain_last_24h_mm';e={$_.rainfall.last_24h_mm}}, is_live, data_source

# Sample data (18 shelters, 10 reports, 18 timeline events)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/shelters' -Headers $headers).Count
(Invoke-RestMethod -Uri 'http://localhost:8000/api/reports' -Headers $headers).Count
(Invoke-RestMethod -Uri 'http://localhost:8000/api/timeline' -Headers $headers).Count

# Safe-route awareness (data_source = osrm_live, or fallback_estimate when OSRM is unreachable)
$body = '{"start":{"lat":25.5941,"lng":85.1376,"label":"Patna"},"destination":{"lat":25.5925,"lng":85.16,"label":"Kankarbagh"}}'
$routes = Invoke-RestMethod -Method Post -Uri 'http://localhost:8000/api/routes/find' -Headers $headers -ContentType 'application/json' -Body $body
$routes | Select-Object data_source, recommended_index, hazards_considered, disclaimer
$routes.alternatives | Select-Object index, distance_km, duration_minutes, passes_near_hazard

# Location-aware shelters: distances from Bhagalpur (the 3 local entries come first)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/shelters?lat=25.2425&lng=86.9842' -Headers $headers) | Select-Object -First 3 name, distance_km, is_operational

# Free-text place search for the route planner (OSM Nominatim proxy, needs the Bearer token)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/routes/geocode?q=Bhagalpur&lang=en' -Headers $headers).results | Select-Object name, label, lat, lng

# Your own submitted reports (empty until you submit one on /report)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/reports/my' -Headers $headers).Count

# Phase 4: 5 simulated sample alerts, your circle and your help requests (empty at baseline)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/alerts' -Headers $headers).Count
(Invoke-RestMethod -Uri 'http://localhost:8000/api/circle' -Headers $headers) | Select-Object member_count, max_members
(Invoke-RestMethod -Uri 'http://localhost:8000/api/help-requests' -Headers $headers).Count

# Save a simulated SMS dispatch preview for alert 1 — nothing is sent (status is always "simulated")
$dispatch = Invoke-RestMethod -Method Post -Uri 'http://localhost:8000/api/alerts/1/dispatch' -Headers $headers -ContentType 'application/json' -Body '{"channel":"sms","include_self":true,"include_circle":false}'
$dispatch | Select-Object status, recipient_count
$dispatch.preview_text

# Feature 2: active live alerts for you (empty on the clean baseline)
$active = Invoke-RestMethod -Uri 'http://localhost:8000/api/alert-engine/active?lat=25.5941&lng=85.1376' -Headers $headers
$active | Select-Object count, active_window_minutes, cooldown_minutes
$active.thresholds

# Feature 2: classify live rainfall for an area (creates/refreshes an alert only at High/Critical on live data; fallback never does)
$evalBody = '{"area_name":"Patna, Bihar","lat":25.5941,"lng":85.1376,"force_refresh":true}'
$eval = Invoke-RestMethod -Method Post -Uri 'http://localhost:8000/api/alert-engine/evaluate' -Headers $headers -ContentType 'application/json' -Body $evalBody
$eval | Select-Object level, rainfall_mm, rainfall_basis, data_source, is_live, auto_alert_eligible, alert_created, alert_resolved, email_skipped_reason

# Feature 2 Test Alert — SIMULATED High 42 mm email that really sends when a provider is configured (30 s cooldown). Uncomment to use:
# Invoke-RestMethod -Method Post -Uri 'http://localhost:8000/api/alert-engine/test' -Headers $headers -ContentType 'application/json' -Body '{"area_name":"Patna, Bihar"}'
```

Then in the browser: log in as the demo user and try **Report** (submit a report with the default pin or a map click; add a photo), **Safe Routes** (Find routes; check the disclaimer and hazard flags), **Timeline** (filter by Alerts / Reports / Rainfall and search an area), plus the Phase 2 Dashboard, Flood Map and Shelters. Open **More → Alerts** to filter alerts and save simulated SMS / voice-call previews, **More → Family Safety Circle** to check in and add a trusted member, **More → Help Requests** to save and track a request, and **More → Emergency Guide** to tap the `tel:` helplines and tick the checklists (then reload to see them persist). Switch the language to हिंदी on each page. For the final-polish features, switch the active location to **Bhagalpur**, **Delhi** or **Mumbai** and open **Shelters** (the list follows your location), then on **Safe Routes** type a village, town or city into Start or Destination and pick a suggestion (quick-location chips still work as shortcuts). For **Feature 1**, open **Flood Map → Bihar risk map** (or `/flood-risk`): check the colour-coded zones and pins for the 16 districts, click a zone/pin or a row in the district list to open its popup, press **Locate me** (allow or deny location to see both paths), and switch to हिंदी to confirm the map labels and popups translate. For **Feature 2**, open the Dashboard and check the **Active rainfall alerts** panel at the top: its current level, rainfall value, observed vs forecast 24 h numbers, basis sentence, source badge, checked time and prototype disclaimer; press **Re-check now** to force a live evaluation. Press **Test Alert** to send the clearly labelled simulated High (42 mm) email to your account and verified circle contacts and see the honest delivery status, masked recipients and cooldown countdown. On **Family Circle**, add a member with an optional email, use **Send verification email**, open the emailed `/verify-circle-email?token=…` link (or ask the contact to) and confirm the card flips to **Email verified**; then change the email and confirm verification resets. Switch to हिंदी on the Dashboard panel, the Family Circle email controls and the verification landing page.

---

## Configuration

### Backend — `backend\.env` (optional for local development)

Everything has a development default, so no `.env` is required to run locally. To customise:

```powershell
cd C:\Users\DELL\jalsanket\backend
Copy-Item .env.example .env
```

> **Demo passwords change if you create a `.env`:** the built-in local accounts use `Admin@12345` / `Demo@12345` (what the login page quick-fill buttons fill). `backend\.env.example` intentionally ships *placeholder* seed passwords. If you copy the example to `.env`, set `ADMIN_PASSWORD` and `DEMO_USER_PASSWORD` to the passwords you want, then delete `backend\jalsanket.db` and re-seed — seeding never overwrites existing accounts. If you don't need PostgreSQL, AI or custom settings, skip creating `.env` and the defaults below apply as-is.

| Variable | Built-in default (no `.env`) | Notes |
| --- | --- | --- |
| `APP_ENV` | `development` | Use `production` on a real deployment |
| `DATABASE_URL` | `sqlite:///./jalsanket.db` | SQLite file relative to the `backend` folder |
| `JWT_SECRET_KEY` | dev-only fallback (warning logged) | **Must** be replaced in any deployment. `.env.example` has the placeholder `replace-with-a-long-random-secret` |
| `JWT_ALGORITHM` | `HS256` | |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` (7 days) | |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `JalSanket Admin` / `admin@jalsanket.example` / `Admin@12345` | Used only when seeding |
| `DEMO_USER_NAME` / `DEMO_USER_EMAIL` / `DEMO_USER_PHONE` / `DEMO_USER_PASSWORD` | `Demo User` / `demo@jalsanket.example` / `9876543210` / `Demo@12345` | Used only when seeding |
| `OPEN_METEO_BASE_URL` | `https://api.open-meteo.com/v1/forecast` | Weather forecast endpoint (free, no key) |
| `OPEN_METEO_GEOCODING_URL` | `https://geocoding-api.open-meteo.com/v1/search` | Place-search endpoint (free, no key) |
| `WEATHER_TIMEOUT_SECONDS` | `8` | Upstream weather request timeout |
| `WEATHER_CACHE_TTL_SECONDS` | `600` | In-process live weather cache (fallback results are cached 60 s) |
| `WEATHER_GEOCODE_TTL_SECONDS` | `21600` | In-process geocoding cache (6 h) |
| `LIVE_WEATHER_DEFAULT_AREA_NAME` / `LIVE_WEATHER_DEFAULT_LAT` / `LIVE_WEATHER_DEFAULT_LNG` | `Bhagalpur, Bihar (Ganga riverside ward)` / `25.2560` / `87.0120` | Default location for `GET /api/weather/live` when no coordinates are supplied (landing strip, guest callers). Kept separate from the Patna sample-area centre (`DEFAULT_CITY_NAME` / `DEFAULT_LAT` / `DEFAULT_LNG`) |
| `DEFAULT_CITY_NAME` / `DEFAULT_LAT` / `DEFAULT_LNG` | `Patna` / `25.5941` / `85.1376` | Centre of the sample shelter/report area and default frontend preset |
| `AI_API_KEY` | empty | **Leave empty** to use the built-in bilingual rule-based analysis. Set a key to enable AI-generated analysis |
| `AI_API_BASE_URL` | `https://api.openai.com/v1` | Any OpenAI-compatible API root; requests go to `{AI_API_BASE_URL}/chat/completions` |
| `AI_MODEL` | `gpt-4o-mini` | Model name your key/endpoint can access |
| `AI_TIMEOUT_SECONDS` | `20` | Upstream AI timeout before falling back to rule-based text |
| `UPLOAD_DIR` | `uploads` | Local folder (relative to `backend/`) for validated report photos; served read-only at `/uploads` |
| `MAX_UPLOAD_SIZE_MB` | `5` | Maximum report photo size |
| `OSRM_BASE_URL` | `https://router.project-osrm.org` | Free public OSRM demo server (no key); requests go to `{OSRM_BASE_URL}/route/v1/driving/...` |
| `OSRM_TIMEOUT_SECONDS` | `8` | Upstream routing timeout before switching to the labelled straight-line fallback |
| `ROUTE_CACHE_TTL_SECONDS` | `300` | In-process OSRM response cache |
| `ROUTE_HAZARD_RADIUS_M` | `250` | A route is flagged when it passes within this many metres of an active hazard-category report |
| `NOMINATIM_SEARCH_URL` | `https://nominatim.openstreetmap.org/search` | OpenStreetMap Nominatim endpoint used by `GET /api/routes/geocode` (free, no key) |
| `NOMINATIM_USER_AGENT` | `JalSanket-Prototype/0.5 (local development; flood awareness prototype)` | Descriptive User-Agent sent to Nominatim (public policy asks callers to identify the app); add a real contact before a shared deployment |
| `NOMINATIM_TIMEOUT_SECONDS` | `6` | Upstream place-search timeout before the API returns `503` |
| `NOMINATIM_CACHE_TTL_SECONDS` | `21600` | In-process place-search cache (6 h) |
| `NOMINATIM_MIN_INTERVAL_SECONDS` | `1` | Minimum spacing between outbound Nominatim calls (public policy: at most 1 request/second) |
| `EMAIL_PROVIDER` | `auto` | `auto` uses Resend when `RESEND_API_KEY` is set, else SMTP when `SMTP_HOST` is set, else `none` (no delivery). Force one with `resend`, `smtp` or `none` |
| `FRONTEND_URL` | `http://localhost:5173` | Public frontend URL used to build the verification link `{FRONTEND_URL}/verify-email?token=…` |
| `EMAIL_VERIFICATION_EXPIRE_MINUTES` | `10` (10 minutes) | Verification link / OTP lifetime |
| `EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` | `60` | Minimum wait between resend emails for the same account |
| `EMAIL_FROM_NAME` / `EMAIL_FROM_EMAIL` | `JalSanket` / `no-reply@jalsanket.example` | Sender shown in the From header. With Resend the sending domain must be verified; the shared `onboarding@resend.dev` sender only delivers to the Resend account owner's address (or Resend test addresses such as `delivered@resend.dev`) |
| `EMAIL_TIMEOUT_SECONDS` | `10` | Outbound timeout for the Resend HTTPS call / SMTP send |
| `RESEND_API_KEY` / `RESEND_API_URL` | empty / `https://api.resend.com/emails` | Resend API key and endpoint |
| `SMTP_HOST` / `SMTP_PORT` | empty / `587` | SMTP relay host and port (e.g. `smtp.gmail.com`, `smtp-relay.brevo.com`, `smtp.eu.mailgun.org`, `email-smtp.<region>.amazonaws.com`) |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | empty | SMTP credentials (for Gmail use an App Password) |
| `SMTP_USE_TLS` / `SMTP_USE_SSL` | `true` / `false` | STARTTLS upgrade (true for port 587; set false for a plain local test server) / implicit TLS from the first byte (true for port 465; takes precedence) |
| `ALERT_ACTIVE_WINDOW_MINUTES` | `360` | **Feature 2.** How long an automatic High/Critical rainfall alert stays active without a fresh confirming live evaluation; stale rows are swept lazily and never returned |
| `ALERT_EMAIL_COOLDOWN_MINUTES` | `60` | **Feature 2.** Minimum gap between automatic High/Critical alert emails for the same user + area (prevents duplicate spam) |
| `ALERT_TEST_COOLDOWN_SECONDS` | `30` | **Feature 2.** Minimum gap between manual **Test Alert** emails for the same user (`429 test_alert_cooldown` with `retry_after_seconds`) |
| `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES` | `1440` (24 h) | **Feature 2.** Lifetime of a Family Circle contact's email-verification link (`/verify-circle-email?token=…`) |

Generate a strong JWT secret with:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Seed passwords must be at least 8 characters and contain a letter and a number. Seeding is idempotent: existing accounts are never modified, so delete `jalsanket.db` (SQLite) and re-seed if you want to recreate the accounts after changing the seed variables.

**Enabling AI analysis:** set `AI_API_KEY` (plus `AI_API_BASE_URL` / `AI_MODEL` if not using OpenAI) in `backend\.env` and restart the backend. The AI card badge changes from *Rule-based* to *AI generated* (`source_label: "ai_generated"`). If the provider fails or returns invalid JSON, the response falls back to rule-based analysis (`source_label: "rule_based_fallback"`) so the card is never empty. Prototype risk levels and weather numbers never come from the AI model.

**Weather fallback:** if Open-Meteo is unreachable or returns an error, the overview is built from labelled fallback estimates (`data_source: "fallback_estimate"`, with `fallback_reason`). The dashboard and map show a **Fallback estimate** badge and an explanatory note, so fallback numbers are never presented as live observations. The public `GET /api/weather/live` endpoint and the dashboard's **Live weather & rainfall** card behave the same way: green **Live Data** only when `is_live` is true, amber **Fallback estimate** otherwise (with the `fallback_reason` shown), and fallback snapshots are cached for at most 60 seconds so recovery is quick. River water levels are **not connected** to any live gauge API and are labelled **Not connected** on the card.

**Live weather cache:** `GET /api/weather/live` (and the overview, which shares the same in-process cache) keeps each coordinate's snapshot for `WEATHER_CACHE_TTL_SECONDS` (600 s = 10 minutes). Repeat calls inside that window return `cache.hit: true` and the same `fetched_at` without calling Open-Meteo again; the card/strip says *From the 10-minute cache* vs *Freshly fetched from Open-Meteo*. The **Reload live data** button re-requests the endpoint (it still respects the cache) and updates the timestamp.

**Routing fallback:** if the OSRM demo server is unreachable, slow or returns no route, `/api/routes/find` returns `data_source: "fallback_estimate"` with a `fallback_reason` and a single straight-line alternative. The page shows a **Fallback estimate · straight-line** badge, says the value is not driving directions, and keeps the disclaimer visible. The public OSRM demo server is shared infrastructure — fine for a prototype, not an SLA for production traffic.

**Place-search fallback (Safe Routes):** if Nominatim is unreachable, rate-limited or returns an unusable reply, `GET /api/routes/geocode` answers `503` and the route planner shows "Place search is unavailable right now. Pick a quick location, click the map, or try again." No suggestions are invented. Quick-location chips, map pin and current location keep working. The public Nominatim service is shared infrastructure — fine for a prototype, not an SLA for production traffic; set `NOMINATIM_USER_AGENT` to include a real contact before shared use.

### Email verification delivery

Email verification uses the app's own FastAPI backend — there is no Supabase, Firebase or third-party auth service. The backend issues a random 256-bit token, stores only its SHA-256 hash (`email_verification_tokens`), and emails a link to `{FRONTEND_URL}/verify-email?token=…` (bilingual plain-text + HTML, composed in the account's `preferred_language`). Issuing a new link invalidates older ones for that account.

**The default (no keys in `backend\.env`) is honest, not fake:** no email is sent, new accounts stay unverified, the pending panel shows *"Email delivery isn't configured on this server yet"*, and `POST /api/auth/resend-verification` answers `503 {"code": "email_delivery_not_configured"}`. In development (`APP_ENV=development`) the backend log prints a `WARNING` line with the verification link (`… was not sent. Development-only link …`) so you can test the flow locally. In production that link is never logged — only a startup warning that email delivery is not configured. Register and resend never return the raw token in an API response.

**To send real verification emails**, add ONE of these groups to `backend\.env` and restart the backend:

**Resend (recommended, HTTPS API):**

```dotenv
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxx
EMAIL_FROM_EMAIL=no-reply@your-verified-domain.com   # or onboarding@resend.dev for a quick test
EMAIL_FROM_NAME=JalSanket
FRONTEND_URL=http://localhost:5173                   # set to your deployed frontend URL in production
```

With `onboarding@resend.dev` as the sender, Resend only accepts recipients at your Resend account owner's address (or Resend test addresses such as `delivered@resend.dev`); requests to other domains are rejected with HTTP 422 and the API reports `email_delivery_failed`. To email real users, verify a domain at resend.com/domains and set `EMAIL_FROM_EMAIL` to an address on that domain (e.g. `no-reply@yourdomain.com`).

**SMTP (Gmail App Password, Brevo, Mailgun, Amazon SES, …):**

```dotenv
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com            # or smtp-relay.brevo.com, smtp.eu.mailgun.org, email-smtp.<region>.amazonaws.com
SMTP_PORT=587                       # 465 with SMTP_USE_SSL=true and SMTP_USE_TLS=false
SMTP_USERNAME=your-smtp-username
SMTP_PASSWORD=your-smtp-password-or-app-password
SMTP_USE_TLS=true
SMTP_USE_SSL=false
EMAIL_FROM_EMAIL=your-address@example.com
FRONTEND_URL=http://localhost:5173
```

With `EMAIL_PROVIDER=auto` (the default) you can omit that line: Resend is picked when `RESEND_API_KEY` is set, otherwise SMTP when `SMTP_HOST` is set. Optional tuning: `EMAIL_VERIFICATION_EXPIRE_MINUTES` (default 10 = 10 minutes), `EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` (default 60), `EMAIL_TIMEOUT_SECONDS` (default 10). The verification email states the expiry dynamically ("This link expires in 10 minutes." / "यह लिंक 10 मिनट में समाप्त हो जाएगा।"), and the pending-verification panel tells the user the link expires in 10 minutes. The startup log states which provider is active (`Email delivery is configured via resend.` / `... via smtp.`). If a provider is configured but the send fails (bad key, unverified sender, timeout, relay down), the register response reports `verification_email_sent: false` and the token is revoked so the 60-second cooldown is not consumed; resend answers `502 {"code": "email_delivery_failed"}`.

No new Python packages are needed for either transport (`urllib.request` / `smtplib` from the standard library).

### Feature 2 — alert engine, alerts email and Family Circle verification

Feature 2 reuses the same email transport, sender (`EMAIL_FROM_NAME` / `EMAIL_FROM_EMAIL`), `FRONTEND_URL` and `EMAIL_TIMEOUT_SECONDS` settings described above. No extra keys are required for the alert engine itself; the live evaluation calls Open-Meteo through the existing weather service (10-minute cache, timeout and labelled fallback).

- **Thresholds (24 h rainfall):** **Low** `< 15 mm`, **Moderate** `15–<35 mm`, **High** `35–60 mm`, **Critical** `> 60 mm`. The evaluated value is the larger of observed last-24 h and forecast next-24 h rainfall and is recorded as `rainfall_basis: "last_24h"` or `"next_24h"`. Automatic alerts are created only at **High (Orange)** or **Critical (Red)**.
- **Live-only:** only `data_source: "live_open_meteo"` can create, refresh, escalate or resolve an alert. When Open-Meteo is unreachable the response is a labelled `fallback_estimate` with `auto_alert_eligible: false`; alerts are left untouched, no email is sent, and the Dashboard panel shows a fallback state without an alert level.
- **Dedupe, refresh and expiry:** one active row per user + coordinate key (`lat,lng` rounded to 3 decimals) in `rainfall_alerts`. A confirming live check refreshes `updated_at` / `expires_at`; escalation (High → Critical) updates level and rainfall; a drop below High resolves the row; rows older than `ALERT_ACTIVE_WINDOW_MINUTES` expire and are swept lazily. The Feature 2 tables are separate from the Phase 4 sample `alerts` feed and dispatch previews.
- **Alert emails:** on a new High/Critical alert or an escalation, an email is sent to the account holder plus every Family Circle member whose email is **verified**. Each delivery attempt is logged in `alert_notifications` with per-recipient status, masked addresses only and cooldown bookkeeping. Automatic emails are rate-limited per user + area by `ALERT_EMAIL_COOLDOWN_MINUTES`, and a same-level refresh does **not** re-send (`email_skipped_reason: "not_required"`); a cooldown block records `email_skipped_reason: "cooldown"`. Delivery is reported honestly as `sent` / `partial` / `failed` / `unconfigured` (nothing is faked when no email provider is configured).
- **Test Alert:** `POST /api/alert-engine/test` sends a clearly labelled **simulated High (42 mm)** email to you and your verified circle contacts so you can check the full flow at any time. It never calls Open-Meteo, never creates or changes a real alert, and is rate-limited per user by `ALERT_TEST_COOLDOWN_SECONDS` (`429 {"code": "test_alert_cooldown", "retry_after_seconds": n}` + `Retry-After`). The Dashboard shows the delivery status, provider, masked recipients and a cooldown countdown; the simulated email is clearly marked as a test in both English and हिंदी.
- **Family Circle email verification:** a member's optional email starts unverified. `POST /api/circle/members/{id}/email/send` emails a one-time link `{FRONTEND_URL}/verify-circle-email?token=…` (raw 256-bit token never returned by the API; only its SHA-256 hash is stored, valid `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES`). Sending is rate-limited to one email per member per 60 seconds (`429 resend_cooldown` + `Retry-After`). Opening the link calls the public `POST /api/circle/verify-email`; re-opening a link that already verified the address is idempotent (`already_verified: true`). Changing or removing the member's email resets verification; a `PATCH` that repeats the unchanged email does not. Failed sends clear the pending token and cooldown so the owner can retry immediately.
- **Prototype honesty:** every alert and email says the indicator is a transparent rainfall-threshold prototype, **not** an official government flood warning, and in a real emergency to call **112**.

### PostgreSQL instead of SQLite

1. Create a database and user in PostgreSQL, e.g. `jalsanket` / `jalsanket_user`.
2. In `backend\.env` set:

   ```dotenv
   DATABASE_URL=postgresql://jalsanket_user:your_db_password@localhost:5432/jalsanket
   ```

3. Re-run the seed command; tables are created automatically:

   ```powershell
   .\.venv\Scripts\python.exe -m app.utils.seed
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```

`psycopg2-binary` is already listed in `requirements.txt`. (The automatic `flood_reports` rebuild migration is SQLite-only; on an existing PostgreSQL database add the `photo_url` column and the new category constraint manually or recreate the table before seeding.)

### Frontend — `frontend\.env` (optional)

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8000` | Backend base URL, no trailing slash and no `/api` suffix. Report photos are resolved against this origin (`/uploads/...`) |
| `VITE_SHOW_DEMO_CREDENTIALS` | unset | Set to `true` to show the demo quick-fill panel in a production build |

Copy `frontend\.env.example` to `frontend\.env` to change these; restart `npm run dev` after editing. Map tiles are loaded directly from OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) by the browser, so no tile key is needed.

---

## Routes

| Path | Access | What it shows in Phase 4 |
| --- | --- | --- |
| `/` | Public | Landing page: animated hero, sample zone preview card, **live weather strip** (`#live-weather-strip`, default Bhagalpur / Ganga riverside ward via public `/api/weather/live`, tagged **Live Data** with timestamp and Open-Meteo attribution), How It Works (all 4 steps live), **6 live feature cards** (Hyperlocal Risk, Live Flood Map & Safe Routes, Citizen Reporting, Family Safety Circle, Multi-Channel Alerts, Help Requests) with Phase badges, CTA |
| `/about` | Public | Vision, data-honesty principle, honest Phase 4 status (10 "Available now" items, 2 "Coming in next phases" items), Team NextGen Innovators |
| `/login`, `/signup` | Public (guests) | Working auth forms. Signed-in **verified** users are redirected to their home; an unverified signed-in account stays on `/signup` (verification-pending panel) or `/login` so it can finish verifying or switch accounts. New sign-ups see *"Check your email to verify your account"*, a **Resend verification email** button and a 60-second cooldown |
| `/verify-email?token=…` | Public | Landing page for the emailed verification link. Verifies the token, applies the fresh session and offers **Go to dashboard** (or **Go to login** for guests). Invalid, expired, already-used or missing tokens show a clear error with a way forward. Works in a second tab while the original tab is waiting — the waiting tab re-checks on focus and unlocks |
| `/verify-circle-email?token=…` | Public | **Feature 2:** landing page for a Family Circle member's emailed verification link. Calls `POST /api/circle/verify-email` and shows verifying → success (**Thank you, {name}**, with **Go to Family Circle** when signed in or **Go to login** for guests) → already-verified (re-opened link) → error (missing/invalid/expired token, network, generic). Stays reachable for signed-in users; never renders the raw token; fully EN/हिंदी |
| `/logout` | Public helper | Clears the session and returns to `/` (used by the Log out buttons) |
| `/dashboard` | Verified user | **Feature 2 `Active rainfall alerts` panel (`#active-alerts`, above `#weather-overview`):** checked area, live level (Low/Moderate/High/Critical), evaluated 24 h rainfall (observed vs forecast + basis), Live/Fallback badge, checked timestamp, active alert cards (level, rainfall, triggered/updated/expires, last email status), safety tips, **Re-check now**, and a simulated **Test Alert** button with honest delivery status + cooldown. Carries the later sections unchanged: location bar + weather overview, metric cards (Temperature and Rain carry a **Live Data** badge), **Live weather & rainfall card** (`#live-weather`), rainfall chart, AI analysis card, prototype risk breakdown, map preview, nearest shelters, recent reports, 10 module cards (9 live + Profile planned) |
| `/map` | Verified user | Interactive Leaflet local flood map with your location, shelters and reports (sample + community), layer toggles, legend, popups, conditions sidebar; supports `?focus=shelter&id=` and `?focus=report&id=`. A **Local map / Bihar risk map** tab switcher links to `/flood-risk` (the local map's pins and layers are unchanged) |
| `/flood-risk` | Verified user | **Feature 1:** interactive flood-risk map for **16 major Bihar districts** — colour-coded Green / Yellow / Orange / Red risk zones + district pins derived from live Open-Meteo weather, district popups (risk, rainfall last/next 24 h, peak hourly, conditions, temperature, last updated, Prototype badge, Fallback chip when not live), live/partly-live/fallback source badge, risk-level legend with live counts, risk-sorted district list, **Locate me** GPS pin with graceful fallbacks, prototype disclaimer, Open-Meteo attribution, EN/हिंदी, responsive from 320 px |
| `/shelters` | Verified user | Location-aware shelter locator: lists shelters within 100 km of your active location (nearest 6 with an amber notice when none are that close), operational-first then nearest, with search, status filter, radius chip, capacity when listed, badges, View on map and Directions; supports `?focus=<id>` |
| `/report` | Verified user | Photo-capable community flood report form (map pin picker + current location), Unverified notice, and **My submitted reports** with Unverified / Verified / Rejected badges |
| `/routes` | Verified user | Safe-route awareness: start/destination free-text search with OSM Nominatim autocomplete plus quick-location chips, map pin and current location; route alternatives from OSRM with distance/duration, nearby reported hazards flagged on the map, always-visible disclaimer and labelled fallback |
| `/timeline` | Verified user | Newest-first community timeline (alerts, rainfall, reports, risk changes, admin updates) with filter pills, area search, source/timestamp badges and labelled sample events |
| `/alerts` | Verified user | **Phase 4:** sample flood alerts with severity filters, and a simulated SMS / voice-call dispatch preview panel + saved preview history (nothing is sent; recipients masked) |
| `/family` | Verified user | **Phase 4 + Feature 2:** Family Safety Circle — your self check-in, trusted members (add / edit / status / remove), self-reported statuses with timestamps and notes; optional member email with masked display, verified / pending / unverified badge, **Send verification email** button + cooldown and honest send feedback (verified contacts receive High/Critical rainfall alert emails) |
| `/assistance` | Verified user | **Phase 4:** Help Requests — structured request form, your requests with status filter, Mark resolved / Cancel / Reopen, `tel:112` / `tel:108` links and the "not sent to responders" note |
| `/guide` | Verified user | **Phase 4:** Emergency Guide — 7 published Indian helplines with `tel:` links, before/during/after steps, device-only checklists in `localStorage`, disclaimers |
| `/profile` | Verified user | Labelled **Planned** placeholder page describing what the module will do |
| `/admin` | **Admin only** | Admin console with status cards, moderation panel preview, empty activity list (no review actions yet) |
| anything else | Public | 404 page with links home / to the dashboard |

Guests visiting a protected URL are redirected to `/login` and returned to the intended page after logging in. A **logged-in but unverified** user visiting any protected URL (or `/admin`) sees the verification prompt — *"Check your email to verify your account"*, the Resend button + 60-second cooldown, a language switcher and Log out — in place of the module, while the URL they wanted stays in the address bar and unlocks as soon as verification completes. A signed-in non-admin visiting `/admin` is redirected to `/dashboard`.

The signed-in navbar shows **Dashboard, Flood Map, Shelters, Report, Safe Routes, Timeline** as direct links on desktop, plus a **More** dropdown with **Alerts, Family Safety Circle, Help Requests, Emergency Guide** and **Profile** (marked Planned). The dropdown closes on Escape, outside click or navigation. The mobile drawer lists all live modules plus the planned Profile item (11 links, with a group label). Compact sizing keeps all desktop controls plus Admin, the language switcher and Log out fitting at 1024px; at narrower desktop widths Log out becomes an icon button with an accessible label. The navbar renders as a floating frosted-glass bar inset from the viewport edges (a 56 px bar inside the 72 px header) with an emerald-tinted active pill plus a short bottom indicator, highlights the active row inside the More dropdown and the mobile drawer (which opens as a rounded floating sheet), gives the dropdown a labelled header, and keeps every header control at a 44 px minimum touch target with visible focus rings.

---

## API reference

Base URL: `http://localhost:8000`. Interactive docs: `/docs` (OpenAPI JSON at `/openapi.json`). All endpoints except health, register, login, verify-email and the public live-weather / district flood-risk / circle-verify-email endpoints require a Bearer JWT. Every endpoint except the `/api/auth/*` ones, the public `/api/weather/live`, `/api/flood-risk/districts` and `/api/circle/verify-email` endpoints (and the static `/uploads`) additionally requires the token's account to have a **verified email**; an unverified account receives `403 {"detail": {"code": "email_not_verified", "message": "Please verify your email address before using this feature."}}`.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | — | Service info |
| `GET` | `/api/health` | — | Health check (`version: 0.4.0`) |
| `POST` | `/api/auth/register` | — | Create a `user` account and receive a token. `201`. New accounts start unverified; the response also carries `verification_required`, `email_delivery_configured`, `verification_email_sent` and `resend_after_seconds` (60). `409` on duplicate email, `422` on invalid input. Never returns the raw verification token |
| `POST` | `/api/auth/login` | — | Email + password login. `401` on bad credentials. Succeeds for unverified accounts too (`verification_required: true`) so the UI can show the verification prompt |
| `GET` | `/api/auth/me` | Bearer JWT | Current user profile, including `email_verified` and `email_verified_at` |
| `PATCH` | `/api/auth/me/language` | Bearer JWT | Sync `preferred_language` (`en` or `hi`) |
| `POST` | `/api/auth/verify-email` | — | Body `{ token }` (the token from the emailed link). On success marks the email verified and returns `200` with a fresh auth response. Idempotent for an already-verified link. `400 {"code": "invalid_token"}` for an unknown/tampered token, `400 {"code": "token_expired"}` for an expired one, `422` for a malformed body |
| `POST` | `/api/auth/resend-verification` | Bearer JWT | Email a fresh verification link to the signed-in unverified account (older links stop working). `200` with verification status; `429 {"code": "resend_cooldown", "retry_after_seconds": n}` + `Retry-After` header inside the 60 s cooldown; `400 {"code": "already_verified"}`; `503 {"code": "email_delivery_not_configured"}` when no provider is configured (nothing is sent or faked); `502 {"code": "email_delivery_failed"}` if the configured provider rejects the send |
| `GET` | `/api/auth/verification-status` | Bearer JWT | Authoritative verification state for the signed-in account: `{ email, email_verified, email_verified_at, verification_required, email_delivery_configured, active_email_provider, resend_after_seconds }` |
| `GET` | `/api/weather/overview?lat=&lng=&area_name=&lang=` | Bearer JWT | Weather snapshot, prototype risk indicator, AI/rule-based analysis, nearby shelters & recent reports |
| `GET` | `/api/weather/live?lat=&lng=&area_name=` | — (public) | **Step 2 live data.** Compact weather + rainfall snapshot from **Open-Meteo** for the requested coordinates: `location` (with `is_default`), `data_source`, `is_live`, `current`, `rainfall` (last/next 24 h), `hourly` (24 points), `fetched_at`, `fallback_reason`, `cache` and `attribution`. Omit `lat`/`lng` to use the default **Bhagalpur / Ganga riverside ward** location; sending only one of `lat`/`lng` → `422 {"detail": {"code": "incomplete_coordinates", …}}`; out-of-range or non-numeric coordinates → `422`. Live snapshots are cached in-process for 10 minutes; unreachable upstream returns `200` with `is_live: false` and a `fallback_estimate` (cached ≤ 60 s). Exposes no user data |
| `GET` | `/api/flood-risk/districts` | — (public) | **Feature 1.** Four-level flood risk for **16 major Bihar districts** derived from live **Open-Meteo** weather/rainfall. Returns `generated_at`, `data_source` (`live_open_meteo` \| `mixed` \| `fallback_estimate`), `live_count`, `total_count`, `cache_ttl_seconds` (600), `thresholds`, `attribution` and `districts[]` with `id`, `name`, `name_hi`, `lat`, `lng`, `risk` (`level`: Low/Moderate/High/Critical, `level_key`, `score`, `max_score`, `factors`), `current`, `rainfall`, `data_source`, `is_live`, `fetched_at`, `fallback_reason`. Reuses the 10-minute per-coordinate weather cache; one district failing yields a labelled fallback for that district only (`data_source: "mixed"`). No API key, no user data. Prototype rainfall thresholds — not an official flood warning |
| `GET` | `/api/alert-engine/active?lat=&lng=&area_name=` | Bearer JWT | **Feature 2.** The signed-in user's non-expired **live rainfall alerts** (newest first) plus `thresholds` (`moderate_min_mm: 15`, `high_min_mm: 35`, `critical_min_mm: 60`), `auto_alert_levels: ["high", "critical"]`, `active_window_minutes` and `cooldown_minutes`. Optional area filter: both `lat`+`lng`, or `area_name` (sending only one of `lat`/`lng` → `422`). Stale rows are lazily expired and never returned. Empty on the seeded baseline |
| `POST` | `/api/alert-engine/evaluate` | Bearer JWT | **Feature 2.** Body `{ area_name (2–120), lat, lng, force_refresh? }`. Fetches the live Open-Meteo snapshot, evaluates 24 h rainfall = `max(observed last 24 h, forecast next 24 h)` and returns `level`, `rainfall_mm`, `observed_24h_mm`, `forecast_24h_mm`, `rainfall_basis`, `thresholds`, `data_source`, `is_live`, `fetched_at`, `fallback_reason`, `auto_alert_eligible`, `alert_created`, `alert_resolved`, `alert`, `active_alerts`, `email` (delivery report, masked recipients only) and `email_skipped_reason` (`cooldown` / `not_required`). At **High/Critical** on live data it creates/refreshes/ escalates the active alert and emails the account + verified Family Circle contacts (area cooldown, escalation-only); below High it resolves an existing alert. A `fallback_estimate` never changes alerts (`auto_alert_eligible: false`) |
| `POST` | `/api/alert-engine/test` | Bearer JWT | **Feature 2 Test Alert.** Body optional `{ area_name?, lat?, lng? }`. Sends a clearly labelled **simulated High (42 mm)** email to the account + verified Circle contacts and returns `kind: "test"`, `is_test: true`, `is_real_alert: false`, `level: "high"`, `rainfall_mm: 42.0`, `area_name`, `generated_at`, `thresholds`, `note`, `test_cooldown_seconds` and `email` (`status` `sent`/`partial`/`failed`/`unconfigured`, `provider`, masked `recipients`, counts). Never uses live weather and never creates/changes an alert. `429 {"code": "test_alert_cooldown", "retry_after_seconds": n}` + `Retry-After` inside `ALERT_TEST_COOLDOWN_SECONDS` |
| `GET` | `/api/weather/geocode?q=` | Bearer JWT | Place search via Open-Meteo geocoding (English labels). `503` if upstream is unavailable |
| `GET` | `/api/locations` | Bearer JWT | The signed-in user's saved locations (primary first) |
| `POST` | `/api/locations` | Bearer JWT | Save a location (max 20 per user; first is auto-primary). `201` |
| `PATCH` | `/api/locations/{id}` | Bearer JWT | Update label/coordinates or mark `is_primary` (clears siblings). `404` if not owned |
| `DELETE` | `/api/locations/{id}` | Bearer JWT | Delete a saved location; deleting the primary promotes the earliest remaining. `204` |
| `GET` | `/api/shelters?search=&status=&lat=&lng=` | Bearer JWT | List shelters (18 seeded sample entries; optionally filtered by text / `operational` / `non_operational`); with `lat`/`lng` adds `distance_km` (haversine, 2 d.p.) and sorts nearest first. The `/shelters` page calls it with the active location and applies its own 100 km radius + nearest-6 fallback |
| `GET` | `/api/reports?status=&category=&limit=&lat=&lng=` | Bearer JWT | List flood reports (filter by status/category — categories include `waterlogging`, `rising_water`, `flooded_road`, `blocked_route`, `other`; cap with `limit`, default 60); with `lat`/`lng` adds `distance_km` and sorts nearest first |
| `POST` | `/api/reports/photo` | Bearer JWT | Upload a report photo as JSON `{ filename, content_type, data }` (`data` = base64, raw or `data:image/...;base64,` prefix). JPG/PNG/WebP, ≤ 5 MB. Returns `{ photo_url, content_type, size_bytes, filename }`; `415` wrong type, `413` too large, `422` invalid |
| `POST` | `/api/reports` | Bearer JWT | Create a report linked to the current user. `status` is **always** `unverified`; optional `photo_url` must be a previously uploaded `/uploads/reports/<32-hex>.<ext>` file. Auto-logs a timeline event (`event_type: "report"`, `source_label: "user_submitted"`). `201` |
| `GET` | `/api/reports/my?limit=` | Bearer JWT | The signed-in user's own reports, newest first (`limit` 1–100, default 50), including `status` |
| `POST` | `/api/routes/find` | Bearer JWT | Find driving route alternatives. Body `{ start: { lat, lng, label? }, destination: { lat, lng, label? } }` (10 m minimum separation). Returns alternatives, hazard flags, recommended index, data source and the mandatory disclaimer |
| `GET` | `/api/routes/geocode?q=&lang=` | Bearer JWT | **Final polish:** free-text place search for the route planner. `q` 2–120 chars; returns up to 6 OpenStreetMap Nominatim suggestions in India as `{ query, results: [{ place_id, name, label, lat, lng, category, type }] }`. `lang` = `en` (default) or `hi` (Hindi labels preferred). `503` when Nominatim is unavailable; `422` for a missing or too-short `q` |
| `GET` | `/api/timeline?event_type=&area=&limit=` | Bearer JWT | Newest-first timeline events. `event_type` = `all` (default) or `alert` / `rainfall` / `report` / `risk_change` / `admin_update`; `area` matches area names (case-insensitive substring); `limit` 1–200, default 60 |
| `GET` | `/api/alerts?severity=&limit=` | Bearer JWT | List **simulated sample alerts**, newest first. `severity` = `all` (default) / `low` / `moderate` / `high`; `limit` 1–100, default 50. Each item carries `is_simulated: true` |
| `GET` | `/api/alerts/dispatches?limit=` | Bearer JWT | The signed-in user's saved **simulated dispatch previews**, newest first (`limit` 1–50, default 20). Includes `status: "simulated"`, masked recipients and `preview_text` |
| `POST` | `/api/alerts/{alert_id}/dispatch` | Bearer JWT | Save a **simulated** SMS / voice-call dispatch preview. Body `{ channel: "sms" \| "voice_call", include_self: true, include_circle: true }` (at least one recipient group). Recipients = your own account phone and/or circle members with a phone; stored **masked only** (`******3210`). Returns `201` with `status: "simulated"` and the `[SIMULATED …]` preview text. `404` unknown alert; `422` no usable phone number or neither group selected. **Nothing is sent and no call is placed** |
| `GET` | `/api/circle` | Bearer JWT | Your own check-in status + your circle: `{ self_status: { status, note, updated_at }, members, member_count, max_members: 30 }`. Empty baseline: `self_status.status = "unknown"`, no members |
| `PUT` | `/api/circle/me/status` | Bearer JWT | Record or update **your own** check-in. Body `{ status: "safe" \| "need_help" \| "evacuating" \| "unknown", note? }` (note ≤ 240). Sets `updated_at` to now (UTC) |
| `POST` | `/api/circle/members` | Bearer JWT | Add a trusted member. Body `{ name (2–80), relation (2–40), phone?, email? (≤ 254, valid address, normalised lowercase), area_name? (≤ 120), contact_note? (≤ 120) }`. New members start as `status: "unknown"`; an email starts unverified. `201`; `409` once 30 members exist; `422` invalid phone (7–15 digits, optional `+`), invalid email or text. Responses include `phone_masked`, `email_masked` (`m***@example.com`) and `email_verified` / `email_verification_pending` |
| `PATCH` | `/api/circle/members/{member_id}` | Bearer JWT | Update your member's details and/or check-in status (`status`, `status_note` ≤ 240), including `email`. Supplying `status` refreshes `status_updated_at` and replaces the old note unless a new `status_note` is sent in the same request. **Feature 2:** a changed or removed email resets verification (`email_verified: false`, token + cooldown cleared); sending the **unchanged** email does not reset it. `404` if not yours; `422` if no fields or invalid email |
| `DELETE` | `/api/circle/members/{member_id}` | Bearer JWT | Remove a member from your circle (also removes any pending verification state). `204`; `404` if not yours |
| `POST` | `/api/circle/members/{member_id}/email/send` | Bearer JWT | **Feature 2.** Email the member a one-time verification link to `{FRONTEND_URL}/verify-circle-email?token=…` (24 h default). Returns `{ member_id, email_masked, email_sent: true, email_configured: true, already_verified: false }`; the raw token is never returned. Errors: `400 email_missing` (no email saved), `400 already_verified`, `429 resend_cooldown` (+ `retry_after_seconds`, `Retry-After`; 60 s), `503 email_delivery_not_configured` (no provider; nothing stored/faked), `502 email_delivery_failed` (provider rejected; pending token + cooldown cleared so you can retry) |
| `POST` | `/api/circle/verify-email` | — (public) | **Feature 2.** Body `{ token }` from the emailed link. Marks the member's email verified and returns `{ verified: true, already_verified, member_name }`; re-opening a link that already verified the address is idempotent (`already_verified: true`). `400 {"code": "invalid_token"}` for an unknown/tampered/replaced token, `400 {"code": "token_expired"}` after 24 h, `422` malformed body. Only a SHA-256 hash is stored; the raw token is never returned |
| `GET` | `/api/help-requests?status=&limit=` | Bearer JWT | **Your own** help requests, newest first. `status` = `all` (default) / `open` / `resolved` / `cancelled`; `limit` 1–100, default 50. Private to your account — other users never see your requests and get `404` when they try to change one of your ids |
| `POST` | `/api/help-requests` | Bearer JWT | Save a structured request **for your own tracking** (never dispatched). Body `{ need_type: "rescue" \| "evacuation" \| "medical" \| "food" \| "water" \| "other", severity: "low" \| "moderate" \| "high", people_count: 1–500, area_name: 2–120, location_note? (≤ 300), details: 5–2000 }`. Always saved with `status: "open"`. `201` |
| `PATCH` | `/api/help-requests/{request_id}` | Bearer JWT | Change the status of **your own** request: `{ status: "open" \| "resolved" \| "cancelled" }`. Refreshes `updated_at`. `404` if not yours. No responder is notified |
| `GET` | `/uploads/reports/<file>` | — (static) | Validated report photo uploaded via `/api/reports/photo` |

All endpoints with coordinates validate latitude/longitude ranges. `lang` defaults to the user's `preferred_language` when omitted. The Phase 4 endpoints create no new environment variables; the final polish adds only the optional `NOMINATIM_*` settings for place search, email verification adds the `EMAIL_*` / `RESEND_API_KEY` / `SMTP_*` / `FRONTEND_URL` settings, and **Feature 2** adds `ALERT_ACTIVE_WINDOW_MINUTES`, `ALERT_EMAIL_COOLDOWN_MINUTES`, `ALERT_TEST_COOLDOWN_SECONDS` and `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES` (see Configuration). Error responses for verification, circle email sending/verifying and Test Alert cooldown use a structured `detail: { code, message, … }` object, while older auth errors (± bad credentials, duplicate email) keep their plain-string `detail`.

**Phase 4 honesty guarantees enforced by the API:** dispatch records are always stored with `status: "simulated"` and only masked phone numbers; preview text is prefixed `[SIMULATED SMS — NOT SENT]` or `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]` (with Hindi equivalents when the account language is `hi`); a new help request is always `open`; circle and help-request rows are scoped to the signed-in owner; every alert has `is_simulated: true`.

**Feature 2 honesty guarantees enforced by the API:** automatic alerts are created/updated/resolved only from a live Open-Meteo snapshot (`data_source: "live_open_meteo"`); a fallback estimate returns `auto_alert_eligible: false` and never touches alerts or sends email; a Test Alert is always labelled `kind: "test"`, `is_real_alert: false` with simulated High 42 mm content and never creates an alert; alert and circle-verification responses expose only **masked** recipient addresses (`m***@example.com`) and never raw tokens or token hashes; the public verify endpoint only ever reports the member's name; cooldowns are enforced server-side; and no email is faked when no provider is configured (`status: "unconfigured"` / `503 email_delivery_not_configured`).

### Route finder response (shape)

```json
{
  "start": { "lat": 25.5941, "lng": 85.1376, "label": "Patna" },
  "destination": { "lat": 25.5925, "lng": 85.16, "label": "Kankarbagh" },
  "data_source": "osrm_live",
  "fallback_reason": null,
  "disclaimer": "Route information is for awareness only — JalSanket cannot guarantee any route is safe. Always follow official emergency instructions.",
  "hazard_radius_m": 250,
  "hazards_considered": 10,
  "alternatives": [
    {
      "index": 0,
      "distance_km": 5.2,
      "duration_minutes": 6.0,
      "geometry": [{ "lat": 25.5941, "lng": 85.1376 }, { "lat": 25.5925, "lng": 85.16 }],
      "passes_near_hazard": true,
      "hazards": [
        { "id": 4, "title": "Waterlogging near Kankarbagh bus stand", "category": "waterlogging", "severity": "moderate", "status": "unverified", "data_label": "sample_prototype", "area_name": "Kankarbagh", "lat": 25.592, "lng": 85.15, "distance_m": 150, "distance_km": 0.15 }
      ]
    }
  ],
  "recommended_index": 0,
  "generated_at": "2026-12-26T10:00:00Z"
}
```

(The values above illustrate the shape only.) `data_source` is `osrm_live` when the OSRM demo server answered, or `fallback_estimate` with a `fallback_reason` and a single straight-line alternative when it could not be reached. `recommended_index` points at the alternative with the fewest flagged hazards, then the shortest duration. Hazard flags only check active (`status != rejected`) reports in the hazard categories (`waterlogging`, `flooded_road`, `blocked_route`) within `hazard_radius_m` of the route geometry — **a route with no flags is not guaranteed safe**.

### Place search response (shape)

`GET /api/routes/geocode?q=Bhagalpur&lang=en` →

```json
{
  "query": "Bhagalpur",
  "results": [
    {
      "place_id": "123456",
      "name": "Bhagalpur",
      "label": "Bhagalpur, Bihar, India",
      "lat": 25.2425,
      "lng": 86.9842,
      "category": "boundary",
      "type": "administrative"
    }
  ]
}
```

(Values illustrate the shape only.) These are real OpenStreetMap Nominatim suggestions (Data © OpenStreetMap contributors), limited to India and capped at 6, with duplicate name+coordinate rows removed and labels/names trimmed to 240/120 characters. They are suggestions for choosing route endpoints — not a safety rating. Identical queries are served from an in-process cache (6 h, up to 256 entries) and outbound calls are spaced at least 1 s apart. When Nominatim cannot be reached or returns an unusable reply, the API answers **503** with `detail: "Place search is temporarily unavailable. Pick a quick location, click the map, or try again."`

### Report response (shape)

```json
{
  "id": 11,
  "user_id": 2,
  "title": "Waterlogged underpass",
  "description": "Knee-deep water, two-wheelers cannot pass.",
  "category": "blocked_route",
  "severity": "high",
  "status": "unverified",
  "data_label": "user_submitted",
  "area_name": "Kankarbagh, Patna",
  "lat": 25.5925,
  "lng": 85.16,
  "photo_url": "/uploads/reports/0123456789abcdef0123456789abcdef.png",
  "created_at": "2026-12-26T10:00:00Z",
  "updated_at": "2026-12-26T10:00:00Z"
}
```

`photo_url` is `null` when no photo was attached. Categories: `waterlogging`, `rising_water`, `flooded_road`, `blocked_route`, `other`. Severities: `low`, `moderate`, `high`. Statuses: `unverified` (always the initial state), `verified`, `rejected`. The client sends only the returned `photo_url`; the server rejects paths outside `/uploads/reports/<32 lowercase hex>.(jpg|png|webp)` or files that do not exist.

### Timeline event (shape)

```json
{
  "id": 19,
  "event_type": "report",
  "title": "New community report: Waterlogged underpass",
  "details": "Category: Blocked route · Severity: High · Area: Kankarbagh, Patna. Status: Unverified — awaiting administrator review.",
  "source_label": "user_submitted",
  "area_name": "Kankarbagh, Patna",
  "timestamp": "2026-12-26T10:00:00Z"
}
```

`event_type` is one of `alert`, `rainfall`, `report`, `risk_change`, `admin_update`. `source_label` is `sample_prototype` for seeded illustrative events, `user_submitted` for events auto-logged from community reports, and `system_generated` (reserved for future automated events).

### Alert and simulated dispatch (shapes)

```json
{
  "id": 1,
  "title": "Sample alert: Heavy rain and localised waterlogging likely",
  "message": "Sample demo alert — not a real weather warning. Slow-moving rain may cause waterlogging on low-lying roads. …",
  "severity": "high",
  "alert_type": "rainfall",
  "area_name": "Kankarbagh, Patna",
  "source_label": "sample_prototype",
  "issued_at": "2026-12-27T08:30:00+00:00",
  "is_simulated": true
}
```

```json
{
  "id": 1,
  "alert_id": 1,
  "alert_title": "Sample alert: Heavy rain and localised waterlogging likely",
  "channel": "sms",
  "status": "simulated",
  "recipients": [{ "name": "Demo User", "masked_phone": "******3210", "is_self": true }],
  "recipient_count": 1,
  "preview_text": "[SIMULATED SMS — NOT SENT] JalSanket demo alert (high): Sample alert: Heavy rain … This is a prototype simulation, not an official warning. For a real emergency, call 112.",
  "created_at": "2026-12-27T09:00:00+00:00"
}
```

`severity` is `low` / `moderate` / `high`; `alert_type` is `flood` / `rainfall` / `waterlogging` / `road_blockage` / `advisory`; `source_label` is `sample_prototype` for the 5 seeded sample alerts (all that exist at baseline — there is no endpoint to create alerts). `channel` is `sms` or `voice_call`; `status` is always `simulated` and `preview_text` always begins with the bracketed simulated marker (voice calls use `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]`; Hindi text when the account language is `hi`). Recipients only ever contain the masked phone (`mask_phone`: all but the last four digits replaced with `*`). The check constraint on `alert_dispatches` only allows `status = 'simulated'`.

### Family Safety Circle (shape)

```json
{
  "self_status": { "status": "safe", "note": "At home with family", "updated_at": "2026-12-27T09:00:00+00:00" },
  "members": [
    {
      "id": 1,
      "name": "Meera Devi",
      "relation": "Mother",
      "phone": "9123456789",
      "phone_masked": "******6789",
      "email": "meera.relative@example.com",
      "email_masked": "m***@example.com",
      "email_verified": false,
      "email_verified_at": null,
      "email_verification_pending": true,
      "contact_note": "Lives on ground floor",
      "area_name": "Rajendra Nagar, Patna",
      "status": "need_help",
      "status_note": "On terrace, needs boat",
      "status_updated_at": "2026-12-27T09:10:00+00:00",
      "created_at": "2026-12-27T08:55:00+00:00"
    }
  ],
  "member_count": 1,
  "max_members": 30
}
```

Statuses are `safe`, `need_help`, `evacuating`, `unknown`. `self_status.status` is `unknown` with `updated_at: null` until you check in for the first time; a newly added member starts as `unknown` with `status_updated_at: null`. `phone` is the stored normalised number in the owner's own circle response, while `phone_masked` is what dispatch previews and the UI show. **Feature 2:** `email` is optional (null when not added) and is stored lowercase; `email_masked` (`m***@example.com`) is what the UI, emails and responses display; `email_verified` is true only after the contact opens the emailed link; `email_verification_pending` is true while an unexpired token is waiting (never more than the cooldown rules allow) and false once verified or when no link is pending. Token hash, expiry and send time are internal columns and are never returned. No status invite or notification is sent to members; only a member's **verified** email receives High/Critical rainfall alert emails (and Test Alerts).

### Alert engine (Feature 2 shapes)

`POST /api/alert-engine/evaluate` returns the classification plus what it changed for the signed-in user:

```json
{
  "evaluated_at": "2026-12-30T04:15:00+00:00",
  "area_name": "Patna, Bihar",
  "lat": 25.5941,
  "lng": 85.1376,
  "level": "high",
  "rainfall_mm": 42.0,
  "observed_24h_mm": 16.0,
  "forecast_24h_mm": 42.0,
  "rainfall_basis": "next_24h",
  "thresholds": { "moderate_min_mm": 15.0, "high_min_mm": 35.0, "critical_min_mm": 60.0 },
  "data_source": "live_open_meteo",
  "is_live": true,
  "fetched_at": "2026-12-30T04:15:00+00:00",
  "fallback_reason": null,
  "auto_alert_eligible": true,
  "alert_created": true,
  "alert_resolved": false,
  "alert": {
    "id": 1,
    "level": "high",
    "rainfall_mm": 42.0,
    "observed_24h_mm": 16.0,
    "forecast_24h_mm": 42.0,
    "rainfall_basis": "next_24h",
    "area_name": "Patna, Bihar",
    "lat": 25.5941,
    "lng": 85.1376,
    "data_source": "live_open_meteo",
    "is_live": true,
    "status": "active",
    "last_email_status": "sent",
    "last_notified_at": "2026-12-30T04:15:00+00:00",
    "triggered_at": "2026-12-30T04:15:00+00:00",
    "updated_at": "2026-12-30T04:15:00+00:00",
    "expires_at": "2026-12-30T10:15:00+00:00",
    "created_at": "2026-12-30T04:15:00+00:00"
  },
  "active_alerts": ["…same alert object(s)…"],
  "email": {
    "status": "sent",
    "provider": "Resend",
    "configured": true,
    "recipients_total": 2,
    "recipients_sent": 2,
    "recipients_failed": 0,
    "recipients": [
      { "role": "self", "name": "Demo User", "email_masked": "d***@jalsanket.example" },
      { "role": "circle", "name": "Meera Devi", "email_masked": "m***@example.com" }
    ],
    "error": null,
    "is_test": false
  },
  "email_skipped_reason": null,
  "cooldown_remaining_seconds": 0
}
```

Key meanings: `level` is derived from `rainfall_mm` using the thresholds above; `rainfall_basis` says whether the evaluated value came from observed last 24 h or forecast next 24 h. `data_source: "fallback_estimate"` always pairs with `auto_alert_eligible: false`, `alert_created: false`, `alert_resolved: false`, `email: null` and leaves stored alerts unchanged. `email_skipped_reason` is `"cooldown"` when an automatic email was due but the per-area cooldown was still active, and `"not_required"` when a same-level refresh does not need a new email. `email.status` is `sent` (all recipients accepted), `partial` (some failed), `failed` (none accepted) or `unconfigured` (no provider; nothing sent or faked), and `recipients[].email_masked` never exposes a full address.

`POST /api/alert-engine/test` returns `kind: "test"`, `is_test: true`, `is_real_alert: false`, `level: "high"`, `rainfall_mm: 42.0`, `rainfall_basis: "last_24h"`, `area_name`, `generated_at`, `thresholds`, `note` (a plain-language description of the simulation) and `test_cooldown_seconds` (the cooldown to apply on the client), alongside the same `email` delivery object with `is_test: true`. Inside the cooldown the endpoint answers `429 {"detail": {"code": "test_alert_cooldown", "message": "…", "retry_after_seconds": n}}` with a `Retry-After` header.

`POST /api/circle/verify-email` returns `{ "verified": true, "already_verified": false, "member_name": "Meera Devi" }`; errors use `detail.code` = `invalid_token` or `token_expired`.

### Help request (shape)

```json
{
  "id": 1,
  "need_type": "medical",
  "severity": "high",
  "people_count": 3,
  "area_name": "Rajendra Nagar, Patna",
  "location_note": "Near the temple, second lane, ground floor",
  "details": "Three people including an elderly person need insulin and clean drinking water.",
  "status": "open",
  "created_at": "2026-12-27T09:00:00+00:00",
  "updated_at": "2026-12-27T09:00:00+00:00"
}
```

`need_type` is `rescue` / `evacuation` / `medical` / `food` / `water` / `other`; `severity` is `low` / `moderate` / `high`; `status` is `open` (always the initial state), `resolved` or `cancelled` — each only set by the requester through `PATCH /api/help-requests/{id}`. The response intentionally has no `user_id` or responder fields: requests are private tracking records, never dispatched.

### Weather overview response (shape)

```json
{
  "location": { "area_name": "Patna", "lat": 25.5941, "lng": 85.1376, "timezone": "Asia/Kolkata", "timezone_abbreviation": "IST" },
  "weather": {
    "data_source": "live_open_meteo",
    "fallback_reason": null,
    "current": { "temperature_c": 21.4, "apparent_temperature_c": 20.8, "humidity_pct": 62, "wind_speed_kmh": 9.2, "precipitation_mm": 0.0, "cloud_cover_pct": 18, "is_day": true, "weather_code": 1, "condition_key": "mainly_clear" },
    "rainfall": { "last_24h_mm": 0.0, "next_24h_mm": 0.6, "max_hourly_next_24h_mm": 0.2, "max_precipitation_probability_pct": 12 },
    "hourly": [{ "time": "2026-12-26T12:00", "precipitation_mm": 0.0, "precipitation_probability_pct": 5, "temperature_c": 21.4 }]
  },
  "risk_indicator": {
    "level_key": "low",
    "score": 0,
    "max_score": 9,
    "factors": [{ "code": "rain_last_24h", "points": 0, "value": 0.0 }],
    "is_prototype": true
  },
  "ai_analysis": {
    "source_label": "rule_based_fallback",
    "language": "en",
    "simple_summary": "…",
    "risk_explanation": "…",
    "preparedness_tips": ["…", "…"]
  },
  "nearby_shelters": [{ "id": 1, "name": "…", "data_label": "sample_prototype", "distance_km": 1.2, "…": "…" }],
  "recent_reports": [{ "id": 1, "title": "…", "status": "verified", "data_label": "sample_prototype", "distance_km": 0.8, "…": "…" }],
  "reports_summary": { "total": 10, "active": 9, "verified": 4, "unverified": 5, "rejected": 1 },
  "generated_at": "2026-12-26T10:00:00Z"
}
```

(The numbers above illustrate the shape only — real values are whatever Open-Meteo returns, or the labelled fallback. `risk_indicator.level_key` is one of `low`, `moderate`, `elevated`; `weather.data_source` is `live_open_meteo` or `fallback_estimate`; `ai_analysis.source_label` is `ai_generated` or `rule_based_fallback`.)

### Live weather response (shape)

`GET /api/weather/live` (public; `lat`/`lng`/`area_name` optional — no coordinates means the default **Bhagalpur / Ganga riverside ward** zone):

```json
{
  "location": {
    "area_name": "Bhagalpur, Bihar (Ganga riverside ward)",
    "lat": 25.256,
    "lng": 87.012,
    "timezone": "Asia/Kolkata",
    "timezone_abbreviation": "GMT+5:30",
    "is_default": true
  },
  "data_source": "live_open_meteo",
  "is_live": true,
  "current": {
    "temperature_c": 19.4,
    "apparent_temperature_c": 19.1,
    "humidity_pct": 78,
    "precipitation_mm": 0.0,
    "rain_mm": 0.0,
    "wind_speed_kmh": 6.4,
    "cloud_cover_pct": 35,
    "weather_code": 2,
    "condition_key": "partly_cloudy",
    "condition_label": "Partly cloudy",
    "is_day": 1,
    "observed_at": "2026-12-28T17:15"
  },
  "rainfall": {
    "last_24h_mm": 0.2,
    "next_24h_mm": 0.0,
    "peak_hourly_next_24h_mm": 0.0,
    "max_probability_next_24h_pct": 6
  },
  "hourly": [
    {
      "time": "2026-12-28T18:00",
      "precipitation_mm": 0.0,
      "rain_mm": 0.0,
      "probability_pct": 4,
      "temperature_c": 18.6
    }
  ],
  "fetched_at": "2026-12-28T11:46:15+00:00",
  "fallback_reason": null,
  "cache": { "hit": false, "ttl_seconds": 600, "age_seconds": 0.0, "expires_in_seconds": 600.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

(The values above illustrate the shape only. `hourly` carries 24 upcoming points; `data_source` is `live_open_meteo` with `is_live: true` and `fallback_reason: null`, or `fallback_estimate` with `is_live: false`, a `fallback_reason` and `cache.ttl_seconds: 60`. Partial coordinates return `422 {"detail": {"code": "incomplete_coordinates", "message": "…"}}`.)

### Flood-risk response (shape)

`GET /api/flood-risk/districts` (public, Feature 1; no API key):

```json
{
  "generated_at": "2026-12-29T03:39:03+00:00",
  "data_source": "live_open_meteo",
  "live_count": 16,
  "total_count": 16,
  "cache_ttl_seconds": 600,
  "thresholds": {
    "moderate_24h_mm": 15.6,
    "heavy_24h_mm": 64.5,
    "very_heavy_24h_mm": 115.6,
    "heavy_hourly_mm": 7.5,
    "intense_hourly_mm": 20.0,
    "high_score": 3.0,
    "critical_score": 5.0,
    "max_score": 9.0
  },
  "districts": [
    {
      "id": "patna",
      "name": "Patna",
      "name_hi": "पटना",
      "lat": 25.5941,
      "lng": 85.1376,
      "risk": {
        "level": "Low",
        "level_key": "low",
        "score": 0,
        "max_score": 9,
        "factors": [
          { "code": "rain_last_24h", "value": "0.0 mm", "points": 0 },
          { "code": "rain_next_24h", "value": "0.0 mm", "points": 0 },
          { "code": "peak_hourly_rain", "value": "0.0 mm/h", "points": 0 }
        ]
      },
      "current": {
        "temperature_c": 16.8,
        "apparent_temperature_c": 18.1,
        "humidity_pct": 98.0,
        "precipitation_mm": 0.0,
        "rain_mm": 0.0,
        "wind_speed_kmh": 6.6,
        "cloud_cover_pct": 94.0,
        "weather_code": 45,
        "condition_key": "fog",
        "condition_label": "Fog",
        "is_day": true,
        "observed_at": "2026-12-29T08:45"
      },
      "rainfall": {
        "last_24h_mm": 0.0,
        "next_24h_mm": 0.0,
        "peak_hourly_next_24h_mm": 0.0,
        "max_probability_next_24h_pct": 14.0
      },
      "data_source": "live_open_meteo",
      "is_live": true,
      "fetched_at": "2026-12-29T03:29:47+00:00",
      "fallback_reason": null
    }
  ],
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

(The values illustrate the shape only — real values are whatever Open-Meteo returns, or the labelled fallback. `districts` always carries the 16 districts in catalogue order; the UI sorts its list by risk. When every district fell back, `data_source` is `fallback_estimate` and `live_count` is `0`; when only some failed, `data_source` is `mixed` and the failing districts have `is_live: false`, a `fallback_reason` and `data_source: "fallback_estimate"`. There are no query parameters and no `force_refresh` parameter on the endpoint — fresh data arrives when the 10-minute cache expires, or via the page's **Reload** button once the TTL has passed.)

**Four-level rules** (`compute_district_flood_risk`, checked from the top down; the additive score and factors are the same transparent prototype rules as `compute_risk_indicator` — 24 h rain bands, peak hourly rain and an active thunderstorm):

| Level | Colour | Triggered when |
| --- | --- | --- |
| **Critical** (`critical`, red `#C81E3A`) | red | Either 24 h total ≥ **115.6 mm**, or both 24 h totals ≥ **64.5 mm**, or the additive score ≥ **5** |
| **High** (`high`, orange `#E07A3F`) | orange | Either 24 h total ≥ **64.5 mm**, or peak next-hour rain ≥ **20.0 mm**, or the score ≥ **3** |
| **Moderate** (`moderate`, yellow `#D9A21B`) | yellow | Either 24 h total ≥ **15.6 mm**, or peak next-hour rain ≥ **7.5 mm**, or a thunderstorm (WMO codes 95/96/99) now, or the score ≥ **1** |
| **Low** (`low`, green `#1F8A63`) | green | Otherwise |

This is a **rainfall/weather-only prototype**, not an official flood warning and not river-gauge based: river levels, embankments, drainage and official alerts are not modelled, and the page says so.

### Live-data audit (Step 2 + Feature 1)

| Data | Status | Where it is shown |
| --- | --- | --- |
| Weather (temperature, feels-like, humidity, wind, condition) | **Live** — Open-Meteo via `/api/weather/live` and `/api/weather/overview` | Landing live strip, dashboard live card, temperature metric, overview card, map sidebar |
| Rainfall last 24 h / next 24 h, hourly rainfall + chance | **Live** — Open-Meteo | Landing live strip, dashboard live card, rain metric, rainfall chart, overview |
| District flood-risk map (16 Bihar districts) | **Live weather → prototype risk** — Open-Meteo via public `/api/flood-risk/districts` (shared 10-minute cache; each district labelled live/fallback) | `/flood-risk` risk zones, legend, district list and popups (Prototype badge + rainfall-only disclaimer; **Partly live** / **Fallback estimate** when Open-Meteo is unreachable for any district) |
| Real-time rainfall alerts (Feature 2) | **Live Open-Meteo → active alert** only at High (35–60 mm) / Critical (> 60 mm); fallback estimates never create or resolve alerts | Dashboard **Active rainfall alerts** panel; email to account + verified Family Circle contacts (sent / partial / failed / unconfigured reported honestly). Test Alert is **simulated** (High, 42 mm) |
| River water level / gauge | **Not connected** — no public gauge API wired | Dashboard live card says **Not connected** in an amber row; no water level is invented |
| Flood-risk score | **Prototype** — rainfall-point heuristic, not a gauge or official warning | Dashboard risk card, map |
| Alerts, timelines, seeded reports, shelters | **Sample / simulated** (`sample_prototype`) | Labelled **Sample data** / **Simulated** / **Not an official broadcast** |
| Landing zone preview (rainfall / alert / shelter / activity tiles) | **Illustrative Preview** — 4 `(sample)` tiles | Permanently tagged; the live strip beside it shows real weather |
| AI analysis | **Rule-based** unless `AI_API_KEY` is configured (then **AI generated**) | AI card badge |

### Auth response

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "name": "Ananya Sharma",
    "email": "ananya@example.com",
    "phone": "9876543210",
    "role": "user",
    "preferred_language": "en",
    "email_verified": false,
    "email_verified_at": null,
    "created_at": "2026-12-26T10:00:00Z"
  },
  "verification_required": true,
  "email_delivery_configured": false,
  "verification_email_sent": false,
  "resend_after_seconds": 60
}
```

`register`, `login` and `verify-email` return this shape. `verification_required` is `user.email_verified === false`; `verification_email_sent` says whether the provider actually accepted the signup email (always `false` when no provider is configured); `resend_after_seconds` is the remaining resend cooldown (`0` once verified or after the cooldown elapsed).

Register rules: name 2–120 characters; valid email (normalised to lowercase); phone optional (10–15 digits, optional leading `+`, spaces/dashes/brackets stripped); password 8–72 bytes with at least one letter and one number. `role` is ignored if sent — the server always creates a standard `user`. The password hash is never returned.

### Sample data reference

- **18 sample shelters** across four cities — 9 in Patna and 3 each in Bhagalpur, New Delhi and Mumbai — all `data_label: "sample_prototype"`, all with `contact_phone: null` and addresses ending "(sample location)". Every city has at least 3 entries so the location-aware Shelter Locator can be tried from any of them. Kumhrar (Patna) has no capacity/availability listed, Gandhi Maidan (Patna) is marked full (`available_spots: 0`), and two entries are closed (`is_operational: false`): Digha (Patna) and Barari (Bhagalpur).

  | # | Name | Address | Lat, Lng | Open | Capacity | Available |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | Kankarbagh Community Relief Centre | Community Hall, Kankarbagh Main Road, Patna (sample location) | 25.5925, 85.1600 | Yes | 150 | 92 |
  | 2 | Patliputra Sports Complex Relief Camp | Sports Complex, Patliputra Colony, Patna (sample location) | 25.6250, 85.1100 | Yes | 220 | 140 |
  | 3 | Danapur Town Hall Shelter | Near Danapur Station Road, Danapur, Patna (sample location) | 25.6300, 85.0450 | Yes | 100 | 38 |
  | 4 | Rajendra Nagar High School Shelter | Road No. 4, Rajendra Nagar, Patna (sample location) | 25.6135, 85.1350 | Yes | 120 | 120 |
  | 5 | Gandhi Maidan Emergency Camp | Gandhi Maidan Grounds, Ashok Rajpath, Patna (sample location) | 25.6100, 85.1400 | Yes | 300 | 0 (full) |
  | 6 | Kurji Multi-Purpose Hall | Kurji, Bailey Road, Patna (sample location) | 25.6200, 85.1080 | Yes | 80 | 55 |
  | 7 | Kumhrar Community Centre | Kumhrar, Nala Road, Patna (sample location) | 25.5900, 85.1700 | Yes | — | — |
  | 8 | Digha Riverside School Shelter | Digha Ghat Road, Patna (sample location) | 25.6350, 85.0850 | No | 110 | 30 |
  | 9 | Gulzarbagh Flood Shelter | Gulzarbagh Main Road, Patna (sample location) | 25.6050, 85.1900 | Yes | 140 | 76 |
  | 10 | Bhagalpur Town Hall Relief Centre | Town Hall, Near Ghantaghar, Bhagalpur (sample location) | 25.2450, 86.9900 | Yes | 160 | 95 |
  | 11 | T.N.B. College Indoor Shelter | Tilka Manjhi Bhagalpur University Campus, Bhagalpur (sample location) | 25.2365, 86.9780 | Yes | 200 | 130 |
  | 12 | Barari Riverside Community Hall | Barari Ghat Road, Bhagalpur (sample location) | 25.2560, 87.0120 | No | 90 | 0 |
  | 13 | Connaught Place Community Hall | Block A, Connaught Place, New Delhi (sample location) | 28.6315, 77.2167 | Yes | 180 | 110 |
  | 14 | Kasturba Gandhi Marg School Shelter | Kasturba Gandhi Marg, New Delhi (sample location) | 28.6185, 77.2320 | Yes | 140 | 84 |
  | 15 | Lajpat Nagar Relief Camp | Lajpat Nagar II, New Delhi (sample location) | 28.5670, 77.2430 | Yes | 220 | 150 |
  | 16 | Andheri Sports Complex Shelter | Veera Desai Road, Andheri West, Mumbai (sample location) | 19.1180, 72.8380 | Yes | 260 | 140 |
  | 17 | Bandra Municipal School Shelter | Bandra West, Mumbai (sample location) | 19.0607, 72.8362 | Yes | 150 | 42 |
  | 18 | Powai Community Hall | Hiranandani Gardens, Powai, Mumbai (sample location) | 19.1176, 72.9060 | Yes | 120 | 70 |

- **10 sample flood reports** (4 verified, 5 unverified, 1 rejected), all `data_label: "sample_prototype"`, `user_id: null`, with descriptions ending "(… Sample report for prototype display.)".
- **18 sample timeline events** covering all five event types (alerts, rainfall updates, community reports, risk changes, admin updates) around Patna and its localities, all `source_label: "sample_prototype"`, and every seeded title starts with "Sample" so sample data is always recognisable.
- **5 simulated sample alerts** around Patna, all `source_label: "sample_prototype"`, `is_simulated: true`, titles starting "Sample alert:", and message bodies saying "Sample demo alert — not a real weather/flood warning":

  | # | Severity | Type | Area | Title |
  | --- | --- | --- | --- | --- |
  | 1 | high | rainfall | Kankarbagh, Patna | Sample alert: Heavy rain and localised waterlogging likely |
  | 2 | high | flood | Gandhi Ghat, Patna | Sample alert: Rising water near the riverfront |
  | 3 | moderate | waterlogging | Mithapur, Patna | Sample alert: Waterlogged road reported near bus stand |
  | 4 | moderate | road_blockage | Rajendra Nagar, Patna | Sample alert: Blocked route near the underpass |
  | 5 | low | advisory | Patna | Sample alert: Keep your emergency kit ready |

- **Phase 4 user tables start empty:** `alert_dispatches`, `circle_members`, `user_safety_status`, `help_requests` and `email_verification_tokens` have no seeded rows — they only hold what each signed-in account saves for itself (verification tokens are created on sign-up and consumed or replaced by resends).
- **Feature 2 tables also start empty:** `rainfall_alerts` and `alert_notifications` have no seeded rows — they only hold live-evaluated alerts, Test Alert delivery logs and cooldown bookkeeping for the account that triggered them. The 5 seeded sample alerts remain untouched in the separate Phase 4 `alerts` table.
- **Seeded accounts are verified:** the admin and demo accounts are created with `email_verified: true`; accounts that already existed before email verification was added are grandfathered as verified by the startup migration, so nothing changes for existing demo flows.
- Re-running `python -m app.utils.seed` never duplicates or overwrites these rows. Community reports you submit are stored separately with `data_label: "user_submitted"`; saved dispatches, circle members/statuses and help requests belong to the account that created them and are never shared with other users.

---

## Frontend notes

- **Theme (light editorial):** warm paper and cream surfaces (`paper` `#f6f4ef`, `paper-light` `#fbfaf7`, `paper-dark` `#ece8df`) with crisp ink typography (`ink-950` `#141816`, `ink-600` `#3f4a44`), hairline ink borders and deep emerald/forest-teal accents (`brand-700` `#0f4c3a`, `brand-600` `#135d47`). Hues stay semantic but toned for daylight: green/emerald for open and verified, amber `#c9852b` for watch/low, coral `#c25b48`/rose for high severity, blue `#3b6f95`/indigo `#2f6f6a` for destination and info. Body text uses **Plus Jakarta Sans** (with Noto Sans Devanagari for हिंदी) and display headings use **Newsreader** (with Noto Serif Devanagari). `tailwind.config.js` exposes the tokens (`paper`, `ink` 50–950, `brand` 50–950); legacy `navy`/`surface`/`cyan`/`electric-*` names are aliased or remapped to the same editorial palette so existing utilities stay on-theme. **Component tokens** in `index.css`: `.glass-card` / `.glass-panel` are frosted light sheets (`bg-white/80` for `.glass-card`, `bg-white/85` for `.glass-panel`, `backdrop-blur-xl`, top inset highlight, soft diffused shadow); `.glass-dark` is a deep emerald surface; `.btn-primary` is a deep emerald pill with cream text, inset highlight, hover sheen and pressed inset shadow; `.btn-secondary` / `.btn-ghost` / `.btn-danger-soft` / `.btn-on-dark` / `.btn-light` cover light and dark contexts; `.chip-toggle` renders `aria-pressed` pills with an emerald tint; `.input-field` has a white fill, hover border and emerald focus ring; `.eyebrow` / `.badge-pill` (semi-solid cream `rgba(251,250,247,0.92)` pill with hairline border and dark ink text), `.text-gradient` (emerald → sea-teal, deepened for contrast on cream) and `.section-title` (Newsreader) set the editorial hierarchy; `focus-visible` rings cover buttons, links, inputs, selects, summaries and tab controls, with `ring-offset-paper`. `ShelterCard` uses `card-interactive` for hover lift. `color-scheme: light` is set so native controls and scrollbars follow the paper theme.
- **Location state:** `LocationContext` holds the active location `{kind: 'preset'|'saved'|'gps'|'search', areaName, label?, lat, lng}`, persisted in `localStorage` under `jalsanket_location_v1`. On first login the user's primary saved location is picked automatically; on logout saved locations are cleared and a saved active selection reverts to the Patna preset. GPS is requested only when the user taps a location button (the report and route pages call `navigator.geolocation` directly and do not overwrite your active location).
- **Data fetching:** `useWeatherOverview` fetches `/api/weather/overview` whenever the active location or language changes (and on manual refresh), keeping the previous payload visible while refreshing. **Feature 2:** `useAlerts` (Dashboard) loads `/api/alert-engine/active` and evaluates `/api/alert-engine/evaluate` for the active location, deduplicating in-flight requests and keeping state for the panel; the Dashboard `Refresh` button refreshes it alongside the weather data. **Step 2:** `useLiveWeather` calls the public `/api/weather/live` endpoint — with the active location's `lat`/`lng`/`area_name` on the dashboard, or with no coordinates (default Bhagalpur / Ganga riverside ward) on the landing strip — and exposes `{ live, loading, refreshing, error, refresh, usingDefaultZone, hasLive }`. The dashboard `Refresh` button refreshes both the overview and live weather.
- **Live weather UI (Step 2):** `LiveDataBadge` renders a green **Live Data** pill (`data-live-state="live"`) only when `is_live` is true, an amber **Fallback estimate** pill (`data-live-state="fallback"`) otherwise, and a muted loading pill while the first request is in flight. `LiveWeatherStrip` (landing, `#live-weather-strip`) and the dashboard's **Live weather & rainfall** card (`#live-weather`) show the area (localised default-zone name when no location is selected), temperature, rain last/next 24 h, humidity, wind, updated time, cache-vs-fresh note, condition/timezone, the fallback reason when applicable, Open-Meteo CC BY 4.0 attribution and the river-gauge **Not connected** row. The Temperature and Rain metric cards also carry a `LiveDataBadge` and prefer the live payload, falling back to the overview weather. The reload button uses the label **Reload live data** (not "Refresh") to keep the existing Refresh control unique for automated tests. `LiveDataBadge` also accepts `partial` → an amber **Partly live** pill (`data-live-state="partial"`), used by the flood-risk source card.
- **Flood-risk map (Feature 1, `/flood-risk`):** `FloodRiskMapPage` is a protected route rendered inside `AppLayout` with breadcrumbs, an eyebrow/title, a **Reload risk data** button (disabled while loading; label **Reloading…** while busy), and `FloodMapTabs` (**Local map** `/map` ↔ **Bihar risk map** `/flood-risk`, `role="group"` links with `aria-current="page"` on the active view). `useFloodRisk` calls the public `GET /api/flood-risk/districts` once, keeps previous data while reloading and exposes `{ data, loading, refreshing, error, refresh }`; a first-load failure shows an honest error panel with **Try again**, while a later refresh failure keeps the last good map/list and shows a stale-data banner with retry.
  - `MapView` gained a `zones` prop (Leaflet `L.circle` layer rendered under polylines/markers with `className="js-risk-zone js-risk-zone--<level>"`, fill colours from `DISTRICT_RISK_TONES` at 0.18–0.30 opacity, 30 km radius, weight 1.6 / 2.2 critical, clickable only when it has a popup) and a `district` marker kind (30 px pin with the district glyph, `zIndexOffset` 400, `title` = district name, `.js-pin--district`); the existing `/map` marker, polyline and popup behaviour is unchanged, so the default local map still shows exactly 28 `.js-pin` markers.
  - The initial map view is centred on Bihar (`{25.7, 85.75}`, zoom 7) and fits the district pins; a **Locate me** button sits over the map next to the source pill (`Live Data` / `Partly live` / `Fallback estimate` + loading pill). A GPS pin is `.js-pin--user.js-pin--pulse` with key `gps-me` and a popup showing formatted coordinates (`25.610° N, 85.140° E`), accuracy (`≈ 25 m`) and a privacy note; permission denial, unavailable position, timeout (10 s) and missing `navigator.geolocation` each show a plain-language alert and leave the risk map intact.
  - The sidebar has four cards: **Risk data source** (badge, `{live} of {total} districts use live Open-Meteo weather` summary, fallback-district sentence when any failed — `1 district(s) could not be refreshed…` — timestamp, cache note explaining the 10-minute cache), **Risk levels** legend (Low · green, Moderate · yellow, High · orange, Critical · red, with live counts), **Districts ({count})** sorted Critical → Low then score, then name (each row is a full-width ≥ 56 px button showing the risk badge, localised district name, last/next 24 h rain and a **Fallback** chip when the district is not live; `aria-label` = `Focus {name} on the map — risk level {level}`; selecting a row flies to the district and opens its popup), and the **Prototype, not an official warning** disclaimer with Open-Meteo attribution plus links to `/map` and `/dashboard`.
  - District popups (`buildDistrictPopupHtml`, `data-district-popup="<id>"`) show the eyebrow, localised district name, coloured risk badge, **Prototype** badge and a **Fallback estimate** chip when the district is not live, a two-column grid (rain last 24 h, rain next 24 h, peak hourly next 24 h, conditions now, temperature, last updated), a live or fallback note, and the rainfall-threshold disclaimer. GPS popups use `data-gps-popup="true"`. `index.css` adds `.js-risk-zone` hover/focus fill/stroke emphasis and scales district pins to 0.76 on phones (0.88 on hover/focus).
- **Map:** plain Leaflet wrapper (`MapView.jsx`, no react-leaflet) with custom `L.divIcon` pins (`user`, `shelter`, `report`, `start`, `end`, `hazard`, `pin`), SVG polylines for route alternatives, daylight OpenStreetMap tiles lightly desaturated (`saturate(0.82) contrast(1.02) brightness(1.02)`) to sit calmly on the paper canvas, paper-glass zoom/attribution controls and light popups (`.js-popup*`) with ink text, escaped popup HTML and `data-nav` links routed through React Router. Map containers use `isolate`/`overflow-hidden` so Leaflet panes never break page layout. Zoom buttons are 44 px touch targets.
- **Shelter locator (`/shelters`):** the page sends the active location's `lat`/`lng` to `GET /api/shelters` and uses the backend's `distance_km` (haversine); a client-side haversine is only a fallback. It keeps shelters with `distance_km <= 100` (`NEARBY_RADIUS_KM`) and, when none qualify, shows the nearest 6 (`FALLBACK_NEAREST_COUNT`) with the amber notice "No shelters are listed within {radius} km of {location}. Showing the nearest {shown} instead — they may be far away." A radius chip shows "Within 100 km of {location}", the count line reads "Showing X of Y shelters", and the sort note reads "Operational shelters first, then nearest to {location}." A shelter opened with `?focus=<id>` is always kept. Changing the active location (preset, saved, GPS or search), the status filter or the text search re-filters immediately and sends the same coordinates with the request, so displayed distances always match the location shown. The sample banner names all four cities.
- **Report page (`/report`):** client-side validation mirrors the API limits; the map pin defaults to your active location and moving it by click auto-fills the area name with coordinates until you edit the area field. Photos are read with `FileReader` as a data URL, previewed, uploaded to `/api/reports/photo` first, then attached to the report via `photo_url`; thumbnails in **My submitted reports** are resolved against the API origin with `resolveMediaUrl()`.
- **Safe routes page (`/routes`):** start and destination endpoint cards (`EndpointCard`) use a free-text **combobox** (`#route-start-search` / `#route-destination-search`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, and `aria-controls` pointing at `route-start-search-listbox` / `route-destination-search-listbox` while the list is open) that queries `GET /api/routes/geocode` after a 450 ms debounce (`SEARCH_DEBOUNCE_MS`; 2 characters minimum, `MIN_SEARCH_LENGTH`) and lists up to 6 suggestions as `…-listbox-option-N`. ArrowUp/ArrowDown move the active option (tracked with `aria-activedescendant`), Enter selects it, Escape closes the list and restores the previous text; there are loading, "No matching places found in India…" and "Place search is unavailable right now…" states, and stale responses are ignored. Choosing a suggestion sets that place's label and coordinates (`data-preset="custom"` on the `[data-endpoint]` wrapper). Below each field, **Quick locations** chip rows (`data-preset-id`, `.chip-toggle` with `aria-pressed`) keep the 13 presets one tap away, alongside **Pick on map** (crosshair cursor, one click sets a "Map pin · lat, lng" endpoint) and **Use current location as start**; a swap button exchanges the endpoints and the 44 px clear button inside the field (`aria-label` "Clear text and keep the current location", showing a spinner while searching) empties the text without changing the chosen point. An attribution line links to OpenStreetMap copyright. Any endpoint change clears stale results. Results list alternatives as selectable cards (`aria-pressed`) with a Recommended badge, distance, duration and hazard chip; the selected route is drawn thicker (emerald/teal, or orange/coral when it passes near a reported hazard), other alternatives are dashed, and flagged hazard pins use amber (low/moderate) or coral (high). Start and destination pins are teal and blue. The disclaimer banner is always visible above the planner.
- **Timeline page (`/timeline`):** vertical spine with colour-coded type nodes (alert amber, rainfall sky, report rose, risk change indigo, admin update emerald); filter pills and a 350 ms-debounced area search call `GET /api/timeline`; stale responses are ignored; sample events carry a **Sample data** badge and an italic prototype note; community reports carry a **Community report** badge and an Unverified note.
- **Alerts page (`/alerts`):** loads `GET /api/alerts` and `GET /api/alerts/dispatches`; severity pills (All / Low / Moderate / High, `aria-pressed`) set the API filter and the count line follows it; each alert card carries **Sample data**, **Simulated** and **Not an official broadcast** labels. The per-alert **Simulated dispatch preview** panel has SMS / Voice call choices, recipient checkboxes (you — pre-ticked when your account has a phone; circle members with phones, with a hint and link to `/family` when none), a save button, and a saved confirmation showing masked recipients + preview text. The **Saved dispatch previews** history lists newest first with channel, alert title, `Simulated · not sent` status, masked recipients, preview text and saved time; reopening a panel shows that alert's saved status. Load failures show an error card with **Try again**; history errors are reported separately without hiding the alerts.
- **Family Safety Circle (`/family`):** your own check-in card (four `aria-pressed` status buttons Safe / Need help / Evacuating / Unknown, optional note, **Save check-in**, last-updated line or "never checked in") and the member list (`N of 30`). **Add member** form validates name, relation, optional phone (7–15 digits, optional `+`), optional **email** (validated only when filled; inbox hint explains verified contacts receive High/Critical alert emails), area and contact note; member cards show a status badge, masked phone (`******3210`), area, contact note, last-updated time, an inline status + note update form, inline edit form, and a two-step **Remove → Confirm remove** action. An empty state explains what the circle is for. Status saves show a **Status saved** confirmation that clears on manual refresh. **Feature 2 email opt-in:** when a member has an unverified email the card shows the masked address (`m***@example.com`), a badge (**Email not verified** / **Verification sent** / **Email verified**, `data-role="member-email-badge"` with `data-email-status`), and a `type="button"` **Send verification email** / **Resend verification email** button (`data-action="send-member-email"`, ≥ 44 px, disabled with a countdown after a send or `429 resend_cooldown`). Feedback is honest for success (`Verification email sent to m***@example.com…`), not configured (`503`), failed (`502`), cooldown (`429`), network and generic errors; the raw backend message is never shown. After a `400 already_verified` the badge flips to verified and the action block hides. Verified members show only the **Email verified** badge (no send button). Changing the email via inline edit resets the badge to unverified and brings the send button back.
- **Alert engine panel (`#active-alerts` on `/dashboard`, Feature 2):** `useAlerts` loads `GET /api/alert-engine/active` for the active location, then calls `POST /api/alert-engine/evaluate` unless a fresh stored alert already covers the area; `Refresh` / **Re-check now** force a fresh evaluation. `ActiveAlertsPanel` exposes `data-alert-state` = `loading | unavailable | error | active | clear | fallback`, `data-alert-level` = the top active level (or the evaluated live level when clear; blank for fallback) and `data-alert-live`. It shows the checked area, live level badge, evaluated rainfall, observed vs forecast 24 h values and the basis sentence, source badge (`LIVE OPEN-METEO` / `FALLBACK ESTIMATE`), checked time, active alert cards with level/rainfall/basis/triggered/updated/expires/last email status, level-specific safety tips (4 each for High and Critical), a fallback note when Open-Meteo is unreachable (never an alert level, no alert email), an honest error card with **Try again** (stale stored alerts stay visible with a warning), and the prototype disclaimer. The **Test Alert** box posts to `/api/alert-engine/test`, shows a sending state (button disabled), renders the simulated High 42 mm result with honest status (`sent` / `partial` / `failed` / `unconfigured`), provider, masked recipients, the "not a real alert" notice and any cooldown countdown from `test_cooldown_seconds`; `429 test_alert_cooldown` shows a localized wait message and restarts the countdown from `retry_after_seconds`. Neither the raw backend `note` nor raw provider errors are displayed.
- **Help Requests (`/assistance`):** the top note has the `tel:112` and `tel:108` buttons and a link to `/guide`. The form uses `aria-pressed` buttons for need type and severity, a number input for people (1–500, whole numbers), area, optional location details and details textarea; validation mirrors the API. **Your requests** has status filter pills (All / Open / Resolved / Cancelled) with counts, per-card status badge + meaning line, timestamps, and **Mark resolved** / **Cancel request** / **Reopen** actions (no confirm dialog; the action saves immediately and updates the card with an inline confirmation). Reload keeps the list; when a write fails an inline alert is shown without losing the loaded list.
- **Emergency Guide (`/guide`):** five-section layout with jump chips (`#helplines`, `#before`, `#during`, `#after`, `#checklists`) and `scroll-mt-24` / `scroll-padding-top` so anchored headings are not hidden under the fixed header. Helpline cards expose `data-helpline` and `a[data-call][href="tel:<number>"]` buttons (44 px tall, `aria-label` "Call <name> at <number>"). Checklists are plain controlled checkboxes: ticks are written to `localStorage` under `jalsanket_guide_checklists` as `{ kit: { <id>: true }, evacuation: { <id>: true } }`, sanitised on load against the known item ids; progress bars are `role="progressbar"` with `aria-valuenow`/`aria-valuemax`, and **Reset** disables itself when nothing is ticked. Nothing is sent to the server.
- **Charts:** Recharts `ComposedChart` with rainfall bars and a chance-of-rain line inside a fixed-height responsive container; the chart note states whether the data is live Open-Meteo or a fallback estimate.
- **Responsive:** mobile-first single column with a hamburger drawer, 2-column grids on tablet, multi-column grids up to `max-w-7xl` on desktop; interactive controls are at least 44 px tall; animations respect `prefers-reduced-motion`. Tested at 320, 375, 768, 1024 and 1440 px in both languages.
- **Email verification:** new sign-ups start unverified. After sign-up the page shows *"Check your email to verify your account"* with a **Resend verification email** button and a 60-second cooldown (disabled while the timer counts down, m:ss); the server's `429 resend_cooldown` restarts it and is the source of truth across refreshes. Signing in while unverified is allowed but lands on the verification prompt (`EmailVerificationGate`) in place of the protected module, with the intended URL kept in the address bar; the prompt re-checks on window focus, so verifying in another tab unlocks it. The emailed link opens `/verify-email?token=…` (`VerifyEmailPage`: verifying → success → **Go to dashboard**, or a clear error for invalid/expired/already-used/missing tokens). With no provider configured, the panel says so plainly (no fake "email sent" message) and, in development only, the backend log contains the link. Verified users visiting `/login`, `/signup` or `/verify-email` are redirected/offered a shortcut to their home. UI strings live under `auth.verify.*` in both locales (EN + हिंदी).
- **i18n:** every visible string lives in `src/locales/en.json` and `src/locales/hi.json` with identical keys, `{placeholder}` names and LF line endings (**1,479 keys per locale**). **Feature 2** strings live in `alertsEngine.*` (Dashboard panel, thresholds, levels, safety tips, fallback/error/clear states, Test Alert results and cooldown) and `verifyCircleEmail.*` (public verification landing page), plus new `circlePage.form.email*` / `circlePage.member.email*` keys and the extended `circlePage.note` sentence about optional emails and alert notifications. `useLanguage()` exposes `t(key, vars)`, `language`, `setLanguage` and `toggleLanguage`. The language choice is stored in `localStorage` under `jalsanket_language`; when signed in it is also saved to the account and restored at login. Phase 4 strings live in the `alertsPage`, `circlePage`, `helpPage` and `guidePage` namespaces; `common.phase4` marks the phase everywhere. Final-polish strings live in `shelters.*` (`radiusChip`, `fallbackNotice`, `sortNote`) and `routesPage.search.*` (`suggestions`, `searching`, `empty`, `error`, `attribution`, `attributionLink`) plus `routesPage.quickLabel`, `startSearchLabel`, `startSearchPlaceholder`, `destinationSearchLabel`, `destinationSearchPlaceholder` and `searchClear`; the obsolete `routesPage.startSelectLabel`, `destinationSelectLabel` and `customPoint` keys were removed. Email-verification strings live in `auth.verify.*` (31 keys). Feature 1 strings live in `floodRisk.*` (70 keys: page chrome, source card, legend and level names, district rows, popups, Locate-me button and GPS fallbacks, tabs, errors) plus `weather.liveData.partialBadge` (**Partly live** / **आंशिक लाइव**, used by the shared `LiveDataBadge`). Both locales carry the same key count (1,479 each after Feature 2). The editorial landing refresh added `landing.quickRail.*`, `landing.metrics.*`, `landing.advisory.*`, `landing.quickCard.*` and `landing.disclaimer`. The Step 2 live-data pass added `weather.liveData.*` (29 keys including `partialBadge`) and `landing.liveWeather.*` (12 keys). UI chrome on the Phase 4 pages is fully translated, while stored user/seed content (alert titles and messages, timeline events, areas, names and notes you type) is displayed as stored. The backend composes simulated dispatch preview text in the account's `preferred_language`, so a saved preview after switching to हिंदी uses the Hindi simulated marker.
- **Sessions:** the JWT is stored in `localStorage` under `jalsanket_token`. A `401` from any endpoint other than login/register clears it and returns the user to the guest state. The session payload's `user.email_verified` drives the verification gate; the backend remains the authority and rejects every module endpoint with `403 email_not_verified` until the email is verified. `AuthContext` exposes `isVerified`, `verificationRequired`, `resendVerification()`, `fetchVerificationStatus()` and `verifyEmail(token)` (which applies the fresh session returned by the backend).

### Frontend scripts

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the Vite dev server on <http://localhost:5173> |
| `npm.cmd run build` | Production build into `frontend\dist` |
| `npm.cmd run preview` | Preview the production build |
| `npm.cmd run lint` | Run Oxlint |

### Troubleshooting

- **"Resend verification email" says email delivery isn't configured** — expected until a provider is configured. Add either `RESEND_API_KEY` (plus `EMAIL_FROM_EMAIL` and optionally `EMAIL_PROVIDER=resend`) or the `SMTP_HOST` / `SMTP_PORT` / `SMTP_USERNAME` / `SMTP_PASSWORD` group (plus `EMAIL_PROVIDER=smtp`) to `backend\.env` and restart the backend; see [Email verification delivery](#email-verification-delivery). In development you can instead open the verification link printed in the backend log.
- **Signed up but no verification email arrived** — check the backend startup log to see whether email delivery is configured (`Email delivery is configured via …` vs `Email delivery is not configured`). With a provider configured, check spam, confirm `EMAIL_FROM_EMAIL` is a verified sender (Resend requires a verified domain or `onboarding@resend.dev`) and that `FRONTEND_URL` points at the frontend you are using. You can request a fresh link after the 60-second cooldown; each new link invalidates the previous one.
- **A verification link says it is invalid or expired** — links last 10 minutes (`EMAIL_VERIFICATION_EXPIRE_MINUTES`) and only the newest link for an account works. Sign in as that account and use **Resend verification email** to get a fresh one. Links are single-use for practical purposes but re-opening an already-verified link is harmless and shows the success state.
- **Existing account suddenly asked to verify** — shouldn't happen: the startup migration marks every pre-existing account (and the seeded admin/demo accounts) as verified. Only accounts created after the migration start unverified.
- **Test Alert says "not configured" or is disabled in the panel** — expected when no email provider is configured on the backend (`EMAIL_PROVIDER=auto` with no `RESEND_API_KEY` / `SMTP_HOST`). The panel reports `unconfigured` honestly instead of pretending an email was sent; configure a provider (see [Email verification delivery](#email-verification-delivery)) and restart the backend. The same provider is used for live alert emails and Family Circle verification links.
- **Test Alert button says "available in 30s" / API answers `429 test_alert_cooldown`** — expected rate limit (`ALERT_TEST_COOLDOWN_SECONDS`, default 30 s). The button re-enables when the countdown reaches zero; the server cooldown is the source of truth.
- **Live alert email was not sent even though the Dashboard shows High/Critical** — automatic emails are sent only on a new High/Critical alert or an escalation, and only once per user + area per `ALERT_EMAIL_COOLDOWN_MINUTES` (default 60). A same-level refresh (for example clicking **Re-check now** again) does not re-send (`email_skipped_reason: "not_required"`); a cooldown block is reported as `"cooldown"`. The panel's alert card shows the last email status (`sent` / `partial` / `failed` / `unconfigured`). If no provider is configured, nothing is sent and the status is `unconfigured`.
- **Dashboard alert panel shows "Fallback estimate" with no alert level** — Open-Meteo could not be reached for the active location. Fallback estimates never create, update or resolve alerts and never send alert email. The panel shows the technical `fallback_reason`; try **Re-check now** later. Stored active alerts (if any) remain visible only when the panel can show them with an honest stale note.
- **"Send verification email" for a Family Circle member says email isn't configured / fails** — the backend has no email provider configured (`503 email_delivery_not_configured`, nothing stored or faked) or the provider rejected the send (`502 email_delivery_failed`; the pending token and cooldown are cleared so you can retry immediately). Configure `RESEND_API_KEY` or SMTP and restart the backend. A `429` means the 60-second per-member resend cooldown is active; the button shows a countdown.
- **Family Circle verification link says invalid or expired** — links are single-use per token, last `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES` (default 1,440 = 24 h), and only the newest link for that member works (sending a new one replaces the old token). Ask the circle owner to tap **Resend verification email** (after the 60-second cooldown). Changing the member's email resets verification and requires a fresh link; a re-opened link that already verified the address still shows the success state ("already verified").
- **A Family Circle member is not receiving alert emails** — only addresses shown with the **Email verified** badge receive alert emails. An **Email not verified** or **Verification sent** badge means the contact has not opened the verification link yet. Also remember automatic alert emails follow the per-user + area cooldown and are sent only at High/Critical from live data (Test Alert emails are always available, subject to the Test Alert cooldown).
- **Login says the server cannot be reached** — make sure the backend terminal is still running on port 8000.
- **Weather card shows "Fallback estimate"** — the backend could not reach Open-Meteo (offline, firewall or upstream outage). The numbers are labelled fallback estimates, not live data; check connectivity and press Refresh or **Reload live data**. The dedicated live-weather card on `/dashboard` and the landing live strip show the same amber **Fallback estimate** badge with the technical reason; a fallback snapshot is cached for up to 60 seconds so the next reload can recover quickly.
- **Live weather shows the same timestamp / "From the 10-minute cache"** — expected: `/api/weather/live` caches each location's snapshot for 10 minutes (`WEATHER_CACHE_TTL_SECONDS`). Reload inside that window returns the cached snapshot (`cache.hit: true`); after it expires a fresh Open-Meteo request is made.
- **Live weather card says river level "Not connected"** — expected: no public river-gauge API is wired yet. The card shows no invented water level; follow official district / irrigation-department warnings.
- **Safe routes shows "Fallback estimate · straight-line"** — the OSRM demo server could not be reached or returned no route (offline, firewall, rate limit or upstream outage). Distances/durations are straight-line estimates only, not driving directions; the technical reason is shown under the badge. Try again later or follow official sources.
- **A route shows no hazard flags** — only active JalSanket community reports in the hazard categories are checked (most roads have no reports). No flags does **not** mean the road is safe. Always follow official emergency instructions.
- **A simulated dispatch preview was not sent** — expected. Saving a dispatch only stores a preview record (`status: "simulated"`) on your account; JalSanket has no SMS gateway or calling integration. For a real emergency call 112 (or 108 for an ambulance).
- **"No phone numbers are available" when saving a dispatch** — your own account has no phone number and no circle member has one, or the ticked group has none. Add a phone to your profile or to a Family Safety Circle member, or tick a recipient group that has a number. (The demo account already has `9876543210`.)
- **Emergency Guide checklist ticks do not appear on another device** — expected. Ticks are saved only in this browser under `localStorage` key `jalsanket_guide_checklists` and are never synced to your account or a server.
- **Help request is not visible to responders** — expected. Help requests are private tracking records for your own use; nothing is dispatched. Call 112 or 108 in an emergency.
- **Report photo is rejected** — only JPG, PNG or WebP up to 5 MB with matching file contents are accepted; photos are stored under `backend\uploads\reports\` and served at `/uploads` (make sure port 8000 is reachable from the browser).
- **Place search in the location bar says it is unavailable** — Open-Meteo geocoding could not be reached; presets and saved locations still work.
- **Place search on Safe Routes says it is unavailable** — the backend could not reach OpenStreetMap Nominatim (offline, firewall, rate limit or upstream outage) and answered `503`. Quick-location chips, map pin and current location still work; try again later.
- **Shelters shows an amber "No shelters are listed within 100 km…" notice** — expected when your active location (e.g. Chennai) has no sample shelters nearby; the page lists the nearest 6 by true distance and says so. Switch to Patna, Bhagalpur, Delhi or Mumbai to see local sample entries.
- **Map tiles are blank** — tiles load from `tile.openstreetmap.org`; check the browser's network access. Pins, routes and popups still work without tiles.
- **AI card shows "Rule-based"** — no `AI_API_KEY` is configured (expected by default) or the provider call failed; this is the reliable fallback, not an error.
- **Port already in use** — stop the other process, or start Uvicorn with another port (e.g. `--port 8001`) and set `VITE_API_URL=http://localhost:8001` plus add `http://localhost:5173` to `CORS_ORIGINS` as needed.
- **Forgot demo password / changed seed variables** — delete `backend\jalsanket.db`, run the seed command again.
- **CORS error in the browser console** — the frontend origin must be listed in `CORS_ORIGINS` in `backend\.env` (defaults cover `http://localhost:5173` and `http://127.0.0.1:5173`).

---

## Data honesty

JalSanket is a Phase 4 prototype with two live-data features (Feature 1 district flood-risk map, Feature 2 real-time rainfall alerts). Every value is labelled with where it came from:

- **Weather** is from the live Open-Meteo forecast (`data_source: "live_open_meteo"`) or a clearly labelled fallback estimate (`fallback_estimate`) when upstream is unreachable. The public `GET /api/weather/live` endpoint (10-minute in-process cache, default **Bhagalpur / Ganga riverside ward** when no coordinates are sent) reports `is_live`; the UI and landing strip show the green **Live Data** badge only when `is_live` is true and the amber **Fallback estimate** badge (with the reason) otherwise. Open-Meteo data is used under **CC BY 4.0** with attribution on the live card and strip. **River water level / gauge is not connected** to any live source — the dashboard says **Not connected** instead of showing a river level. The landing zone preview remains permanently **Illustrative Preview / Not live data** with its four `(sample)` indicators even though the separate live strip beside it shows real weather; the flood-risk score stays a prototype rainfall-point indicator, not a gauge reading.
- **Risk levels** are a transparent prototype score built from simple rainfall thresholds — always shown with a **Prototype indicator** badge and a disclaimer that it is **not an official flood warning**.
- **District flood-risk map (Feature 1):** `GET /api/flood-risk/districts` scores **16 major Bihar districts** from live Open-Meteo weather using transparent rainfall thresholds (Low / Moderate / High / Critical). It is a weather-derived planning prototype, **not** an official flood warning and **not** based on river gauges, embankments, drainage or official alerts — the page and every district popup say so. Each district keeps its own `data_source` / `is_live` / `fallback_reason`: when Open-Meteo cannot be reached for some districts the response is `mixed` and the page shows **Partly live** with a **Fallback** chip and fallback note on each affected district; when all fail it shows **Fallback estimate**. Open-Meteo attribution (CC BY 4.0) is shown on the page. The **Locate me** pin is computed in the browser from your device's GPS and is not sent to or stored on the server.
- **AI analysis** is either generated by the configured model (labelled *AI generated*) or produced by transparent rules from the actual weather numbers (labelled *Rule-based*). The AI model never invents the risk score or weather numbers.
- **Shelters and seeded reports** are sample data (`data_label: "sample_prototype"`): 18 sample shelters across Patna, Bhagalpur, New Delhi and Mumbai plus reports around Patna. Addresses (suffixed "(sample location)"), capacities and open status are illustrative, no phone numbers are invented, and every card/popup is labelled sample unless an administrator verifies it. Rejected reports are excluded from the map.
- **Community reports** are user-submitted and always start as **Unverified** (`status: "unverified"`, `data_label: "user_submitted"`). Submitting one does not trigger an official alert or emergency response. Verified/Rejected states only change through administrator review, which is not built yet — the only verified/rejected reports in the prototype are the clearly labelled sample ones.
- **Safe routes** come from the public OSRM demo server or a labelled straight-line fallback. Hazard flags only reflect submitted reports near a route and can be incomplete or out of date. The API always returns and the page always shows: *"Route information is for awareness only — JalSanket cannot guarantee any route is safe. Always follow official emergency instructions."* The "Recommended" label means "fewest flagged hazards, then shortest duration" — not "safe".
- **Route place search** is real OpenStreetMap Nominatim data via the backend proxy (Data © OpenStreetMap contributors), limited to India and shown with attribution. Suggestions are only place names and coordinates for choosing route endpoints — they say nothing about safety. When Nominatim is unavailable the API returns `503` and the UI says place search is unavailable; no places are invented.
- **Timeline events** are either seeded sample events (`source_label: "sample_prototype"`, every title starts with "Sample", shown with a Sample data badge and prototype note), auto-logged community reports (`user_submitted`, Unverified), or reserved for future system events. Sample timeline events are illustrative, not official alerts, and are rendered as stored in English.
- **Phase 4 `/alerts` sample feed** is **simulated demo content only**: the 5 seeded alerts in the `alerts` table are `source_label: "sample_prototype"` (titles start "Sample alert:", bodies say "Sample demo alert — not a real warning"), every alert carries `is_simulated: true`, and cards show **Sample data**, **Simulated** and **Not an official broadcast**. There is no integration with SACHET, NDMA, IMD or any government warning system, and no endpoint creates official alerts.
- **Real-time rainfall alerts (Feature 2)** are a transparent **prototype indicator**, not an official flood warning: `POST /api/alert-engine/evaluate` classifies the larger of observed last-24 h and forecast next-24 h Open-Meteo rainfall into Low (< 15 mm), Moderate (15–35 mm), High (35–60 mm) and Critical (> 60 mm), and stores an active alert in `rainfall_alerts` (separate from the Phase 4 sample feed) only at **High** or **Critical** when the snapshot is **live** (`data_source: "live_open_meteo"`). Fallback estimates (`is_live: false`, `auto_alert_eligible: false`) never create, refresh, escalate or resolve alerts and never send email — the Dashboard panel shows a labelled fallback state with no alert level. Alerts expire after `ALERT_ACTIVE_WINDOW_MINUTES` without a fresh live confirmation. Every alert and email says it is a prototype, not official, and to call **112** in an emergency. Email is sent through the configured provider only; when no provider is configured the status is honestly `unconfigured` and nothing is sent. There is no SMS, voice, push or government-broadcast integration.
- **Test Alert (Feature 2)** is explicitly **simulated**: `POST /api/alert-engine/test` uses a fixed High level and 42 mm value, never calls Open-Meteo, never creates or modifies a real alert and says "Test Alert"/"simulated" throughout its bilingual email and Dashboard result. It is rate-limited per user by `ALERT_TEST_COOLDOWN_SECONDS` and reports the real provider status (`sent` / `partial` / `failed` / `unconfigured`) with masked recipients only.
- **Family Circle alert emails (Feature 2)** go only to the account holder and members whose optional email address is **verified** by opening the emailed `/verify-circle-email?token=…` link. Verification tokens are random 256-bit secrets stored only as SHA-256 hashes with a 24 h default expiry; the raw token is never returned by an API response and is never rendered on the landing page. Emails are shown masked (`m***@example.com`) in the UI and responses. A member without a verified email receives nothing, changing an email resets verification, and Circle statuses remain self-reported (no status invites or notifications are sent).
- **Dispatch previews** are never sent: saving one only stores a preview record for your own account with `status: "simulated"`, preview text prefixed `[SIMULATED SMS — NOT SENT]` or `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]`, and recipients stored **masked** (`******3210`). No SMS gateway, telephony provider or push service is called. The UI labels every saved preview **Simulated · not sent**.
- **Family Safety Circle** statuses are **self-reported**: members are entries you type in yourself, and their Safe / Need help / Evacuating / Unknown status is recorded by you. No status invite or notification is ever sent to members. The only emails a member can receive are (a) a verification link when the owner adds an optional email and taps **Send verification email**, and (b) after that address is verified, High/Critical rainfall alert emails (and Test Alerts) sent to the owner's account and verified circle addresses. Nothing is shared with other accounts or authorities, and the circle never contacts emergency services — call 112 in an emergency.
- **Help requests** are **private tracking records, not a rescue channel**: the page says "Not connected to responders" and the API never transmits a request to emergency services, NDRF or any responder. Each request is saved as `open` and its status only changes when you mark it resolved, cancelled or reopened yourself. For real danger the page links to `tel:112` and `tel:108`, and to the Emergency Guide.
- **Emergency Guide:** helplines are widely published Government of India numbers (112, 108, 100, 101, 1078, 1098, 181) shown for convenience with `tel:` links; the page asks you to verify before relying on them, states that JalSanket cannot place calls or route them to a responder, and numbers can change. The before/during/after steps are general preparedness information, not official, medical or legal advice. Checklist ticks live only in this browser's `localStorage` (`jalsanket_guide_checklists`) and are never uploaded or synced.
- **Email verification:** accounts created through `/signup` stay unverified until the emailed link is opened; the backend rejects every module endpoint for them with `403 email_not_verified` and the UI shows a verification prompt instead of the module. Verification tokens are random 256-bit secrets stored only as SHA-256 hashes with a 10-minute expiry; the raw token is never returned by an API response. When no email provider is configured, nothing pretends to send: the UI says email delivery is not configured, resend answers `503`, and the verification link is logged only in development (`APP_ENV=development`) — production never logs it. Seeded and pre-existing accounts are marked verified; the seeded `@jalsanket.example` addresses are non-routable and are never emailed.
- **Uploaded photos** are stored locally on the server for this prototype; they are not sent to any third-party service. Do not upload photos containing personal or sensitive information.
- **Unbuilt modules** are visibly labelled **Planned** and open a placeholder page — only Profile (`/profile`) remains planned. The landing-page zone preview remains labelled "Illustrative Preview" / "Not live data".

The goal is simple: if we don't know, we say we don't know.

---

## Team

**Team NextGen Innovators** — PW IOI Next-Gen Innovators Challenge 2.0
