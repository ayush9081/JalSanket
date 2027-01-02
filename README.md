# JalSanket — Phase 4 + Feature 1 + Feature 2 + Feature 3 + Feature 4

> **Every Second Matters. Every Life Counts.**

AI-powered hyperlocal flood awareness and community preparedness platform, built by **Team NextGen Innovators** for the **PW IOI Next-Gen Innovators Challenge 2.0**.

Phase 1 delivered a working foundation: FastAPI authentication, role-based access and a bilingual (English / हिंदी), fully responsive React frontend. **Phase 2** turned the dashboard into a live weather and neighbourhood situation view (saved locations, live Open-Meteo weather with labelled fallback, prototype flood-risk indicator, rule-based/AI analysis, interactive flood map, shelter locator). **Phase 3** added the community layer: photo-capable flood reports that stay **Unverified** until an administrator reviews them, a **Safe Routes** page that compares OSRM driving alternatives and honestly flags nearby reported road hazards (awareness only — never a safety guarantee), and a **Timeline** feed of alerts, rainfall updates, community reports and risk changes with every sample event clearly labelled. **Phase 4** adds the preparedness and mutual-aid layer: an **Alerts** page with simulated SMS / voice-call dispatch previews (saved for your own review — **nothing is sent**), a private **Family Safety Circle** with self-reported check-ins, structured **Help Requests** kept for your own tracking (**not connected to responders**), and an **Emergency Guide** with published Indian helpline numbers (`tel:` links), before/during/after steps and device-only checklists. **Final polish** makes the Shelter Locator location-aware (only shelters within 100 km of your active location are listed, with an explicit notice when none are nearby), adds free-text place search with autocomplete for the start and destination on **Safe Routes** (OpenStreetMap Nominatim via a backend proxy, with quick-location chips kept as shortcuts), fixes copy, and refines the UI (buttons, cards, badges, navbar, focus states). The **editorial UI refresh** then re-themed the whole frontend to a light, airy editorial look: warm paper surfaces (`#f6f4ef` / `#fbfaf7`), frosted white glass cards, ink typography with **Newsreader** serif display headings, deep emerald pill buttons and accents, a floating glass navbar, a full-bleed riverside hero backdrop (`/river-bg.png`) under a soft warm-cream gradient with a viewport-height centered hero, and new landing sections (quick-access rail, sample advisory preview, honest metrics strip, dark quick-action card and a visible prototype disclaimer). **Email verification** now protects new sign-ups: registering keeps the account in a verification-pending state ("Check your email to verify your account") with a Resend button and a 60-second cooldown, every protected module and API endpoint stays locked until the emailed link (`/verify-email?token=…`) is opened, and the server reports honestly when no email provider is configured instead of pretending an email was sent. **Step 2 — Live data integration** audits where sample data is still used and adds a public, free-tier **Open-Meteo** weather + rainfall endpoint (`GET /api/weather/live`, default **Bhagalpur / Ganga riverside ward**, 10-minute in-memory cache, labelled fallback) wired into a landing live strip and a dedicated dashboard **Live weather & rainfall** card, while river-gauge levels and every other seeded/illustrative dataset stay honestly labelled. **Feature 1 — Interactive flood-risk map** adds a dedicated `/flood-risk` view with **16 major Bihar districts** (Patna, Bhagalpur, Darbhanga, Muzaffarpur, Purnia, Katihar, Gaya and more), each scored into a **four-level flood risk** (Green **Low**, Yellow **Moderate**, Orange **High**, Red **Critical**) from live Open-Meteo rainfall and weather via the new public `GET /api/flood-risk/districts` endpoint; colour-coded zones and district pins open popups with the district name, risk level, rainfall, conditions and last-updated time, a **Locate me** button pins your GPS position with graceful denied / unavailable / timeout / unsupported fallbacks, and every label is available in English and हिंदी. The risk layer is a transparent rainfall-threshold **prototype** (not an official warning and not river-gauge based), and each district keeps its own live/fallback label. **Feature 2 — Real-Time Alert Engine & Family Circle Notifications** adds a live rainfall alert engine on the Dashboard: `POST /api/alert-engine/evaluate` fetches the live Open-Meteo snapshot for your selected area, classifies the evaluated 24 h rainfall (the larger of observed last 24 h and forecast next 24 h) into **Low (< 15 mm)**, **Moderate (15–35 mm)**, **High (35–60 mm)** and **Critical (> 60 mm)**, and at **High (Orange)** or **Critical (Red)** creates/refreshes an active alert and emails your account plus every **verified Family Circle contact** through the existing Resend/SMTP email service, rate-limited by a per-area cooldown. Fallback estimates never create, update or resolve an alert. Family Circle members can optionally store an email address; the owner sends a verification link (`/verify-circle-email?token=…`) and only verified contacts receive alert emails. The Dashboard **Active rainfall alerts** panel shows the current level, rainfall value, timestamp, safety tips and a clearly simulated **Test Alert** button so the alert UI and email flow can be checked without waiting for heavy rain. **Feature 3 — Emergency SOS & Safe Shelter Finder** adds a dedicated `/emergency` page (linked from an entry strip on the Dashboard and Family Circle) with one-tap quick-dial numbers (`112`, `108`, `1070`, `100`, `101`), an **Emergency SOS** button that opens an accessible confirmation dialog (Cancel focused by default, plus a prominent **Call 112** link) before saving the check-in with an optional 300-character message and optional device GPS coordinates, an **I'm Safe** button, honest email-delivery feedback (`sent` / `partial` / `failed` / `unconfigured`), separate duplicate-tap cooldowns (SOS 60 s, I'm Safe 10 s) and a recent-5 check-in history. SOS and "I'm Safe" update the user's own Family Circle safety status (`need_help` / `safe`) and email the account holder plus **verified** Family Circle contacts through the existing Resend/SMTP layer — **nothing is dispatched to police, NDRF, ambulances or any emergency responder**. A **Safe Shelter Finder** lists a transparent reference directory of **42 well-known public buildings and open grounds across 18 Bihar districts** (clearly labelled a reference directory, never an official camp list) with district filtering, optional distance + nearest-first sorting from the active location, honest "Not published" capacity / "Not verified" operational labels and Google Maps links, alongside **12 published national and Bihar helpline numbers** (11 callable `tel:` links; the SDRF card is shown without an invented number and directs you to `1070` or `112`). **Feature 4 — Live Weather, Map, Water/Sea Level & Data Integration Audit** first audited every existing weather, map, flood-risk, river and sea-level integration (live vs fallback vs placeholder) and then filled the real gaps without inventing data: two clean public Open-Meteo weather endpoints (`GET /api/weather/current` and `GET /api/weather/forecast`, sharing the existing 10-minute cache, with a 7-day daily outlook and grid elevation added to the snapshot), a public **Open-Meteo Flood API** river-discharge endpoint (`GET /api/water/river`, 7-day modelled daily discharge in m³/s, cached 15 minutes), and a public **Open-Meteo Marine API** coastal-context endpoint (`GET /api/water/coastal`, sea level / wave height / period / direction for coastal points only, cached 30 minutes). Inland points such as Patna and Bhagalpur are classified with a coarse India coastline reference (`COAST_DISTANCE_THRESHOLD_KM`, default 25 km) and return **Inland — sea-level not applicable** with the approximate distance to the coast and no sea-level numbers; points outside India return **Outside coastal coverage**; if an upstream API is unreachable the river or coastal card says **Unavailable** with a Retry button and invents no value. The Dashboard's old static *Not connected* river-gauge row is replaced by two honest `WaterContextCards` (Live / Unavailable / Inland / Not applicable badges, loading skeletons, errors, retry) and `/map` gains the same compact cards in a responsive two-column row under the map alongside the reference gallery, leaving the 28 map pins, `/flood-risk` (16 risk zones + 16 district pins, rainfall-only prototype disclaimer) and every existing contract untouched. The Flood and Marine responses are explicitly labelled **modelled** and **not an official gauge reading, water-level measurement, coastal or tsunami warning**, in English and हिंदी.

---

## What is actually built (honest status)

**Working now**

- **Accounts & security (Phase 1 + email verification):** sign-up, login, logout with `argon2id` password hashing (legacy bcrypt hashes still verify and are transparently re-hashed on login) and signed JWT access tokens; role-based access (`user` / `admin`) and server-side ownership checks on every user-owned resource; sliding-window rate limits on auth and write routes; protected routes redirect guests to `/login`; `/admin` redirects non-admins to `/dashboard`.
  - **Email verification (6-digit OTP):** new sign-ups start unverified. After sign-up the page shows *"Check your email for a 6-digit code"* with a 6-digit code input, a **Verify email** button, a **Request a new code** button and a 60-second cooldown timer. Until the emailed 6-digit code (valid 10 minutes) is entered on the signup panel, the signed-in verification gate or `/verify-email`, `ProtectedRoute` shows a verification prompt instead of any protected module and every module API returns `403 {"code": "email_not_verified"}`. Only a keyed HMAC-SHA256 hash of each code is stored (`email_verification_tokens`); wrong guesses are capped per issued code (default 5, then a new code must be requested) and `/api/auth/verify-email-otp` is rate-limited per client IP. The seeded local accounts and any accounts that already existed before this change are treated as verified. When no email provider is configured, nothing is faked: the pending panel says email delivery is not configured and the resend endpoint answers `503 email_delivery_not_configured`. Verification codes are one-time secrets and are never returned by the API or written to logs in any environment. Re-submitting the sign-up form for an email that is still **unverified** does not fail with `409`: the pending account's name/phone/password/language are refreshed and a fresh OTP is emailed (`200`, `pending_registration_resumed: true`), while a duplicate of an already **verified** email keeps returning `409`. Legacy `/verify-email?token=…` links from emails sent before the OTP switch keep working through `/api/auth/verify-email`. See [Email verification delivery](#email-verification-delivery).
  - **Forgot password (6-digit email OTP):** a **Forgot password?** link on `/login` opens `/forgot-password`, a two-step bilingual screen matching the auth panels: step 1 asks for the account email and requests a 6-digit code; step 2 accepts the code plus **New password** / **Confirm password** and has a **Resend 6-digit code** button with a 60-second countdown. `POST /api/auth/forgot-password` always returns the same generic success message (and a constant 60-second resend hint) so it never reveals whether an email belongs to an account, and it only generates and emails a code when the account exists, the cooldown has elapsed and delivery is configured. Codes live only as keyed HMAC-SHA256 hashes in the dedicated `password_reset_tokens` table (different HMAC context from email-verification codes, so one can never be used for the other), expire after 10 minutes, are single-use, and are limited to 5 wrong guesses in memory before a fresh code is required. `POST /api/auth/reset-password` applies the same password rules as sign-up, changes the password, invalidates every outstanding reset code, and bumps `users.token_version` so every JWT issued before the reset is rejected immediately (other accounts are unaffected). Both routes are per-IP rate-limited (`RATE_LIMIT_FORGOT_PASSWORD_PER_MINUTE` default 5, `RATE_LIMIT_RESET_PASSWORD_PER_MINUTE` default 10). Raw codes are never returned, logged or stored; when no email provider is configured nothing is faked and the generic success response is still returned. See [Password reset delivery](#password-reset-delivery).
- **Bilingual interface:** English + हिंदी toggle; preference saved locally and synced to the account. Every Phase 2, Phase 3 and Phase 4 string is translated with matching `{placeholder}` names.
- **Saved locations (Phase 2):** 13 built-in presets, device GPS (only when you tap the button), India-wide place search (OpenStreetMap + Open-Meteo geocoding, with reverse geocoding for GPS and map pins), up to 20 saved locations per account.
- **Live weather (`GET /api/weather/overview` + public `GET /api/weather/live`, Feature 4 `GET /api/weather/current` and `GET /api/weather/forecast`):** current conditions, 24 h rainfall history/forecast and hourly forecast from **Open-Meteo** (free, no API key). Every response carries `data_source`: `live_open_meteo` or `fallback_estimate` — never silently pretending fallback numbers are live. **Feature 4** adds clean public `/api/weather/current` (current conditions + grid `elevation_m`) and `/api/weather/forecast` (rainfall summary, hourly points and up to 7 `daily` forecast days) over the same cached snapshot; `/api/weather/live` now includes `daily` and `elevation_m` additively.
  - **Step 2 live-data pass:** `GET /api/weather/live` is public (no account needed) and returns weather + rainfall with a **10-minute in-memory cache** (`cache: { hit, ttl_seconds, age_seconds, expires_in_seconds }`), `fetched_at`, `fallback_reason` and Open-Meteo attribution (CC BY 4.0). With no coordinates it defaults to **Bhagalpur's Ganga riverside ward** (`LIVE_WEATHER_DEFAULT_AREA_NAME` / `LAT` / `LNG`); the signed-in dashboard sends the active location's coordinates instead. When Open-Meteo is unreachable it returns a labelled `fallback_estimate` (cached ≤ 60 s).
  - **Where it shows:** the landing page has a public `LiveWeatherStrip` (`#live-weather-strip`, default zone) above the quick-action rail plus the hero preview card (live Open-Meteo weather for the default ward; only its ward map graphic is a stylised illustration), and `/dashboard` has a dedicated **Live weather & rainfall** card (`#live-weather`) plus live/cached/fallback source badges on the Temperature and Rain metric cards. Everything still seeded/illustrative — the flood-risk score (prototype) and sample shelters — keeps its own **Sample data** / **Prototype** label (and help requests stay **Not connected to responders**). The Dashboard **Recent flood reports** panel and `/map` show real community-submitted reports first; when the selected area has none, they show clearly labelled **Automated live risk** signals derived from live Open-Meteo rainfall and NDMA SACHET / Open-Meteo alerts instead of seeded sample reports. The `/alerts` page and timeline now show live NDMA SACHET / Open-Meteo data and real community events with source and timestamp labels instead of sample entries. Live Open-Meteo weather is no longer given a contradictory **Sample data** badge. The old static river-gauge **Not connected** row is replaced by the Feature 4 water-context cards (modelled river discharge + coastal/sea-level context, or honest **Unavailable** / **Inland** states — no official gauge, water-level or sea-level reading is invented).
- **River discharge & coastal / sea-level context (Feature 4, public):**
  - **Audit first:** before Feature 4, weather was already live via Open-Meteo, `/map` markers and `/flood-risk` zones came from the backend, while the dashboard river-gauge row was a static **Not connected** placeholder and no river-discharge, coastal or sea-level feed existed. Feature 4 keeps `/flood-risk` a rainfall-only prototype and adds river/coastal data as separate additive endpoints and cards.
  - **`GET /api/water/river`:** public, keyless **Open-Meteo Flood API** (`OPEN_METEO_FLOOD_URL`) 7-day modelled daily river discharge (m³/s) for the nearest grid cell: `today`, `daily`, `peak_discharge_m3s` / `peak_date`, `elevation_m`, 15-minute in-process cache (`RIVER_CACHE_TTL_SECONDS`), `data_source: "live_open_meteo_flood"` when live. On outage: `data_source: "unavailable"`, `is_live: false`, no numeric values, `fallback_reason` set (cached at most 60 s) — nothing is estimated or invented. The response `note` and the UI say **modelled, not an official gauge reading, water-level measurement or flood warning**.
  - **`GET /api/water/coastal`:** public, keyless **Open-Meteo Marine API** (`OPEN_METEO_MARINE_URL`) only for coastal points. A coarse India coastline reference polyline (~76 points) plus a local point-to-segment distance and an India bounding box classify the point: inside the box and within `COAST_DISTANCE_THRESHOLD_KM` (25 km) → `status: "coastal"`, calls Marine for modelled sea level (`sea_level_height_msl_m`), wave height/period/direction and observed time (`data_source: "live_open_meteo_marine"`, cached 30 min, `COASTAL_CACHE_TTL_SECONDS`); outside the box → `status: "outside_coverage"`; inland (Patna ≈ 501 km, Bhagalpur ≈ 395 km from the coast) → `status: "inland"`, `data_source: "not_applicable_inland"`, `distance_to_coast_km` returned, **no sea-level or wave numbers**, and the Marine API is never called. Coastal outage → `data_source: "unavailable"` with no numeric values. The note says **modelled — not an official coastal or tsunami warning**.
  - **UI:** `WaterContextCards` (Dashboard inside `#live-weather`; `/map` right-column compact card under the map, beside the reference gallery) renders two cards with independent Live / Unavailable / Inland / Not applicable badges (`data-water-badge`), loading skeletons, explicit error states, ≥ 44 px **Retry** buttons, source notes and Open-Meteo attribution; inland shows the distance to the coast plus optional grid elevation. Dashboard panel order (`#active-alerts` before `#weather-overview`, 10/11 `#modules a.glass-card`) and `/map`'s 28 pins are unchanged. Strings exist in English and हिंदी (`water.*` keys). When a river or coastal response is served from the in-process cache, the card shows a **Cached** badge plus how long ago it was cached (`data-water-cached="true"`), instead of claiming a fresh fetch.
- **Live-data honesty polish:** live weather badges now distinguish **Live Data** (green, fresh Open-Meteo fetch), **Cached data** (blue, in-process cache hit) and **Fallback estimate** (amber) on the dashboard hero card, Live weather section, metric cards, landing strip and landing preview card. `useLiveWeather` and `useWeatherOverview` key each payload to its location, so switching place shows a loading state for the new place instead of the previous place's numbers under the new label; a manual refresh keeps the matching payload on screen and, if it fails, the page shows an amber **stale data** notice with retry (the dashboard overview, live weather panel, `/map` conditions banner and landing strip) instead of silently showing old numbers or hiding usable data. The public landing strip and `/map` conditions banner also expose a retry action on failure.
- **Community reports first, live automated risk fallback:** Dashboard **Recent flood reports** (`GET /api/weather/overview` → `recent_reports`) and the local map (`GET /api/reports`) show real user-submitted reports (`data_label: "user_submitted"`, rejected hidden) for the selected area only. Seeded `sample_prototype` reports remain in seeded databases for backward compatibility but are excluded from the report listing, dashboard recent reports, local map pins and safe-route hazard flags. When no real community report matches the area, `GET /api/weather/overview` returns clearly labelled `automated_risk_signals` (also available from `GET /api/reports/automated-risk?lat=&lng=&area_name=`) built on demand from live Open-Meteo 24 h rainfall thresholds and area/radius-matched live NDMA SACHET / Open-Meteo flood, rainfall or waterlogging alerts. Each signal carries `data_label: "automated_live_risk"`, `is_live: true`, `is_automated: true`, its source and timestamps; fallback weather estimates never create a signal, and these signals are never written into `flood_reports`, so real user reports cannot be overwritten or mixed with automated detection.
- **Curated reference photo sliders (`PhotoSlider`):** a reusable, responsive carousel on **Shelters**, **Timeline**, **Alerts** and the **Map** page (in the responsive two-column row under the map beside the river/coastal context card) shows the **6 real reference photos** served locally from `frontend/public/gallery/1.jpg`–`6.jpg` (copied as-is by Vite — no external image hosts or scraping). Every slide sits in a strict `aspect-[16/9]` frame with `w-full h-full object-cover object-center`, compacted purely by width (`max-w-2xl mx-auto w-full`, 672 px max). Because all six photos are 16:9, the full image stays visible without cropping top or bottom, stretching or page-height shifts; the image frame stays clean and unobstructed (no caption overlay and no gradient scrims), with a subtle frosted-glass indicator pill centered at the bottom of the frame (the active dot expands smoothly) and the `1 / 6` counter in the card header. It has prev/next buttons, horizontal touch swipe (`touchstart`/`touchmove`/`touchend`), desktop mouse/pointer drag with a 48 px swipe threshold and rubber-band edge resistance, keyboard `←` / `→` / `Home` / `End`, a smooth CSS `translateX` track transition with reduced-motion support and lazy image loading. Every slide's view-specific English and हिंदी caption is used as its accessible alt text, alongside an explicit **Curated reference photo — not a live feed image** note. The component also accepts an explicit `photos` array for reuse.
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
  - **Location-aware shelters:** `/shelters` sends your active location's coordinates to `GET /api/shelters?lat=…&lng=…`, shows only shelters **within 100 km** (`NEARBY_RADIUS_KM`) sorted operational → full → standby then by the backend's `distance_km` (haversine), so a Bhagalpur, Delhi or Mumbai location lists that city's shelters — not Patna's. If nothing is within 100 km (e.g. Chennai) an amber notice says so and the page shows the **nearest 6** shelters by true distance instead of an empty list. A chip shows the radius around the active location; a shelter opened via `?focus=<id>` is always kept visible. Cards show **Operational / Full / Standby** derived from the saved state, a live relative timestamp (`Just updated`, `Updated X min ago`) that ticks while the page stays open, a **Refresh** button to re-fetch the latest saved list, and — for administrators only — an **Update status** dialog that PATCHes status/capacity/available spaces to `PATCH /api/shelters/{id}` and immediately updates the card and timestamp. Regular users see the read-only status, spaces available and live timestamp without the update control. Re-running the seed refreshes demo shelter timestamps to minutes ago so they show `Just updated` / `Updated X min ago` instead of aging into `Updated 5 d ago`.
- **Community reporting (`/report`, Phase 3):**
  - Form with **Title, Category** (Waterlogging, Rising Water, Flooded Road, **Blocked Route**, Other), **Severity** (Low / Moderate / High), **Description**, **Area name**, an optional **photo**, and a location chosen by clicking an interactive Leaflet map pin and/or **Use my current location**.
  - The page states prominently that reports stay **Unverified** until an administrator reviews them; the backend **always** saves new reports as `status: "unverified"`, linked to the signed-in user.
  - **Photo upload:** JPG / PNG / WebP only, up to 5 MB, validated on the client (type/size) and again on the server (declared type, extension, decoding, size, magic bytes). Files are stored under `backend/uploads/reports/` with random names and served read-only from `/uploads`. Because the upload travels as JSON base64, **no extra Python package** (no `python-multipart`) is needed.
  - **My Submitted Reports** panel: your own reports (never anyone else's) with **Unverified / Verified / Rejected** status badges, category/severity chips, timestamps, coordinates, description and photo thumbnail.
  - Every submitted report automatically logs a `report` event on the community timeline (`source_label: "user_submitted"`).
- **Safe Routes (`/routes`, also reachable at `/safe-routes`; Phase 3):**
  - **Free-text place search with autocomplete** for both start and destination (and shared by the location bar, timeline area filter, report/help/circle area fields): type any village, hamlet, town, locality or city in India and pick from up to 8 ranked suggestions (ARIA combobox + listbox, debounce, minimum 2 characters, Arrow/Enter/Escape keyboard support, clear loading / no-match / error states, source labels). Suggestions come from the shared `GET /api/places/search?q=&lang=&limit=` service, which merges **OpenStreetMap Nominatim** (India only, descriptive `User-Agent`, in-process 6 h cache, 1 request/second throttle) with **Open-Meteo geocoding** as a fallback and dedupes/ranks the combined results; it returns `503` only when both sources fail. `GET /api/places/reverse?lat=&lng=` resolves GPS/map-pin coordinates to a nearby locality, while `/api/weather/geocode` and `/api/routes/geocode` stay as backward-compatible aliases. An "OpenStreetMap contributors" attribution link (plus Open-Meteo credit) sits under the fields.
  - **Quick-location chips** (the 13 built-in presets, e.g. Patna, Kankarbagh, Mumbai, New Delhi) remain as one-tap shortcuts under each search box, alongside **Pick start/destination on map** (crosshair + click sets a "Map pin" endpoint) and **Use current location as start**. Swap reverses the endpoints.
  - Calls the free public **OSRM demo server** (`https://router.project-osrm.org/route/v1/driving/...`) for driving route alternatives, then checks each route against active hazard-category reports (`waterlogging`, `flooded_road`, `blocked_route`) within **250 m** (`ROUTE_HAZARD_RADIUS_M`).
  - Shows route alternatives with distance and duration, a **Recommended** flag (fewest flagged hazards, then shortest duration), the selected route and nearby reported hazards highlighted on the map (amber = low/moderate, coral = high), plus a hazard list linking to `/map?focus=report&id=`.
  - **Calm awareness note:** a single concise line under the subtitle (instead of a bulky amber banner) says routing estimates and community hazard flags are for awareness — check live conditions and official advisories before travelling. The API still returns its `disclaimer` string for backward compatibility.
  - **Live weather at both points:** the page calls the public `GET /api/weather/current?lat=&lng=` endpoint (Open-Meteo, shared 10-minute cache) for the selected start and destination and shows each point's temperature, condition and rain now, with honest **Live Data** / **Cached data** / **Fallback estimate** badges and Open-Meteo attribution (CC BY 4.0). Rows show loading, unavailable + **Try again**, and never display the previous place's numbers after an endpoint change.
  - **Clear-route status:** each alternative carries a clean hazard badge (**0 nearby hazard reports** / *N nearby hazard reports*). When the selected route has no flagged reports, the hazard panel shows **Clear on reported hazards** with a **0 nearby hazard reports** chip and a one-line reminder to re-check live weather and official advisories, instead of "most roads have no reports" copy.
  - If OSRM cannot be reached, the response and the page clearly switch to **Fallback estimate · straight-line** with the technical reason shown — never presented as driving directions.
- **Community timeline (`/timeline`, live composition):**
  - Newest-first vertical timeline from `GET /api/timeline`, composed server-side from live **NDMA SACHET alerts** (`event_type: "alert"`, `source_label: "ndma_sachet"`; labelled `open_meteo_rainfall` signals when SACHET is unreachable), live **Open-Meteo rainfall/weather updates** for 18 major Indian cities (`event_type: "rainfall"`, `source_label: "open_meteo_weather"`), and real backend events stored in the database (community reports `user_submitted`, plus any risk changes / admin updates). Each item carries its source label and timestamp.
  - Seeded `sample_prototype` timeline rows are excluded server-side and never shown; Open-Meteo updates are included only for live `data_source: "live_open_meteo"` snapshots (fallback estimates and unavailable upstreams produce no invented events).
  - Filter pills (All, Alerts, Rainfall, Reports, Risk changes, Admin updates) and a debounced area filter with place suggestions search real DB events and live alert/weather areas; picking a suggestion also sends its coordinates/radius so nearby live alerts and rainfall cities match even when labels differ. Refresh, loading/error/empty states are included.
  - Card badges show the live source (**NDMA SACHET**, **Open-Meteo live weather**, **Open-Meteo rainfall signal**, **Community report**, **System-generated**) and timestamp; community reports show an Unverified note. One concise note explains the live sources and that this is not an official warning service — follow NDMA SACHET and local authorities, and call 112 in an emergency.
- **Live All-India alerts & simulated dispatch previews (`/alerts`, live update + Phase 4 previews):**
  - `GET /api/alerts/live` (signed-in, verified account) serves **live All-India alerts from the NDMA SACHET public feed** (`SACHET_ALERTS_URL`, keyless JSON list) with `data_source: "live_sachet_ndma"`, `source_name: "NDMA SACHET"`, `source_url`, `fetched_at`, `is_live`, `is_fallback`, `fallback_reason` and `cache: {hit, ttl_seconds, stale}` metadata. Each alert carries `ref` (`sachet:<identifier>`), title, warning message, normalised severity (`low` / `moderate` / `high`), type (`flood`, `rainfall`, `waterlogging`, `road_blockage`, `weather`, `geological`, `advisory`), area, issuing authority (`alert_source`), issue/expiry timestamps, centroid coordinates, covered area and language. Expired and incomplete rows are dropped; results sort high severity first, then newest.
  - **Caching and fallback:** the SACHET snapshot is cached in-process for 15 minutes (`SACHET_CACHE_TTL_SECONDS`), forced refreshes (`?refresh=true`) are throttled (`SACHET_MIN_REFRESH_SECONDS`), and an outage reuses the last good snapshot for up to 6 hours (`SACHET_STALE_MAX_AGE_SECONDS`, flagged `cache.stale: true`). Without a usable snapshot the endpoint falls back to clearly labelled **Open-Meteo rainfall signals** for 18 major Indian cities (`data_source: "live_open_meteo_rainfall"`, `is_fallback: true`, only cities at or above 15 mm / 35 mm thresholds, each alert stating it is a prototype signal and not an official weather warning). If Open-Meteo is also unreachable the response is an explicit `data_source: "unavailable"` payload with **no alerts invented**.
  - **Filters:** optional server-side `severity` (`all` / `low` / `moderate` / `high`) and `q` (location or keyword; all tokens must match area, title, message, issuer or type). The page has severity pills plus a debounced location/keyword search (with clear button), Refresh (forces an upstream refresh when the throttle allows), loading skeleton, error + Try again, a filter-aware empty state with **Clear filters**, and a dedicated **Live alerts are unavailable** state when both sources fail.
  - **Source and safety labels:** the feed card shows the source name, a **Live** / **Unavailable** badge, a **Cached** / **Cached snapshot** chip when applicable, the last-updated timestamp with relative time, an external link to the source feed, and a fallback note when applicable. One always-visible note explains that alerts are **not an official warning service**, to follow NDMA SACHET and local authorities and **call 112** in an emergency, and that dispatch previews are saved to your account only - no SMS is sent and no call is placed. Per-card rows show severity, type, issue time, area, issuer and validity end.
  - Per-alert **Simulated dispatch preview** panel: choose **SMS** or **Voice call** (not sent either way), tick who would receive it - **you** (pre-ticked when your account has a phone) and/or **your Family Safety Circle members with a phone number** - and save via `POST /api/alerts/live/{ref}/dispatch`. Recipients are listed with **masked phone numbers** (`******3210`); full numbers are never returned or stored on the dispatch record. The preview is stored in the separate `live_alert_dispatches` table (live alerts themselves are never stored in the database). `GET /api/alerts/dispatches` merges live previews and any legacy sample previews newest first.
  - The legacy seeded sample feed (`GET /api/alerts`, 5 `sample_prototype` rows) and `POST /api/alerts/{id}/dispatch` remain available for backward compatibility, but the `/alerts` page no longer uses them.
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
- **Emergency SOS, "I'm Safe" & Safe Shelter Finder (`/emergency`, Feature 3):**
  - **Quick-dial strip:** one-tap `tel:` links for **112** (National Emergency Helpline / ERSS), **108** (ambulance), **1070** (Bihar disaster helpline), **100** (police) and **101** (fire), each ≥ 44 px with a descriptive aria-label, plus a plain note that tap-to-call works on a phone and JalSanket cannot place calls or dispatch responders.
  - **Emergency SOS with confirmation:** the **Emergency SOS** button opens an accessible modal (`role="dialog"`, `aria-modal="true"`, labelled + described; focus starts on **Cancel**, Tab is trapped, Escape or a backdrop click closes unless a send is in flight, and focus returns to the trigger) that previews the check-in type, the optional message (≤ 300 characters with a live counter), captured coordinates or "no GPS location", the recipient preview (you + verified Family Circle contacts, masked emails), a prominent **Call 112** `tel:` link and an honest "check-ins are saved and emailed — nothing is dispatched to responders" statement. **Confirm SOS** posts to `POST /api/sos/trigger`.
  - **"I'm Safe" check-in:** sends directly (`POST /api/sos/safe`) with the same optional message/GPS; its cooldown is separate from SOS (default 10 s vs 60 s) so marking yourself safe right after an SOS is never blocked.
  - **Optional device GPS:** coordinates are requested only when you tap **Use my location** (`navigator.geolocation.getCurrentPosition`), rounded to 5 decimals on screen, and can be removed before sending. Denied permission, timeout, unavailable position or missing API each show a plain-language state and never block an SOS — the check-in is saved with `location_status: "unavailable"` and no invented coordinates.
  - **Honest delivery feedback:** each check-in returns and stores `sent` / `partial` / `failed` / `unconfigured` plus `recipients_total` / `recipients_sent` / `recipients_failed` and masked recipients (`d***@jalsanket.example`). The result card says e.g. "Emailed to 2 of 2 recipients", "Emailed to 1 of 2 recipients — 1 failed", "Email not delivered — 0 of 2 recipients reached" or "No email sent — email delivery is not configured on this server", and always repeats that the check-in was saved to the account and to call 112 for real danger. Emails go through the existing Resend/SMTP transport to the account holder and every **verified** Family Circle email (reusing the Feature 2 recipient rule); a page-level and in-modal notice appears when no email provider is configured. No raw provider error or raw email address is shown.
  - **Duplicate-tap cooldowns:** per-user, per-kind windows `SOS_COOLDOWN_SECONDS` (60) and `SOS_SAFE_COOLDOWN_SECONDS` (10). While active, the server answers `429 {"detail": {"code": "sos_cooldown" | "safe_cooldown", "message", "retry_after_seconds"}}` with a `Retry-After` header; the UI shows a live countdown, disables the action, and keeps **Call 112** prominent and enabled in the modal and panel.
  - **Status + history:** `GET /api/sos/status` feeds the latest own safety status, newest-first **recent check-ins (last 5)** with type, message, coordinates, email outcome and masked recipients, and live cooldown seconds. Sending SOS / I'm Safe also upserts `UserSafetyStatus` (`need_help` / `safe`) so the Family Circle check-in card reflects it immediately. Check-in rows live in the dedicated `sos_events` table; the Phase 4 `alerts`, `rainfall_alerts` and `alert_notifications` tables are untouched.
  - **Safe Shelter Finder:** `GET /api/safety-directory?district=&lat=&lng=` returns a transparent static **reference directory** of **42 well-known public buildings and open grounds across 18 Bihar districts** (Patna 4; Bhagalpur, Darbhanga, Muzaffarpur and Gaya 3 each; 2 each in Purnia, Katihar, Saharsa, Samastipur, Supaul, Khagaria, Begusarai, Vaishali, Saran, East Champaran, West Champaran, Sitamarhi and Madhepura). Every entry is `data_label: "reference_directory"`, `is_official_list: false`, capacity is `null` / `capacity_status: "not_published"` (never invented) and `operational_status: "not_verified"`; the page says plainly it is **not an official or live government camp list** and to confirm with the district administration or call **1070** before travelling. District `<select>` filter, optional `lat`/`lng` distance (km) + nearest-first sort from the active location (preset, saved, GPS via **Use my location**), and a Google Maps search link per location.
  - **Helplines:** the same response and `GET /api/safety-directory/helplines` list **12 published Government of India / Government of Bihar numbers** — 112 ERSS, 100 Police, 108 Ambulance, 101 Fire, 1070 Disaster, Bihar SEOC `0612-2294204` and `0612-2294205`, BSDMA `0612-2217305`, NDRF `+91-9711077372` plus NDRF control room `011-23438091` / `011-23438136` — each with its official source URL, description and a normalized `dial` value for `tel:` links. The **SDRF** row carries **no number** (`verified_public_number: false`, `dial: null`) because no statewide Bihar SDRF public line could be verified, and directs you to call 1070 or 112.
  - **Entry points (navigation unchanged):** the Dashboard shows an emergency entry strip (`data-role="emergency-entry"`) above the module cards (outside `#modules`, so the 10-card / 11-for-admin module grid is untouched) and `/family` shows a cross-link strip after the honest privacy note; the desktop nav links and mobile drawer list are unchanged.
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
- **Navigation (Phase 4):** the desktop header keeps the six base links — Dashboard, Flood Map, Shelters, Report, Safe Routes, Timeline — and adds a **More** dropdown containing Alerts, Family Safety Circle, Help Requests, Emergency Guide and Profile (still a clearly labelled **Planned** item). The mobile drawer lists all live modules, a group label, and Profile (planned). The landing page's six feature cards are all live, and the dashboard shows 10 module cards (**9 live** + Profile planned). **Feature 3** deliberately adds no desktop header link or mobile drawer entry — `/emergency` is reached from the Dashboard emergency entry strip and the Family Circle cross-link strip, so the navigation link lists and module-card grid stay unchanged.

**Not built yet (planned for later phases)**

- Profile management (`/profile`) — still a clearly labelled **Planned** placeholder page.
- Admin moderation tools beyond live **User & role management** (report review/verify/reject buttons, alert verification, data-source audit) — those rows in the admin console are still clearly labelled previews. Reports therefore stay **Unverified** in the UI; the Verified/Rejected badges exist and read the real `status` field, and seeded sample reports stay in the database for backward compatibility but are hidden from the community report feed, dashboard recent reports, local map and route hazard flags.
- SMS, voice-call, push and official government broadcast delivery, real responder dispatch for help requests, and circle-member *status* invites/notifications are **deliberately not implemented**. Phase 4 only stores simulated dispatch previews and records on your own account. Feature 2 sends **email only** (live rainfall alerts + Test Alert to the account and verified Family Circle contacts, plus circle email-verification links); its alert engine does not integrate with SACHET, NDMA or IMD. The separate `/alerts` live feed reads the public **NDMA SACHET** CAP alert list read-only (falling back to labelled Open-Meteo rainfall signals), is not an official warning service and never sends or broadcasts anything. Feature 3 likewise sends **email only** and never contacts police, NDRF, ambulances or any emergency responder — no SMS gateway or calling integration is added, and the SOS quick-dial links only open your phone's dialer. The relief-camp directory is a static reference list, not a live government shelter feed, and capacity/operational status are not maintained. Feature 4's river discharge and coastal context are **modelled** Open-Meteo Flood / Marine outputs, not an official river-gauge, water-level, tide-gauge, coastal or tsunami warning feed — no government gauge or warning system is integrated.

The landing-page hero preview card shows **live Open-Meteo weather** for the default ward with a Live / Cached / Fallback estimate badge; only its ward map graphic is a stylised illustration, not a live map. The `/alerts` page now leads with live All-India alerts from the NDMA SACHET public feed (source and timestamp shown, cached in-process, with a clearly labelled Open-Meteo rainfall fallback when SACHET is unreachable, or an honest unavailable state when both fail); its dispatch previews are still simulated records on your own account, the timeline now merges live SACHET alerts, live Open-Meteo rainfall updates and real backend events (seeded sample timeline rows are hidden), and only the legacy `/api/alerts` sample feed keeps its **Simulated** label. The dashboard's live rainfall alert engine is separate. No live flood statistics, official alerts, real shelter phone numbers, or team-member names are invented anywhere in this repository. Feature 3 helplines are published government numbers with source links, and the SDRF entry intentionally carries no number.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Pydantic v2 + pydantic-settings, `argon2-cffi` (argon2id; legacy bcrypt verify + re-hash), python-jose (JWT), Uvicorn, stdlib `urllib.request` for upstream HTTP |
| Database | SQLite by default (`backend/jalsanket.db`); PostgreSQL-ready via `DATABASE_URL` |
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 3, Axios, Lucide icons, Leaflet 1.9, Recharts 3, Oxlint |
| i18n | Lightweight React Context + `src/locales/en.json` and `hi.json` (no i18n library) |
| External data | Open-Meteo forecast API (weather, 7-day daily outlook, elevation), **Open-Meteo Flood API** (modelled river discharge), **Open-Meteo Marine API** (modelled sea level / waves for coastal points only), **OSM Nominatim + Open-Meteo geocoding** (one shared India-wide place search and reverse-geocoding service behind `/api/places/search` and `/api/places/reverse`), **OSRM public demo server** (driving routes), OpenStreetMap tiles via Leaflet, optional OpenAI-compatible chat-completions API |
| File uploads | Validated report photos saved to local `backend/uploads/reports/` and served at `/uploads` |

Phase 4, the final polish, email verification, **Feature 1**, **Feature 2**, **Feature 3** and **Feature 4** add no new npm packages, and the live alerts update adds only `certifi` on the Python side (so the SACHET HTTPS feed verifies correctly on Windows; everything else reuses the standard library and existing services). The Nominatim proxy, flood-risk fetches, alert-engine evaluation, SACHET fetch, Open-Meteo fallback and SOS/directory endpoints all use the standard library / existing services and a static directory module, and Feature 2 and Feature 3 emails go through the existing Resend/SMTP transport. There is **no SMS, telephony or push provider**: simulated SMS / voice-call dispatches are database previews only and SOS quick-dial links simply use `tel:`.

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
│   │   │   ├── user.py                # User (role, preferred_language, phone, email_verified, email_verified_at, token_version)
│   │   │   ├── email_verification.py  # EmailVerificationToken (SHA-256 hash of the emailed token, expiry, used_at)
│   │   │   ├── password_reset.py      # PasswordResetToken (keyed hash of the 6-digit reset OTP, expiry, used_at)
│   │   │   ├── location.py            # SavedLocation
│   │   │   ├── shelter.py             # Shelter (data_label, capacity/availability nullable)
│   │   │   ├── report.py              # FloodReport (+ photo_url, blocked_route category)
│   │   │   ├── timeline.py            # TimelineEvent (event_type, source_label, area_name, timestamp)
│   │   │   ├── alert.py               # Alert (simulated demo alerts) + AlertDispatch (saved preview, masked phones) + LiveAlertDispatch (live-alert previews)
│   │   │   ├── alert_engine.py        # Feature 2: RainfallAlert (active alert) + AlertNotification (email log/cooldown)
│   │   │   ├── circle.py              # CircleMember (max 30, optional email + verification) + UserSafetyStatus (own check-in)
│   │   │   ├── help_request.py        # HelpRequest (private, own-tracking statuses)
│   │   │   └── sos.py                 # Feature 3: SosEvent (one row per SOS / I'm Safe check-in + honest delivery outcome)
│   │   ├── schemas/                   # auth, location, shelter, report, weather, routes, timeline, alert, alert_engine, circle, help_request, sos, safety_directory, water (Feature 4)
│   │   ├── services/
│   │   │   ├── geo.py                 # haversine distance, coordinate helpers
│   │   │   ├── weather_service.py     # Open-Meteo fetch with cache metadata (10 min TTL, fallback ≤ 60 s), daily outlook + elevation, fallback, risk scoring, overview + live/current/forecast
│   │   │   ├── flood_risk_service.py  # Feature 1: 16 Bihar districts, 4-level flood-risk rules, per-district live/fallback aggregation
│   │   │   ├── ai_service.py          # optional OpenAI-compatible call + rule-based fallback + cache
│   │   │   ├── uploads.py             # report photo validation + safe random filename storage
│   │   │   ├── routing_service.py     # OSRM fetch + cache, hazard proximity flags, fallback estimate, disclaimer
│   │   │   ├── geocode_service.py     # OSM Nominatim place search proxy: India-only, 6 h cache, 1 req/s throttle, 503 on failure
│   │   │   ├── email.py               # Email transports: Resend (HTTPS API) + SMTP (STARTTLS / SSL), stdlib only; "none" when unconfigured
│   │   │   ├── email_verification.py  # 6-digit OTP issue/hash/verify, attempt limit, 60 s resend cooldown, bilingual EN/HI OTP email (legacy link helpers kept)
│   │   │   ├── password_reset.py      # 6-digit password-reset OTP issue/hash, attempt limit, 60 s cooldown, bilingual EN/HI reset email
│   │   │   ├── alert_engine.py        # Feature 2: 24 h rainfall bands, live-only evaluate, dedupe/expire/resolve, Test Alert, cooldowns
│   │   │   ├── alert_notifications.py # Feature 2: recipient assembly (self + verified circle), masked emails, bilingual alert/test email copy
│   │   │   ├── circle_email.py        # Feature 2: circle verification token issue/hash/verify, cooldown, bilingual verification email
│   │   │   ├── sos_service.py         # Feature 3: SOS / I'm Safe lifecycle, cooldowns, safety-status sync, status payloads
│   │   │   ├── sos_notifications.py   # Feature 3: bilingual SOS / I'm Safe email rendering + per-recipient delivery (Reuses alert recipients)
│   │   │   ├── safety_directory.py    # Feature 3: static reference directory of 42 Bihar camps (18 districts) + 12 published helplines
│   │   │   ├── hydrology_service.py    # Feature 4: Open-Meteo Flood + Marine fetches, coarse India coast distance, caches, honest unavailable/inland states
│   │   │   └── live_alerts_service.py  # Live All-India alerts: NDMA SACHET fetch/parse/cache, stale-snapshot reuse, Open-Meteo rainfall fallback, filters
│   │   ├── routers/
│   │   │   ├── auth.py                # /api/auth/register, /login, /forgot-password, /reset-password, /me, /me/language, /verify-email-otp, /verify-email (legacy), /resend-verification, /verification-status
│   │   │   ├── weather.py             # /api/weather/overview, /live (public), /current + /forecast (public, Feature 4), /geocode, /api/locations CRUD
│   │   │   ├── flood_risk.py          # /api/flood-risk/districts (public, Feature 1)
│   │   │   ├── alert_engine.py        # Feature 2: /api/alert-engine/active, /evaluate, /test
│   │   │   ├── shelters.py            # /api/shelters
│   │   │   ├── reports.py             # /api/reports (+ /photo, /my, /automated-risk)
│   │   │   ├── routes.py              # /api/routes/find, /api/routes/geocode (Nominatim proxy)
│   │   │   ├── timeline.py            # /api/timeline
│   │   │   ├── alerts.py              # /api/alerts/live (NDMA SACHET + fallback), /api/alerts/dispatches, /api/alerts/live/{ref}/dispatch, legacy /api/alerts + /{id}/dispatch
│   │   │   ├── circle.py              # /api/circle, /me/status, /members CRUD, /members/{id}/email/send, /verify-email (public, Feature 2)
│   │   │   ├── help_requests.py       # /api/help-requests (+ status PATCH)
│   │   │   ├── sos.py                 # Feature 3: /api/sos/status, /trigger, /safe (email + cooldown + safety status)
│   │   │   ├── safety_directory.py    # Feature 3: /api/safety-directory (+ /camps, /helplines)
│   │   │   └── water.py                 # Feature 4: /api/water/river (Open-Meteo Flood) + /api/water/coastal (Open-Meteo Marine / inland / outside coverage)
│   │   └── utils/
│   │       ├── security.py            # hashing, JWT, get_current_user, get_current_verified_user, require_admin
│   │       ├── phone.py               # normalize_phone() + mask_phone() (last 4 digits only)
│   │       ├── contact.py             # Feature 2: normalize_email() + mask_email() (m***@example.com)
│   │       └── seed.py                # idempotent seed: accounts + 18 sample shelters (4 cities), reports, timeline events & alerts
│   ├── uploads/reports/               # validated user photos (created on demand, git-ignored)
│   ├── requirements.txt
│   ├── .env.example                   # all Phase 1–4, email, Feature 1, Feature 2, Feature 3 and Feature 4 settings (incl. ALERT_* / CIRCLE_EMAIL_* / SOS_COOLDOWN_SECONDS / OPEN_METEO_FLOOD_URL / OPEN_METEO_MARINE_URL / HYDROLOGY_* / RIVER_CACHE_TTL_SECONDS / COASTAL_CACHE_TTL_SECONDS / COAST_DISTANCE_THRESHOLD_KM / SACHET_*)
│   └── jalsanket.db                   # created by the seed script (SQLite)
└── frontend/
    ├── src/
    │   ├── App.jsx                    # route map + guards
    │   ├── main.jsx                   # LanguageProvider > AuthProvider > LocationProvider
    │   ├── api/client.js              # Axios instance, JWT header, 401 handling, resolveMediaUrl()
    │   ├── context/                   # AuthContext, LanguageContext, LocationContext
    │   ├── hooks/useWeatherOverview.js, useLiveWeather.js, useFloodRisk.js, useAlerts.js, useWaterContext.js  # useAlerts = Feature 2 alert engine; useWaterContext = Feature 4 river + coastal
    │   ├── config/                    # modules.js, locations.js, mapStyles.js (incl. DISTRICT_RISK_TONES)
    │   ├── data/curatedGalleries.js   # /gallery/1.jpg–6.jpg manifest for PhotoSlider (4 galleries × 6 photo captions)
    │   ├── utils/format.js, apiError.js
    │   ├── locales/                   # en.json, hi.json (1,893 matching keys each)
    │   ├── components/
    │   │   ├── location/LocationBar.jsx
    │   │   ├── weather/DataSourceBadges.jsx, WaterContextCards.jsx
    │   │   ├── alerts/ActiveAlertsPanel.jsx  # Feature 2 dashboard alert panel + Test Alert
    │   │   ├── dashboard/RainfallChart.jsx
    │   │   ├── map/MapView.jsx, mapUtils.js, FloodMapTabs.jsx  # MapView supports risk zones + district/GPS pins
    │   │   ├── brand/, landing/, layout/, ui/, auth/  # ui/: PhotoSlider, LanguageSwitcher, LoadingScreen, PasswordInput; auth/: EmailVerificationPending, EmailVerificationGate
    │   └── pages/                     # Landing, About, Login, Signup, VerifyEmailPage, VerifyCircleEmailPage (Feature 2), Dashboard, FloodMapPage, FloodRiskMapPage (Feature 1),
    │                                  # ShelterLocatorPage, ReportPage, SafeRoutePage, TimelinePage,
    │                                  # AlertsPage, FamilyCirclePage (Feature 2 email opt-in), EmergencyPage (Feature 3 SOS / safe shelter finder), AssistancePage, GuidePage, Admin, ...
    ├── public/gallery/                # 6 real reference photos (1.jpg–6.jpg) used by PhotoSlider
    ├── .env.example
    └── package.json
```

---

## Prerequisites (Windows)

- **Python 3.11+** (developed and tested on Python 3.13)
- **Node.js 20.19+ or 22.12+** (developed and tested on Node 26) with npm
- Internet access for live weather (Open-Meteo), map tiles (OpenStreetMap), driving routes (OSRM demo server), route place search (OSM Nominatim via the backend) optional location-bar place search, and Feature 4 river discharge / coastal context (Open-Meteo Flood and Marine APIs); the app degrades to labelled fallback estimates / built-in presets / quick-location chips / honest unavailable or inland states when offline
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

- No new Python packages are required for Phase 4, the final polish, email verification or Feature 4 — the new endpoints use FastAPI, SQLAlchemy and the standard library only (`urllib.request` for Nominatim, the Resend HTTPS call and the Feature 4 Open-Meteo Flood / Marine calls, `smtplib` for SMTP), and no new npm packages are needed on the frontend either.
- The seed command creates the two local demo accounts **and** the sample data: **18 shelters** (9 Patna, 3 Bhagalpur, 3 New Delhi, 3 Mumbai), 10 flood reports (kept in the database for backward compatibility but hidden from the community report feed, dashboard, local map and route hazards), **18 timeline events** and **5 simulated sample alerts** (2 high, 2 moderate, 1 low), all labelled `sample_prototype`. Every sample shelter address ends with "(sample location)". Every sample alert title starts with "Sample alert:" and the alert bodies say it is a demo alert, not a real warning. Seeding is safe to run repeatedly; existing rows and accounts are never overwritten, except that the illustrative `updated_at` timestamps of existing `sample_prototype` shelters are refreshed to minutes ago so demo entries stay fresh (their saved status and capacity values are kept). Timeline events and alerts are matched by their sample titles. Seeded sample timeline rows stay in the database for backward compatibility but are hidden from the live `/api/timeline` response. **Upgrading an existing database:** re-running the seed adds the 9 new Bhagalpur / New Delhi / Mumbai sample shelters (matched by name) without touching earlier rows. It also creates `backend\jalsanket.db` on first run if needed.
- **Upgrading an existing Phase 3 database:** `init_db()` (called by the seed script and at backend startup) creates the new Phase 4 tables (`alerts`, `alert_dispatches`, `circle_members`, `user_safety_status`, `help_requests`, and `live_alert_dispatches` for live-alert dispatch previews); existing rows are untouched. Run `python -m app.utils.seed` after upgrading to add the 5 sample alerts (and the Phase 3 sample timeline events if you are coming from Phase 2, whose `flood_reports` table is rebuilt automatically to add `photo_url` and the `blocked_route` category). Live alerts themselves are fetched on demand and need no migration or seeding.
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
- When you create a new account on `/signup`, it starts **unverified**: you stay on the signup page with a *"Check your email for a 6-digit code"* panel, a 6-digit code input, a **Verify email** button, a **Request a new code** button and a 60-second cooldown. With a configured provider the code arrives by email; with no email provider configured (the default), the panel says so plainly and no code is shown or logged. Codes are one-time secrets and are never sent back by the API. If the account is still unverified, submitting `/signup` again with the same email resumes the pending sign-up instead of showing "email already in use": pending details are refreshed, a fresh code is sent, and the OTP screen shows a clear EN/HI "resumed sign-up" notice. Only already-verified emails are rejected with `409`.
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

# Feature 4: clean public weather endpoints — current conditions + 7-day daily forecast / hourly + elevation (no token)
$current = Invoke-RestMethod -Uri 'http://localhost:8000/api/weather/current?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar'
$current | Select-Object data_source, is_live, elevation_m, fetched_at
$current.current | Select-Object temperature_c, humidity_pct, precipitation_mm, wind_speed_kmh, condition_label
$forecast = Invoke-RestMethod -Uri 'http://localhost:8000/api/weather/forecast?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar'
$forecast | Select-Object data_source, is_live, fetched_at
$forecast.rainfall
$forecast.daily | Select-Object date, condition_label, temperature_max_c, temperature_min_c, precipitation_mm, precipitation_probability_pct

# Feature 4: modelled river discharge (Open-Meteo Flood API; 15-min cache) — modelled, not an official gauge reading
$river = Invoke-RestMethod -Uri 'http://localhost:8000/api/water/river?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar'
$river | Select-Object data_source, is_live, peak_discharge_m3s, peak_date, elevation_m, fetched_at
$river.today
$river.daily | Select-Object date, river_discharge_m3s
$river.note

# Feature 4: coastal / sea-level context — Patna is inland (no sea-level numbers, ~501 km from the coast)
$inland = Invoke-RestMethod -Uri 'http://localhost:8000/api/water/coastal?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar'
$inland | Select-Object data_source, status, is_live, sea_level_applicable, distance_to_coast_km, sea_level_height_msl_m, wave_height_m, note

# Feature 4: Mumbai is coastal — modelled sea level + wave context from the Open-Meteo Marine API (30-min cache)
$coast = Invoke-RestMethod -Uri 'http://localhost:8000/api/water/coastal?lat=19.076&lng=72.8777&area_name=Mumbai,%20Maharashtra'
$coast | Select-Object data_source, status, is_live, distance_to_coast_km, sea_level_height_msl_m, wave_height_m, wave_period_s, wave_direction_deg, observed_at, note

# Feature 4: partial coordinates return a structured 422 incomplete_coordinates error
# (Invoke-RestMethod -Uri 'http://localhost:8000/api/water/river?lat=25.5941')

# Feature 1 district flood-risk map — public, no token; 16 major Bihar districts, live weather-derived prototype bands
$risk = Invoke-RestMethod -Uri 'http://localhost:8000/api/flood-risk/districts'
$risk | Select-Object data_source, live_count, total_count, cache_ttl_seconds
$risk.districts | Select-Object name, @{n='level';e={$_.risk.level}}, @{n='score';e={$_.risk.score}}, @{n='rain_last_24h_mm';e={$_.rainfall.last_24h_mm}}, is_live, data_source

# Protected data (sample shelters/reports; timeline combines live sources + real backend events)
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

# Live All-India alerts (NDMA SACHET, cached in-process; labelled Open-Meteo fallback if SACHET is unreachable)
$live = Invoke-RestMethod -Uri 'http://localhost:8000/api/alerts/live' -Headers $headers
$live | Select-Object data_source, source_name, fetched_at, is_live, is_fallback, count
$live.alerts | Select-Object -First 3 ref, severity, alert_type, area_name, alert_source, issued_at
(Invoke-RestMethod -Uri 'http://localhost:8000/api/alerts/live?severity=high&q=Bihar' -Headers $headers).count

# Save a simulated SMS dispatch preview for a live alert - nothing is sent (status is always "simulated")
$ref = $live.alerts[0].ref
$dispatch = Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/alerts/live/$ref/dispatch" -Headers $headers -ContentType 'application/json' -Body '{"channel":"sms","include_self":true,"include_circle":false}'
$dispatch | Select-Object status, alert_ref, recipient_count
$dispatch.preview_text

# Legacy Phase 4 sample feed (still available, no longer shown on /alerts), your circle and help requests (empty at baseline)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/alerts' -Headers $headers).Count
(Invoke-RestMethod -Uri 'http://localhost:8000/api/circle' -Headers $headers) | Select-Object member_count, max_members
(Invoke-RestMethod -Uri 'http://localhost:8000/api/help-requests' -Headers $headers).Count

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

# Feature 3: SOS / I'm Safe status (own safety status, last 5 check-ins, cooldowns, recipient preview — empty at baseline)
$sos = Invoke-RestMethod -Uri 'http://localhost:8000/api/sos/status' -Headers $headers
$sos | Select-Object safety_status, cooldown_seconds, safe_cooldown_seconds, email_configured
$sos.recipients | Select-Object role, name, email_masked

# Feature 3: Bihar relief-camp reference directory + published helplines (42 reference locations, 18 districts, 12 helplines)
$dir = Invoke-RestMethod -Uri 'http://localhost:8000/api/safety-directory?lat=25.5941&lng=85.1376' -Headers $headers
$dir | Select-Object count, total_count, data_label, is_official_list
$dir.camps | Select-Object -First 3 id, name, district, capacity, capacity_status, operational_status, distance_km
$dir.helplines | Select-Object id, name, number, dial, verified_public_number

# Feature 3: district filter (Patna -> 4 reference locations)
(Invoke-RestMethod -Uri 'http://localhost:8000/api/safety-directory?district=Patna' -Headers $headers).count

# Feature 3: send an Emergency SOS — saves a row in sos_events, updates your safety status and REALLY emails you + verified circle contacts when a provider is configured (60 s cooldown). Uncomment to use:
# Invoke-RestMethod -Method Post -Uri 'http://localhost:8000/api/sos/trigger' -Headers $headers -ContentType 'application/json' -Body '{"message":"Need help on terrace, water rising","lat":25.6123,"lng":85.1456}'
```

Then in the browser: log in as the demo user and try **Report** (submit a report with the default pin or a map click; add a photo), **Safe Routes** (Find routes; check the disclaimer and hazard flags), **Timeline** (filter by Alerts / Reports / Rainfall and search an area), plus the Phase 2 Dashboard, Flood Map and Shelters. Open **More → Alerts** to check the live NDMA SACHET feed (source name and last-updated time, Live / Cached / fallback labels), filter by severity pills and the location/keyword search (e.g. Patna or flood), and save simulated SMS / voice-call previews for any live alert, **More → Family Safety Circle** to check in and add a trusted member, **More → Help Requests** to save and track a request, and **More → Emergency Guide** to tap the `tel:` helplines and tick the checklists (then reload to see them persist). Switch the language to हिंदी on each page. For the final-polish features, switch the active location to **Bhagalpur**, **Delhi** or **Mumbai** and open **Shelters** (the list follows your location), then on **Safe Routes** type a village, town or city into Start or Destination and pick a suggestion (quick-location chips still work as shortcuts). For **Feature 1**, open **Flood Map → Bihar risk map** (or `/flood-risk`): check the colour-coded zones and pins for the 16 districts, click a zone/pin or a row in the district list to open its popup, press **Locate me** (allow or deny location to see both paths), and switch to हिंदी to confirm the map labels and popups translate. For **Feature 2**, open the Dashboard and check the **Active rainfall alerts** panel at the top: its current level, rainfall value, observed vs forecast 24 h numbers, basis sentence, source badge, checked time and prototype disclaimer; press **Re-check now** to force a live evaluation. Press **Test Alert** to send the clearly labelled simulated High (42 mm) email to your account and verified circle contacts and see the honest delivery status, masked recipients and cooldown countdown. On **Family Circle**, add a member with an optional email, use **Send verification email**, open the emailed `/verify-circle-email?token=…` link (or ask the contact to) and confirm the card flips to **Email verified**; then change the email and confirm verification resets. Switch to हिंदी on the Dashboard panel, the Family Circle email controls and the verification landing page. For **Feature 3**, open the **Emergency SOS & Safe Shelters** strip on the Dashboard (or the cross-link strip on **Family Circle**): check the quick-dial `tel:` buttons, press **Use my location** (allow or deny permission to see both paths), type an optional message, press **Emergency SOS** and review the confirmation dialog (Cancel focused first, Tab trap, Escape/backdrop to close, **Call 112** link, recipient preview and honest "nothing is dispatched" copy), then **Confirm SOS** to see the honest delivery result, the updated safety status (`Need help` on Family Circle too), the recent check-ins list and the 60-second cooldown that disables the action while keeping **Call 112** enabled. Press **I'm Safe** right after (separate 10-second cooldown) to see the status flip to `safe`. Scroll to the **Safe Shelter Finder** to filter by district (e.g. Patna → 4), tap **Use my location** for nearest-first distances, and check the **Helplines** cards: 11 callable numbers and the SDRF card shown without an invented number, directing you to 1070 or 112. With no email provider configured, the page and dialog say email delivery is not configured instead of faking a send. Switch to हिंदी on `/emergency`, the Dashboard strip and the Family Circle strip to confirm the modal, directory and helpline strings translate. For **Feature 4**, stay on **Patna** on the Dashboard: inside the **Live weather & rainfall** card (`#live-weather`) the **River discharge** card shows the modelled 7-day discharge (or an honest **Unavailable** state with **Retry**) and the **Coastal & sea level** card says **Inland — sea-level not applicable** with the approximate distance to the coast and the grid elevation when weather is live — no sea-level numbers. Switch the location to **Mumbai** to see a coastal **Live** card with modelled sea level, wave height, period, direction and observed time; switch to **Delhi** to see **Outside coastal coverage**. Open **Flood Map** (`/map`): the same compact water cards sit in a responsive two-column row under the map beside the reference gallery while the map still shows its 28 pins; **Bihar risk map** (`/flood-risk`) is unchanged (16 risk zones + 16 district pins, rainfall-only prototype disclaimer, no water cards). Stop the backend or block the Open-Meteo Flood/Marine hosts to see **Unavailable** states with Retry and no invented numbers. Switch to हिंदी (including at 390 px) to confirm the `water.*` labels translate.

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
| `FRONTEND_URL` | `http://localhost:5173` | Public frontend URL (used for Family Circle verification links `{FRONTEND_URL}/verify-circle-email?token=…`; account verification uses the 6-digit OTP on `/verify-email`) |
| `EMAIL_VERIFICATION_EXPIRE_MINUTES` | `10` (10 minutes) | Account email-verification OTP lifetime |
| `EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` | `60` | Minimum wait between resend emails for the same account |
| `EMAIL_OTP_MAX_ATTEMPTS` | `5` | Wrong 6-digit codes allowed per issued OTP before the account is locked out of that code and must request a new one (`429 too_many_attempts`) |
| `PASSWORD_RESET_EXPIRE_MINUTES` | `10` (10 minutes) | Password-reset 6-digit OTP lifetime |
| `PASSWORD_RESET_RESEND_COOLDOWN_SECONDS` | `60` | Minimum wait between password-reset emails for the same account (a silent resend inside this window still returns the generic success) |
| `PASSWORD_RESET_MAX_ATTEMPTS` | `5` | Wrong 6-digit password-reset codes allowed per issued code before even the correct code is refused (`429 too_many_attempts`) until a new code is requested |
| `RATE_LIMIT_FORGOT_PASSWORD_PER_MINUTE` | `5` | Per-client-IP limit for `POST /api/auth/forgot-password` (the UI shows the retry wait; the response does not reveal account state) |
| `RATE_LIMIT_RESET_PASSWORD_PER_MINUTE` | `10` | Per-client-IP limit for `POST /api/auth/reset-password` |
| `EMAIL_FROM_NAME` / `EMAIL_FROM_EMAIL` | `JalSanket` / `no-reply@jalsanket.example` | Sender shown in the From header. With Resend the sending domain must be verified; the shared `onboarding@resend.dev` sender only delivers to the Resend account owner's address (or Resend test addresses such as `delivered@resend.dev`) |
| `EMAIL_TIMEOUT_SECONDS` | `8` | Hard wall-clock deadline for one email send attempt (Resend HTTPS call or SMTP send); auth requests never wait longer than this |
| `EMAIL_CONNECT_TIMEOUT_SECONDS` | `4` | Socket connect / TLS-handshake timeout for the Resend or SMTP transport (a stalled connect fails fast) |
| `RESEND_API_KEY` / `RESEND_API_URL` | empty / `https://api.resend.com/emails` | Resend API key and endpoint |
| `SMTP_HOST` / `SMTP_PORT` | empty / `587` | SMTP relay host and port (e.g. `smtp.gmail.com`, `smtp-relay.brevo.com`, `smtp.eu.mailgun.org`, `email-smtp.<region>.amazonaws.com`) |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | empty | SMTP credentials (for Gmail use an App Password) |
| `SMTP_USE_TLS` / `SMTP_USE_SSL` | `true` / `false` | STARTTLS upgrade (true for port 587; set false for a plain local test server) / implicit TLS from the first byte (true for port 465; takes precedence) |
| `ALERT_ACTIVE_WINDOW_MINUTES` | `360` | **Feature 2.** How long an automatic High/Critical rainfall alert stays active without a fresh confirming live evaluation; stale rows are swept lazily and never returned |
| `ALERT_EMAIL_COOLDOWN_MINUTES` | `60` | **Feature 2.** Minimum gap between automatic High/Critical alert emails for the same user + area (prevents duplicate spam) |
| `ALERT_TEST_COOLDOWN_SECONDS` | `30` | **Feature 2.** Minimum gap between manual **Test Alert** emails for the same user (`429 test_alert_cooldown` with `retry_after_seconds`) |
| `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES` | `1440` (24 h) | **Feature 2.** Lifetime of a Family Circle contact's email-verification link (`/verify-circle-email?token=…`) |
| `SOS_COOLDOWN_SECONDS` | `60` | **Feature 3.** Minimum gap between two Emergency SOS check-ins for the same user (per-user duplicate-tap guard; `429 sos_cooldown` with `retry_after_seconds` + `Retry-After`). Set to `0` to disable |
| `SOS_SAFE_COOLDOWN_SECONDS` | `10` | **Feature 3.** Separate, shorter minimum gap between two **I'm Safe** check-ins for the same user (`429 safe_cooldown` with `retry_after_seconds` + `Retry-After`), so marking yourself safe right after an SOS works. Set to `0` to disable |
| `OPEN_METEO_FLOOD_URL` | `https://flood-api.open-meteo.com/v1/flood` | **Feature 4.** Open-Meteo Flood API endpoint (free, no key) for modelled daily river discharge |
| `OPEN_METEO_MARINE_URL` | `https://marine-api.open-meteo.com/v1/marine` | **Feature 4.** Open-Meteo Marine API endpoint (free, no key) for modelled sea level / waves, called only for points classified as coastal |
| `HYDROLOGY_TIMEOUT_SECONDS` | `8` | **Feature 4.** Upstream timeout for Flood and Marine requests before returning an honest `unavailable` response |
| `FLOOD_FORECAST_DAYS` | `7` | **Feature 4.** Number of modelled daily river-discharge days requested and returned |
| `RIVER_CACHE_TTL_SECONDS` | `900` (15 min) | **Feature 4.** In-process cache for live river discharge; unavailable river results are cached for `min(60, ttl)` seconds |
| `COASTAL_CACHE_TTL_SECONDS` | `1800` (30 min) | **Feature 4.** In-process cache for live coastal context; unavailable coastal results for coastal points are cached for `min(60, ttl)` seconds (inland / outside-coverage results follow `COASTAL_CACHE_TTL_SECONDS`) |
| `COAST_DISTANCE_THRESHOLD_KM` | `25` | **Feature 4.** A point inside the India bounding box is treated as coastal only within this many km of the reference coastline; otherwise it is inland and no sea-level or wave numbers are shown |
| `SACHET_ALERTS_URL` | `https://sachet.ndma.gov.in/cap_public_website/FetchAllAlertDetails` | **Live alerts.** Keyless public NDMA SACHET alert-list JSON endpoint |
| `SACHET_CAP_URL` | `https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile` | **Live alerts.** Base URL used to build each alert's `source_url` (`?identifier=<id>`) |
| `SACHET_FEED_URL` | `https://sachet.ndma.gov.in/CapFeed` | **Live alerts.** Public source page linked from the `/alerts` feed card |
| `SACHET_TIMEOUT_SECONDS` | `8` | **Live alerts.** Timeout for the SACHET request |
| `SACHET_CACHE_TTL_SECONDS` | `900` (15 min) | **Live alerts.** In-process cache for the parsed SACHET snapshot |
| `SACHET_MIN_REFRESH_SECONDS` | `60` | **Live alerts.** Minimum interval between forced upstream refreshes (`?refresh=true`) |
| `SACHET_STALE_MAX_AGE_SECONDS` | `21600` (6 h) | **Live alerts.** How long the last good SACHET snapshot may be reused (flagged `cache.stale: true`) when SACHET is unreachable, before falling back to Open-Meteo rainfall signals |

Generate a strong JWT secret with:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Seed passwords must be at least 8 characters and contain a letter and a number. Seeding is idempotent: existing accounts are never modified, so delete `jalsanket.db` (SQLite) and re-seed if you want to recreate the accounts after changing the seed variables.

**Enabling AI analysis:** set `AI_API_KEY` (plus `AI_API_BASE_URL` / `AI_MODEL` if not using OpenAI) in `backend\.env` and restart the backend. The AI card badge changes from *Rule-based* to *AI generated* (`source_label: "ai_generated"`). If the provider fails or returns invalid JSON, the response falls back to rule-based analysis (`source_label: "rule_based_fallback"`) so the card is never empty. Prototype risk levels and weather numbers never come from the AI model.

**Weather fallback:** if Open-Meteo is unreachable or returns an error, the overview is built from labelled fallback estimates (`data_source: "fallback_estimate"`, with `fallback_reason`). The dashboard and map show a **Fallback estimate** badge and an explanatory note, so fallback numbers are never presented as live observations. The public `GET /api/weather/live` endpoint and the dashboard's **Live weather & rainfall** card behave the same way: green **Live Data** only when `is_live` is true, amber **Fallback estimate** otherwise (with the `fallback_reason` shown), and fallback snapshots are cached for at most 60 seconds so recovery is quick. Official river water levels / gauge readings are still not connected; Feature 4 adds **modelled** river discharge and coastal context cards instead (see [Feature 4 — live weather endpoints, river discharge and coastal context](#feature-4--live-weather-endpoints-river-discharge-and-coastal-context)), which show **Unavailable** or **Inland** states instead of inventing a reading.

**Live weather cache:** `GET /api/weather/live` (and the overview, which shares the same in-process cache) keeps each coordinate's snapshot for `WEATHER_CACHE_TTL_SECONDS` (600 s = 10 minutes). Repeat calls inside that window return `cache.hit: true` and the same `fetched_at` without calling Open-Meteo again; the card/strip says *From the 10-minute cache* vs *Freshly fetched from Open-Meteo*. The **Reload live data** button re-requests the endpoint (it still respects the cache) and updates the timestamp.

**Feature 4 — water & coast fallback:** `GET /api/water/river` caches live Open-Meteo Flood results for `RIVER_CACHE_TTL_SECONDS` (900 s) and `GET /api/water/coastal` caches live coastal results for `COASTAL_CACHE_TTL_SECONDS` (1800 s), separate from the 10-minute weather cache; failed upstream calls are cached for at most 60 s so recovery is quick. When the Flood API is unreachable the river card shows an amber **Unavailable** badge and says no estimate is invented; when the Marine API is unreachable a coastal point shows **Unavailable** too. Inland points (classified by distance to the coarse India coastline reference against `COAST_DISTANCE_THRESHOLD_KM`) are **never** sent to the Marine API and always show **Inland — sea-level not applicable**; locations outside India show **Outside coastal coverage**. No discharge, water-level, sea-level or wave number is ever fabricated.

**Routing fallback:** if the OSRM demo server is unreachable, slow or returns no route, `/api/routes/find` returns `data_source: "fallback_estimate"` with a `fallback_reason` and a single straight-line alternative. The page shows a **Fallback estimate · straight-line** badge, says the value is not driving directions, and keeps the awareness note visible. The public OSRM demo server is shared infrastructure — fine for a prototype, not an SLA for production traffic.

**Place-search fallback (Safe Routes):** if Nominatim is unreachable, rate-limited or returns an unusable reply, `GET /api/routes/geocode` answers `503` and the route planner shows "Place search is unavailable right now. Pick a quick location, click the map, or try again." No suggestions are invented. Quick-location chips, map pin and current location keep working. The public Nominatim service is shared infrastructure — fine for a prototype, not an SLA for production traffic; set `NOMINATIM_USER_AGENT` to include a real contact before shared use.

### Email verification delivery

Email verification uses the app's own FastAPI backend — there is no Supabase, Firebase or third-party auth service. The backend generates a cryptographically random 6-digit code (`secrets.randbelow`), stores only a keyed HMAC-SHA256 hash bound to the account id in `email_verification_tokens.token_hash` (no schema change), and emails the code (bilingual plain-text + HTML, composed in the account's `preferred_language`; no links). Entering the code on the signup panel, the signed-in verification gate or `/verify-email` calls `POST /api/auth/verify-email-otp` with `{ email, otp }`. The code expires after 10 minutes, only the newest code for an account is valid (a resend invalidates the previous code and resets the attempt counter), each code is consumed on first successful use (replaying a used code is rejected and never mints a session), and 5 wrong guesses lock that code (`429 too_many_attempts`) until a new code is requested. The route is also rate-limited per client IP (`RATE_LIMIT_VERIFY_EMAIL_OTP_PER_MINUTE`, default 20/min). Legacy link tokens issued before the OTP switch verify once through `POST /api/auth/verify-email` and are deleted on use (replays return `400 invalid_token`). Unverified accounts cannot log in with their password: `POST /api/auth/login` answers `403 email_not_verified` without a token, emails a fresh code when the cooldown allows it, and the UI sends the person to `/verify-email` to finish verification.

**Inbox placement:** SMTP messages are built with explicit RFC 5322 `Date` and `Message-ID` headers plus `Auto-Submitted: auto-generated`, and the OTP HTML part is a small, plain, personal-looking layout (no table wrapper, background colours, uppercase promo labels or heavy inline CSS). The earlier marketing-style template and absent `Date`/`Message-ID` made Gmail classify OTP mail as bulk/promotional, so it did not reach the Primary inbox even though SMTP accepted it.

**The default (no keys in `backend\.env`) is honest, not fake:** no email is sent, new accounts stay unverified, the pending panel shows *"Email delivery isn't configured on this server yet"*, and `POST /api/auth/resend-verification` answers `503 {"code": "email_delivery_not_configured"}`. The startup log only warns that email delivery is not configured. Verification codes are one-time secrets: the raw code is never logged (in any environment) and never returned in an API response — it exists only inside the delivered email, and the database stores only its keyed hash.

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

With `EMAIL_PROVIDER=auto` (the default) you can omit that line: Resend is picked when `RESEND_API_KEY` is set, otherwise SMTP when `SMTP_HOST` is set. Optional tuning: `EMAIL_VERIFICATION_EXPIRE_MINUTES` (default 10 = 10 minutes), `EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` (default 60), `EMAIL_OTP_MAX_ATTEMPTS` (default 5), `EMAIL_TIMEOUT_SECONDS` (default 8, hard wall-clock deadline for one send), `EMAIL_CONNECT_TIMEOUT_SECONDS` (default 4, connect/TLS-handshake timeout). A slow or unreachable provider is abandoned at the deadline so sign-up and resend stay responsive; register still succeeds and the undelivered OTP is revoked. The verification email states the expiry dynamically ("This code expires in 10 minutes." / "यह कोड 10 मिनट में समाप्त हो जाएगा।"), and the pending-verification panel tells the user the code expires in 10 minutes. The startup log states which provider is active (`Email delivery is configured via resend.` / `... via smtp.`), each successful send logs `Email delivered via <provider> to <recipient>.` (recipient and provider only — never the code), and transport failures log the provider error class/code or kind (`timeout`, `unreachable`, `rejected`, `delivery`) without the message body. If a provider is configured but the send fails (bad key, unverified sender, timeout, relay down), the register response reports `verification_email_sent: false` and the OTP is revoked so the 60-second cooldown is not consumed; resend answers `502 {"code": "email_delivery_failed"}`.

No new Python packages are needed for either transport (`urllib.request` / `smtplib` from the standard library).

### Password reset delivery

Password reset reuses the same Resend/SMTP transport, sender and timeout settings. `POST /api/auth/forgot-password` accepts `{ "email": "…", "preferred_language"?: "en" | "hi" }` and generates a cryptographically random 6-digit code (`secrets.randbelow`, leading zeros kept) only when the email belongs to an existing account, that account's 60-second reset cooldown has elapsed, and email delivery is configured. The raw code is placed only in the bilingual plain-text + HTML email (subject "Your JalSanket password reset code" / "आपका JalSanket पासवर्ड रीसेट कोड", composed in the request language or the account's `preferred_language`; no links) and only its keyed HMAC-SHA256 hash bound to the account id is stored in `password_reset_tokens`. Issuing a new code replaces any earlier reset code for that account and clears the wrong-guess counter. A code expires after `PASSWORD_RESET_EXPIRE_MINUTES` (10), is deleted as soon as it is used, and 5 wrong guesses (`PASSWORD_RESET_MAX_ATTEMPTS`) lock that code — even the correct code is refused with `429 too_many_attempts` until a new code is requested. A failed or undelivered send revokes the code immediately so the cooldown is not consumed. The actual email delivery is queued as a FastAPI background task after the generic response is prepared, so a known address does not respond noticeably slower than an unknown one (no timing clue either).

**No account enumeration:** the HTTP response to `forgot-password` is always `200 {"message": "If an account exists for that email, we’ve sent a 6-digit password reset code. Check your inbox and spam folder.", "resend_after_seconds": 60}`, whether the email is unknown, known, cooling down, not deliverable or no provider is configured. Resends inside the 60-second cooldown (and requests while no provider is configured) are silently dropped while still returning that same response; the UI's countdown is driven by the constant `resend_after_seconds`, not by account state. The two reset routes are also rate-limited per client IP (`RATE_LIMIT_FORGOT_PASSWORD_PER_MINUTE` default 5, `RATE_LIMIT_RESET_PASSWORD_PER_MINUTE` default 10).

`POST /api/auth/reset-password` accepts `{ "email", "otp", "new_password" }`, applies the sign-up password rules (8+ characters, at least one letter and one number, at most 72 UTF-8 bytes), sets the new password hash, deletes every outstanding reset code **and pending email-verification code** for the account, and increments `users.token_version`. Every JWT embeds the account's token version (`ver` claim, defaulting to 0 for tokens issued before this column existed), and `get_current_user` rejects any token whose `ver` does not match the user's current `token_version`; a successful reset therefore signs out every older session for that account (other accounts are unaffected) while the new password logs in with a fresh valid token. Unverified accounts may use the reset flow too; resetting a password does **not** mark an email verified. Unknown accounts get the same `400 {"code": "invalid_otp"}` as wrong codes, expired codes return `400 {"code": "otp_expired"}`, locked codes return `429 {"code": "too_many_attempts"}` with `Retry-After`, and raw codes are never returned, logged or stored. The `/forgot-password` page keeps `/login` linked throughout and returns to it after success; signing in with the old password stops working and the new password works immediately.

### Feature 2 — alert engine, alerts email and Family Circle verification

Feature 2 reuses the same email transport, sender (`EMAIL_FROM_NAME` / `EMAIL_FROM_EMAIL`), `FRONTEND_URL` and `EMAIL_TIMEOUT_SECONDS` settings described above. No extra keys are required for the alert engine itself; the live evaluation calls Open-Meteo through the existing weather service (10-minute cache, timeout and labelled fallback).

- **Thresholds (24 h rainfall):** **Low** `< 15 mm`, **Moderate** `15–<35 mm`, **High** `35–60 mm`, **Critical** `> 60 mm`. The evaluated value is the larger of observed last-24 h and forecast next-24 h rainfall and is recorded as `rainfall_basis: "last_24h"` or `"next_24h"`. Automatic alerts are created only at **High (Orange)** or **Critical (Red)**.
- **Live-only:** only `data_source: "live_open_meteo"` can create, refresh, escalate or resolve an alert. When Open-Meteo is unreachable the response is a labelled `fallback_estimate` with `auto_alert_eligible: false`; alerts are left untouched, no email is sent, and the Dashboard panel shows a fallback state without an alert level.
- **Dedupe, refresh and expiry:** one active row per user + coordinate key (`lat,lng` rounded to 3 decimals) in `rainfall_alerts`. A confirming live check refreshes `updated_at` / `expires_at`; escalation (High → Critical) updates level and rainfall; a drop below High resolves the row; rows older than `ALERT_ACTIVE_WINDOW_MINUTES` expire and are swept lazily. The Feature 2 tables are separate from the Phase 4 sample `alerts` feed and dispatch previews.
- **Alert emails:** on a new High/Critical alert or an escalation, an email is sent to the account holder plus every Family Circle member whose email is **verified**. Each delivery attempt is logged in `alert_notifications` with per-recipient status, masked addresses only and cooldown bookkeeping. Automatic emails are rate-limited per user + area by `ALERT_EMAIL_COOLDOWN_MINUTES`, and a same-level refresh does **not** re-send (`email_skipped_reason: "not_required"`); a cooldown block records `email_skipped_reason: "cooldown"`. Delivery is reported honestly as `sent` / `partial` / `failed` / `unconfigured` (nothing is faked when no email provider is configured).
- **Test Alert:** `POST /api/alert-engine/test` sends a clearly labelled **simulated High (42 mm)** email to you and your verified circle contacts so you can check the full flow at any time. It never calls Open-Meteo, never creates or changes a real alert, and is rate-limited per user by `ALERT_TEST_COOLDOWN_SECONDS` (`429 {"code": "test_alert_cooldown", "retry_after_seconds": n}` + `Retry-After`). The Dashboard shows the delivery status, provider, masked recipients and a cooldown countdown; the simulated email is clearly marked as a test in both English and हिंदी.
- **Family Circle email verification:** a member's optional email starts unverified. `POST /api/circle/members/{id}/email/send` emails a one-time link `{FRONTEND_URL}/verify-circle-email?token=…` (raw 256-bit token never returned by the API; only its SHA-256 hash is stored, valid `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES`). Sending is rate-limited to one email per member per 60 seconds (`429 resend_cooldown` + `Retry-After`). Opening the link calls the public `POST /api/circle/verify-email`; re-opening a link that already verified the address is idempotent (`already_verified: true`). Changing or removing the member's email resets verification; a `PATCH` that repeats the unchanged email does not. Failed sends clear the pending token and cooldown so the owner can retry immediately.
- **Prototype honesty:** every alert and email says the indicator is a transparent rainfall-threshold prototype, **not** an official government flood warning, and in a real emergency to call **112**.

### Feature 3 — Emergency SOS, "I'm Safe" and the safety directory

Feature 3 reuses the same email transport, sender (`EMAIL_FROM_NAME` / `EMAIL_FROM_EMAIL`), `FRONTEND_URL` and `EMAIL_TIMEOUT_SECONDS` settings as Feature 2; no new provider keys are needed. When no provider is configured, check-ins are still saved and the delivery status is honestly `unconfigured` (nothing is sent or faked).

- **Cooldowns:** `SOS_COOLDOWN_SECONDS` (default 60) guards Emergency SOS against accidental duplicate taps and `SOS_SAFE_COOLDOWN_SECONDS` (default 10) guards **I'm Safe**; they are separate per-user windows, so sending "I'm Safe" right after an SOS works. Set either to `0` to disable that cooldown. A blocked request answers `429 {"detail": {"code": "sos_cooldown" | "safe_cooldown", "message": "…", "retry_after_seconds": n}}` with a `Retry-After` header. Cooldowns never hide the **Call 112** link in the UI.
- **Storage:** one `sos_events` row per check-in (event type, optional cleaned message ≤ 300 chars, optional lat/lng pair, `location_status` `captured` | `unavailable`, delivery `email_status`, provider, sent/failed/total counts, masked-recipient JSON, optional `email_error`, timestamp). Database check constraints enforce the enums, the coordinate pair/range and recipient counts. SOS sets the user's existing `user_safety_status` row to `need_help`; I'm Safe sets it to `safe`. The Feature 2 `rainfall_alerts` / `alert_notifications` tables and the Phase 4 `alerts` table are not touched.
- **Recipients + emails:** the account holder plus every Family Circle member whose optional email is **verified** (the same recipient selection as Feature 2 alerts), deduplicated. Each recipient gets one bilingual plain-text + HTML email in the account holder's language: subject `[JalSanket] SOS alert from {name}` or `[JalSanket] {name} marked themselves safe`, with the check-in time (UTC), the message when supplied, the coordinates + a Google Maps link when captured (or an explicit "location unavailable" line), a "not an official dispatch — JalSanket has not contacted police, NDRF, ambulances or any emergency responder; call 112 if life is in danger" banner for SOS, and recipient-appropriate wording for the account holder vs circle contacts. Raw email addresses are never returned by the API; recipients are masked (`m***@example.com`).
- **Delivery honesty:** delivery is reported per recipient; overall status is `sent` (all recipients accepted by the provider), `partial` (some accepted, some failed), `failed` (none accepted or an unexpected error) or `unconfigured` (no email provider configured; nothing sent). The outcome is stored on the `sos_events` row, so it survives reloads. Provider error details are kept generic in stored `email_error` and the UI never displays raw backend messages.
- **Directory data:** the 42 reference locations and 12 helplines are static data in `backend/app/services/safety_directory.py`, not database rows and not a live feed. Capacity is `null` with `capacity_status: "not_published"` for every row and operational status is `not_verified` for every row; `data_label` is `reference_directory` and `is_official_list` is always `false`.

### Feature 4 — live weather endpoints, river discharge and coastal context

Feature 4 reuses the existing Open-Meteo weather cache and adds two keyless Open-Meteo model APIs; no new keys, Python packages or npm packages are needed.

- **Audit summary (before changes):** already live/connected — Open-Meteo weather/rainfall (`/api/weather/overview`, `/api/weather/live`), `/map` markers (user + 18 sample shelters + 9 active reports = 28 `.js-pin`), `/flood-risk` 16 district zones/pins from `/api/flood-risk/districts`, `/shelters`, Safe Routes (OSRM + Nominatim) and the email transport. Fallback/sample — weather fallback estimates, flood-risk prototype scores, sample shelters/reports/alerts/timeline. Missing/placeholder — the dashboard river-gauge row was a static **Not connected** label and there was no river-discharge, coastal or sea-level feed.
- **Weather endpoints:** `GET /api/weather/current` (current conditions + `elevation_m`) and `GET /api/weather/forecast` (24 h rainfall summary, hourly points and up to 7 `daily` days) wrap the same cached snapshot as `/api/weather/live` and accept the same optional `lat`/`lng`/`area_name` (no coordinates = default **Bhagalpur / Ganga riverside ward**; a one-sided coordinate pair → `422 incomplete_coordinates`). The Open-Meteo request now also asks for daily forecast variables and returns `elevation_m`; fallback snapshots carry 7 clearly labelled fallback daily points and `elevation_m: null`. `/api/weather/live` gains `daily` and `elevation_m` additively.
- **River discharge (`GET /api/water/river`):** modelled daily discharge (m³/s) from the Open-Meteo Flood API for the nearest grid cell plus `today`, `daily`, `peak_discharge_m3s` / `peak_date`, `elevation_m`; cached 15 min; `data_source: "live_open_meteo_flood"` when live or `"unavailable"` with no numeric values on failure. Always labelled **modelled, not an official gauge reading, water-level measurement or flood warning**.
- **Coastal / sea level (`GET /api/water/coastal`):** for coastal points only, modelled sea level (`sea_level_height_msl_m`), wave height, period, direction and observation time from the Open-Meteo Marine API; cached 30 min; `data_source: "live_open_meteo_marine"` or `"unavailable"` (no numbers). Inland classification uses a coarse ~76-point India coastline polyline and an equirectangular point-to-segment distance against `COAST_DISTANCE_THRESHOLD_KM` (25 km default) inside an India bounding box (lat 6–38, lng 67–98): points within the threshold are `coastal`; points inside the box farther away are `inland` (`data_source: "not_applicable_inland"`, `sea_level_applicable: false`, `distance_to_coast_km` set, no sea-level or wave numbers, Marine API never called); points outside the box are `outside_coverage`. Reference distances: Patna ≈ 501 km, Bhagalpur ≈ 395 km, Delhi ≈ 955 km, Mumbai ≈ 1 km, Chennai ≈ 0.2 km, Kochi ≈ 5.6 km, Puri ≈ 2.3 km. Always labelled **not an official coastal or tsunami warning**.
- **Outage behaviour:** when the Flood or Marine upstream is unreachable the response is `200` with `data_source: "unavailable"`, `is_live: false`, null numeric fields and a `fallback_reason`; the UI shows **Unavailable** + **Retry** and invents nothing.
- **Scope:** `/api/flood-risk/districts` remains a rainfall/weather-only prototype and does not consume river or coastal data; `/map`'s 28 pins and layer set are unchanged (the water cards and reference gallery are in a two-column row below the map on `/map`); `/flood-risk` is untouched.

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

4. **Row-Level Security (defence in depth):** apply `backend/migrations/postgres_rls.sql` with the owner role. It enables RLS and owner-only policies on per-user tables and read-only policies on shared reference content. Read the header first: run the API under a non-owner role (`NOBYPASSRLS`) and set `app.current_user_id` per transaction, otherwise PostgreSQL's owner bypass makes the policies a no-op. SQLite has no RLS; there the API's server-side ownership filters are the control.

### Security, rate limits and tests

- **Passwords:** `argon2id` via `argon2-cffi` (`time_cost=3`, `memory_cost=64 MiB`, `parallelism=4`, 32-byte hash, 16-byte salt). Legacy bcrypt hashes verify once and are re-hashed to argon2id on the next successful login. Unknown-email logins still perform one dummy argon2 verify to equalise timing. Hashes are never returned by any API response.
- **Rate limiting:** in-process sliding-window middleware (`backend/app/services/rate_limit.py`) throttles auth, password reset/forgot-password, verification/resend, Family Circle email, SOS, routing, photo uploads, AI analysis and general read/write traffic per client IP (write routes additionally per bearer-token hash). Exceeded limits return `429` with `Retry-After` and `{"detail": {"code": "rate_limited", "message": "...", "retry_after_seconds": n}}`. Tune or disable via the `RATE_LIMIT_*` variables in `backend/.env.example`; for multi-process deployments back the limiter with a shared store such as Redis.
- **AI helper:** user/external fields are cleaned and length-capped before being sent as a separate untrusted-data JSON message (never merged into the trusted system prompt). Model output is HTML/URL/phone stripped, length-capped and rejected in favour of the deterministic rule-based fallback if it contains injection chatter or claims an official warning. All database access uses SQLAlchemy ORM bindings.
- **Tests:** `backend/tests/` uses `pytest` against an isolated temporary SQLite database with email delivery stubbed/disabled (the live `backend/jalsanket.db` and `.env` are never touched). Run from `backend/` with `.\.venv\Scripts\python.exe -m pytest -q`.

### Frontend — `frontend\.env` (optional)

| Variable | Default | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:8000` | Backend base URL, no trailing slash and no `/api` suffix. Report photos are resolved against this origin (`/uploads/...`) |

Copy `frontend\.env.example` to `frontend\.env` to change these; restart `npm run dev` after editing. Map tiles are loaded directly from OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) by the browser, so no tile key is needed.

---

## Routes

| Path | Access | What it shows in Phase 4 |
| --- | --- | --- |
| `/` | Public | Landing page: animated hero, sample zone preview card, **live weather strip** (`#live-weather-strip`, default Bhagalpur / Ganga riverside ward via public `/api/weather/live`, tagged **Live Data** with timestamp and Open-Meteo attribution), How It Works (all 4 steps live), **6 live feature cards** (Hyperlocal Risk, Live Flood Map & Safe Routes, Citizen Reporting, Family Safety Circle, Multi-Channel Alerts, Help Requests) with Phase badges, CTA |
| `/about` | Public | Vision, data-honesty principle, honest Phase 4 status (10 "Available now" items, 2 "Coming in next phases" items), Team NextGen Innovators |
| `/login`, `/signup` | Public (guests) | Working auth forms. Signed-in **verified** users are redirected to their home; an unverified signed-in account stays on `/signup` (verification-pending panel) or `/login` so it can finish verifying or switch accounts. New sign-ups see *"Check your email for a 6-digit code"*, a 6-digit OTP input with **Verify email**, a **Request a new code** button and a 60-second cooldown. Re-submitting the form for an existing **unverified** email resumes that pending sign-up with fresh details + a new code and a bilingual notice; only verified emails show "email already in use" |
| `/forgot-password` | Public | Two-step password reset: (1) enter the account email and **Send 6-digit code**; (2) enter the emailed 6-digit code, **New password** and **Confirm password**, then **Reset password**, with **Resend 6-digit code** and a 60-second m:ss countdown. Clear EN/हिंदी validation and server errors (incorrect/expired code, too many attempts, rate limit, network, generic), a **Use a different email** action and links back to `/login`. Always shows the same generic "if an account exists…" confirmation after step 1, never reveals whether an email is registered, clears any local session after a successful reset and guides the user to `/login` with the email prefilled. Stays reachable for signed-in users |
| `/verify-email` | Public | 6-digit OTP screen. Signed-in unverified users enter the emailed code (resend with 60-second countdown); signed-out visitors enter their account email plus the code. A correct code applies the fresh session and offers **Go to dashboard** (or **Go to login** for guests). Incorrect, expired, already-used, locked or rate-limited attempts show clear bilingual errors with a way forward. Legacy `/verify-email?token=…` links from older emails are still verified through the legacy endpoint and unlock any waiting tab on focus |
| `/verify-circle-email?token=…` | Public | **Feature 2:** landing page for a Family Circle member's emailed verification link. Calls `POST /api/circle/verify-email` and shows verifying → success (**Thank you, {name}**, with **Go to Family Circle** when signed in or **Go to login** for guests) → already-verified (re-opened link) → error (missing/invalid/expired token, network, generic). Stays reachable for signed-in users; never renders the raw token; fully EN/हिंदी |
| `/logout` | Public helper | Clears the session and returns to `/` (used by the Log out buttons) |
| `/dashboard` | Verified user | **Feature 2 `Active rainfall alerts` panel (`#active-alerts`, above `#weather-overview`):** checked area, live level (Low/Moderate/High/Critical), evaluated 24 h rainfall (observed vs forecast + basis), Live/Fallback badge, checked timestamp, active alert cards (level, rainfall, triggered/updated/expires, last email status), safety tips, **Re-check now**, and a simulated **Test Alert** button with honest delivery status + cooldown. Carries the later sections unchanged: location bar + weather overview, metric cards (Temperature and Rain carry a **Live Data** badge), **Live weather & rainfall card** (`#live-weather`; hosts the Feature 4 **River discharge** + **Coastal & sea level** cards in place of the old static *Not connected* river row), rainfall chart, AI analysis card, prototype risk breakdown, map preview, nearest shelters, recent reports, **Feature 3 emergency entry strip** (`data-role="emergency-entry"`, above the module grid) and 10 module cards (9 live + Profile planned) |
| `/map` | Verified user | Interactive Leaflet local flood map with your location, shelters and reports (sample + community), layer toggles, legend, popups, conditions sidebar plus a compact **River discharge & coastal context** card and **Flood map reference gallery** side-by-side in a responsive two-column grid under the map (Feature 4); supports `?focus=shelter&id=` and `?focus=report&id=` and keeps its 28 `.js-pin` markers. A **Local map / Bihar risk map** tab switcher links to `/flood-risk` (the local map's pins and layers are unchanged) |
| `/flood-risk` | Verified user | **Feature 1:** interactive flood-risk map for **16 major Bihar districts** — colour-coded Green / Yellow / Orange / Red risk zones + district pins derived from live Open-Meteo weather, district popups (risk, rainfall last/next 24 h, peak hourly, conditions, temperature, last updated, Prototype badge, Fallback chip when not live), live/partly-live/fallback source badge, risk-level legend with live counts, risk-sorted district list, **Locate me** GPS pin with graceful fallbacks, prototype disclaimer, Open-Meteo attribution, EN/हिंदी, responsive from 320 px. Feature 4 leaves this view unchanged (no water cards; 16 `.js-risk-zone` + 16 `.js-pin--district`) |
| `/shelters` | Verified user (admins get quick update) | Location-aware shelter locator: lists shelters within 100 km of your active location (nearest 6 with an amber notice when none are that close), operational → full → standby then nearest, with search, status filter (All / Operational / Full / Standby), radius chip, capacity when listed, badges, live relative timestamp, manual Refresh button, View on map and Directions; supports `?focus=<id>`. Administrators additionally see **Update status** on every card, opening an EN/HI dialog to save status/capacity/available spaces live via `PATCH /api/shelters/{id}` |
| `/report` | Verified user | Photo-capable community flood report form (map pin picker + current location), Unverified notice, and **My submitted reports** with Unverified / Verified / Rejected badges |
| `/routes` (alias `/safe-routes`) | Verified user | Safe-route awareness: start/destination free-text search with OSM Nominatim autocomplete plus quick-location chips, map pin and current location; live Open-Meteo weather and rain now for both selected points; route alternatives from OSRM with distance/duration, nearby reported hazards flagged on the map, a clean **0 nearby hazard reports** clear-route status, a single concise awareness note and labelled fallback |
| `/timeline` | Verified user | Newest-first live timeline merging NDMA SACHET alerts, Open-Meteo rainfall/weather updates and real backend events (reports, risk changes, admin updates) with filter pills, area search, source/timestamp badges and a concise safety note; seeded sample rows are hidden |
| `/alerts` | Verified user | **Live All-India alerts** from NDMA SACHET (source + last-updated timestamp, cached, labelled Open-Meteo rainfall fallback or honest unavailable state), severity pills and location/keyword search, a simulated SMS / voice-call dispatch preview panel for live alerts, and saved preview history (nothing is sent; recipients masked) |
| `/family` | Verified user | **Phase 4 + Feature 2:** Family Safety Circle — your self check-in, trusted members (add / edit / status / remove), self-reported statuses with timestamps and notes; optional member email with masked display, verified / pending / unverified badge, **Send verification email** button + cooldown and honest send feedback (verified contacts receive High/Critical rainfall alert emails); **Feature 3** adds a cross-link strip (`data-role="emergency-entry-family"`) to `/emergency` after the honest privacy note |
| `/assistance` | Verified user | **Phase 4:** Help Requests — structured request form, your requests with status filter, Mark resolved / Cancel / Reopen, `tel:112` / `tel:108` links and the "not sent to responders" note |
| `/guide` | Verified user | **Phase 4:** Emergency Guide — 7 published Indian helplines with `tel:` links, before/during/after steps, device-only checklists in `localStorage`, disclaimers |
| `/emergency` | Verified user | **Feature 3:** Emergency SOS & Safe Shelter Finder — quick-dial `tel:` strip (112 / 108 / 1070 / 100 / 101); Emergency SOS with an accessible confirmation modal (Cancel focused, focus trap, Escape/backdrop close, Call 112, recipient preview, optional message ≤ 300 + optional GPS), direct **I'm Safe** check-in, honest email delivery result (`sent` / `partial` / `failed` / `unconfigured`), duplicate-tap cooldowns with countdowns (Call 112 stays enabled), recent-5 check-in history; **Safe Shelter Finder** with 42 reference locations across 18 Bihar districts (not an official list), district filter, distance + nearest-first from the active location, honest capacity/operational labels and Google Maps links; 12 published helplines with 11 `tel:` links and the SDRF card without an invented number |
| `/profile` | Verified user | Labelled **Planned** placeholder page describing what the module will do |
| `/admin` | **Admin only** | Admin console with status cards, live **User & role management** (search registered accounts by email, promote to admin / demote to user with EN/HI feedback; the panel cannot change your own role), moderation panel preview, empty activity list (no review actions yet) |
| anything else | Public | 404 page with links home / to the dashboard |

Guests visiting a protected URL are redirected to `/login` and returned to the intended page after logging in. A **logged-in but unverified** user visiting any protected URL (or `/admin`) sees the verification prompt — *"Check your email for a 6-digit code"*, the 6-digit OTP form, a Request a new code button + 60-second cooldown, a language switcher and Log out — in place of the module, while the URL they wanted stays in the address bar and unlocks as soon as verification completes. A signed-in non-admin visiting `/admin` is redirected to `/dashboard`.

The signed-in navbar shows **Dashboard, Flood Map, Shelters, Report, Safe Routes, Timeline** as direct links on desktop, plus a **More** dropdown with **Alerts, Family Safety Circle, Help Requests, Emergency Guide** and **Profile** (marked Planned). The dropdown closes on Escape, outside click or navigation. The mobile drawer lists all live modules plus the planned Profile item (11 links, with a group label). Compact sizing keeps all desktop controls plus Admin, the language switcher and Log out fitting at 1024px; at narrower desktop widths Log out becomes an icon button with an accessible label. The navbar renders as a floating frosted-glass bar inset from the viewport edges (a 56 px bar inside the 72 px header) with an emerald-tinted active pill plus a short bottom indicator, highlights the active row inside the More dropdown and the mobile drawer (which opens as a rounded floating sheet), gives the dropdown a labelled header, and keeps every header control at a 44 px minimum touch target with visible focus rings.

---

## API reference

Base URL: `http://localhost:8000`. Interactive docs: `/docs` (OpenAPI JSON at `/openapi.json`). All endpoints except health, register, login, forgot-password, reset-password, verify-email-otp, legacy verify-email and the public weather / water / district flood-risk / circle-verify-email endpoints (`/api/weather/live`, `/api/weather/current`, `/api/weather/forecast`, `/api/water/river`, `/api/water/coastal`, `/api/flood-risk/districts`, `/api/circle/verify-email`) require a Bearer JWT. Every endpoint except the `/api/auth/*` ones, those public endpoints (and the static `/uploads`) additionally requires the token's account to have a **verified email**; an unverified account receives `403 {"detail": {"code": "email_not_verified", "message": "Please verify your email address before using this feature."}}`.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | — | Service info |
| `GET` | `/api/health` | — | Health check (`version: 0.4.0`) |
| `POST` | `/api/auth/register` | — | Create a `user` account and receive a token. `201` for a new email. If the email belongs to an existing **unverified** account, resumes that pending sign-up (`200`): refreshes name/phone/password/preferred_language, invalidates older codes and emails a fresh OTP; the response carries `pending_registration_resumed: true`. The response also carries `verification_required`, `email_delivery_configured`, `verification_email_sent` and `resend_after_seconds` (60). `409` "An account with this email already exists." only for an already-**verified** email, `422` on invalid input. Never returns the raw verification code or token |
| `POST` | `/api/auth/login` | - | Email + password login. `401` on bad credentials. Unverified accounts are **not logged in**: the response is `403 {"detail": {"code": "email_not_verified", "verification_required": true, ...}}` with no access token; when the resend cooldown allows it, a fresh 6-digit code is emailed and `verification_email_sent` is `true` (otherwise `resend_after_seconds` reports the remaining cooldown). The UI routes to `/verify-email` to enter the code. Only verified accounts receive a JWT, carrying the account's current `token_version` (`ver` claim) |
| `POST` | `/api/auth/forgot-password` | — | Body `{ email, preferred_language? }`. Always returns `200 {"message": "If an account exists for that email, we’ve sent a 6-digit password reset code. Check your inbox and spam folder.", "resend_after_seconds": 60}` — unknown emails, existing accounts, cooldown drops, unconfigured delivery and failed sends are indistinguishable. Only an existing account whose 60-second cooldown has elapsed and when delivery is configured gets a new single-use 6-digit code by email (older reset codes are invalidated; a keyed hash is stored in `password_reset_tokens`; raw codes are never returned or logged). `422` for a malformed email; `429 {"code": "rate_limited"}` per client IP beyond `RATE_LIMIT_FORGOT_PASSWORD_PER_MINUTE` |
| `POST` | `/api/auth/reset-password` | — | Body `{ email, otp, new_password }` (`otp` = 6 digits, spaces/dashes stripped; `new_password` follows the sign-up rules: 8+ characters, a letter and a number, at most 72 UTF-8 bytes). On success updates the password hash, deletes all reset codes for the account (single use) and increments `users.token_version` so every older JWT for that account is rejected; returns `200 {"message": "Your password has been reset. You can now log in with your new password."}`. `400 {"code": "invalid_otp"}` for a wrong, unknown-account or already-used code (same generic answer for unknown accounts), `400 {"code": "otp_expired"}`, `429 {"code": "too_many_attempts"}` + `Retry-After` after `PASSWORD_RESET_MAX_ATTEMPTS` wrong guesses (even the correct code is refused until a new code is requested), `429 {"code": "rate_limited"}` per client IP, `422` for malformed input |
| `GET` | `/api/auth/me` | Bearer JWT | Current user profile, including `email_verified` and `email_verified_at` |
| `PATCH` | `/api/auth/me/language` | Bearer JWT | Sync `preferred_language` (`en` or `hi`) |
| `GET` | `/api/admin/users?email=` | Admin JWT | List or search registered users by email (case-insensitive substring, literal LIKE wildcards, up to 50 results) with safe fields only (`id`, `name`, `email`, `role`, `preferred_language`, `email_verified`, `created_at`). Regular signed-in users receive 403; unauthenticated requests receive 401 |
| `PATCH` | `/api/admin/users/{id}/role` | Admin JWT | Body `{ role: "admin" \| "user" }`; promotes or demotes a registered user and returns the updated safe user. An admin cannot change their own role (`400 {"detail": {"code": "cannot_change_own_role"}}`) so they cannot lock themselves out; `404 user_not_found` for unknown ids; `422` for any other role. Regular signed-in users receive 403 |
| `POST` | `/api/auth/verify-email-otp` | — | Body `{ email, otp }` where `otp` is the 6-digit code from the verification email (spaces/dashes stripped). On success the code is consumed (deleted), every older code for the account is deleted, the email is marked verified and a `200` auth response is returned. Codes are strictly single-use: replaying a used code, or submitting any code for an already-verified account, is rejected with `400 {"code": "invalid_otp"}` and never mints a session. `400 {"code": "invalid_otp"}` for a wrong, unknown-account or already-used code (same generic response for unknown accounts), `400 {"code": "otp_expired"}` for an expired code, `429 {"code": "too_many_attempts"}` + `Retry-After` once `EMAIL_OTP_MAX_ATTEMPTS` (default 5) wrong guesses lock the code until a new code is requested, `429 {"code": "rate_limited"}` per client IP beyond `RATE_LIMIT_VERIFY_EMAIL_OTP_PER_MINUTE`, `422` for a malformed email or non-6-digit code |
| `POST` | `/api/auth/verify-email` | — | Legacy link tokens issued before the OTP switch. Body `{ token }` (the token from an older emailed link). On success the link token is consumed (deleted), the email is marked verified and a `200` auth response is returned. Tokens are strictly single-use: replaying a used link (including after the account is already verified) is rejected with `400 {"code": "invalid_token"}` and never mints a session. `400 {"code": "invalid_token"}` for an unknown/tampered/used token, `400 {"code": "token_expired"}` for an expired one, `422` for a malformed body |
| `POST` | `/api/auth/resend-verification` | Bearer JWT | Email a fresh 6-digit verification code to the signed-in unverified account (older codes stop working and the wrong-guess counter resets). `200` with verification status; `429 {"code": "resend_cooldown", "retry_after_seconds": n}` + `Retry-After` header inside the 60 s cooldown; `400 {"code": "already_verified"}`; `503 {"code": "email_delivery_not_configured"}` when no provider is configured (nothing is sent or faked); `502 {"code": "email_delivery_failed"}` if the configured provider rejects the send |
| `GET` | `/api/auth/verification-status` | Bearer JWT | Authoritative verification state for the signed-in account: `{ email, email_verified, email_verified_at, verification_required, email_delivery_configured, active_email_provider, resend_after_seconds }` |
| `GET` | `/api/weather/overview?lat=&lng=&area_name=&lang=` | Bearer JWT | Weather snapshot, prototype risk indicator, AI/rule-based analysis, nearby shelters, area-scoped real community `recent_reports` (seeded `sample_prototype` rows excluded) and `reports_summary` over real reports only; when no real report matches the area, `automated_risk_signals` carries clearly labelled live automated flood/heavy-rain risk signals (`data_label: "automated_live_risk"`) or stays empty when live sources show no elevated risk |
| `GET` | `/api/weather/live?lat=&lng=&area_name=` | — (public) | **Step 2 live data.** Compact weather + rainfall snapshot from **Open-Meteo** for the requested coordinates: `location` (with `is_default`), `data_source`, `is_live`, `current`, `rainfall` (last/next 24 h), `hourly` (24 points), `fetched_at`, `fallback_reason`, `cache` and `attribution`. Omit `lat`/`lng` to use the default **Bhagalpur / Ganga riverside ward** location; sending only one of `lat`/`lng` → `422 {"detail": {"code": "incomplete_coordinates", …}}`; out-of-range or non-numeric coordinates → `422`. Live snapshots are cached in-process for 10 minutes; unreachable upstream returns `200` with `is_live: false` and a `fallback_estimate` (cached ≤ 60 s). Feature 4 adds `daily` (up to 7 local days) and `elevation_m` additively. Exposes no user data |
| `GET` | `/api/weather/current?lat=&lng=&area_name=` | — (public) | **Feature 4.** Clean current-conditions endpoint sharing the cached Open-Meteo snapshot: `location`, `data_source`, `is_live`, `current` (temperature, apparent temperature, humidity, precipitation/rain, wind, cloud cover, weather code, condition, observed time), `elevation_m`, `fetched_at`, `fallback_reason`, `cache`, `attribution`. No coordinates = default **Bhagalpur / Ganga riverside ward**; one-sided coordinates → `422 incomplete_coordinates`; upstream outage → labelled `fallback_estimate` |
| `GET` | `/api/weather/forecast?lat=&lng=&area_name=` | — (public) | **Feature 4.** Clean short-term forecast endpoint: `rainfall` (last/next 24 h), `hourly` (up to 24 points), `daily` (up to 7 local days: `date`, `weather_code`, `condition_key`/`condition_label`, `temperature_max_c`/`temperature_min_c`, `precipitation_mm`, `precipitation_probability_pct`, `wind_speed_max_kmh`), plus `location`, `data_source`, `is_live`, `fetched_at`, `fallback_reason`, `cache`, `attribution`. Same cache / default / 422 / fallback rules as `/api/weather/live` |
| `GET` | `/api/water/river?lat=&lng=&area_name=` | — (public) | **Feature 4.** Modelled 7-day daily river discharge (m³/s) for the nearest grid cell from the **Open-Meteo Flood API** (free, no key): `location`, `data_source` (`live_open_meteo_flood` \| `unavailable`), `is_live`, `unit`, `today` (date + discharge/mean/median/max/min), `daily[]`, `peak_discharge_m3s`, `peak_date`, `elevation_m`, `fetched_at`, `fallback_reason`, `note`, `cache` (900 s live / ≤ 60 s unavailable) and `attribution`. On upstream failure: `data_source: "unavailable"`, null numbers, no invented value. **Modelled discharge — not an official gauge reading, water-level measurement or flood warning.** No coordinates = default Bhagalpur; one-sided coordinates → `422 incomplete_coordinates` |
| `GET` | `/api/water/coastal?lat=&lng=&area_name=` | — (public) | **Feature 4.** Coastal / sea-level context. `status` = `coastal` \| `inland` \| `outside_coverage`; `data_source` = `live_open_meteo_marine` \| `not_applicable_inland` \| `outside_coverage` \| `unavailable`; `is_live`, `sea_level_applicable`, `distance_to_coast_km`, `elevation_m`, `sea_level_height_msl_m`, `wave_height_m`, `wave_direction_deg`, `wave_period_s`, `observed_at`, `fetched_at`, `fallback_reason`, `note`, `cache`, `attribution`. Only `coastal` points inside India (within `COAST_DISTANCE_THRESHOLD_KM` of the reference coastline) call the keyless **Open-Meteo Marine API**; inland points (e.g. Patna, Bhagalpur) return `not_applicable_inland` with the coast distance and **no sea-level/wave numbers**; points outside India return `outside_coverage`; marine outage → `unavailable` with null numbers. **Modelled — not an official coastal or tsunami warning.** No coordinates = default Bhagalpur; one-sided coordinates → `422 incomplete_coordinates` |
| `GET` | `/api/flood-risk/districts` | — (public) | **Feature 1.** Four-level flood risk for **16 major Bihar districts** derived from live **Open-Meteo** weather/rainfall. Returns `generated_at`, `data_source` (`live_open_meteo` \| `mixed` \| `fallback_estimate`), `live_count`, `total_count`, `cache_ttl_seconds` (600), `thresholds`, `attribution` and `districts[]` with `id`, `name`, `name_hi`, `lat`, `lng`, `risk` (`level`: Low/Moderate/High/Critical, `level_key`, `score`, `max_score`, `factors`), `current`, `rainfall`, `data_source`, `is_live`, `fetched_at`, `fallback_reason`. Reuses the 10-minute per-coordinate weather cache; one district failing yields a labelled fallback for that district only (`data_source: "mixed"`). No API key, no user data. Prototype rainfall thresholds — not an official flood warning |
| `GET` | `/api/alert-engine/active?lat=&lng=&area_name=` | Bearer JWT | **Feature 2.** The signed-in user's non-expired **live rainfall alerts** (newest first) plus `thresholds` (`moderate_min_mm: 15`, `high_min_mm: 35`, `critical_min_mm: 60`), `auto_alert_levels: ["high", "critical"]`, `active_window_minutes` and `cooldown_minutes`. Optional area filter: both `lat`+`lng`, or `area_name` (sending only one of `lat`/`lng` → `422`). Stale rows are lazily expired and never returned. Empty on the seeded baseline |
| `POST` | `/api/alert-engine/evaluate` | Bearer JWT | **Feature 2.** Body `{ area_name (2–120), lat, lng, force_refresh? }`. Fetches the live Open-Meteo snapshot, evaluates 24 h rainfall = `max(observed last 24 h, forecast next 24 h)` and returns `level`, `rainfall_mm`, `observed_24h_mm`, `forecast_24h_mm`, `rainfall_basis`, `thresholds`, `data_source`, `is_live`, `fetched_at`, `fallback_reason`, `auto_alert_eligible`, `alert_created`, `alert_resolved`, `alert`, `active_alerts`, `email` (delivery report, masked recipients only) and `email_skipped_reason` (`cooldown` / `not_required`). At **High/Critical** on live data it creates/refreshes/ escalates the active alert and emails the account + verified Family Circle contacts (area cooldown, escalation-only); below High it resolves an existing alert. A `fallback_estimate` never changes alerts (`auto_alert_eligible: false`) |
| `POST` | `/api/alert-engine/test` | Bearer JWT | **Feature 2 Test Alert.** Body optional `{ area_name?, lat?, lng? }`. Sends a clearly labelled **simulated High (42 mm)** email to the account + verified Circle contacts and returns `kind: "test"`, `is_test: true`, `is_real_alert: false`, `level: "high"`, `rainfall_mm: 42.0`, `area_name`, `generated_at`, `thresholds`, `note`, `test_cooldown_seconds` and `email` (`status` `sent`/`partial`/`failed`/`unconfigured`, `provider`, masked `recipients`, counts). Never uses live weather and never creates/changes an alert. `429 {"code": "test_alert_cooldown", "retry_after_seconds": n}` + `Retry-After` inside `ALERT_TEST_COOLDOWN_SECONDS` |
| `GET` | `/api/weather/geocode?q=` | Bearer JWT | Place search via Open-Meteo geocoding (English labels). `503` if upstream is unavailable |
| `GET` | `/api/locations` | Bearer JWT | The signed-in user's saved locations (primary first) |
| `POST` | `/api/locations` | Bearer JWT | Save a location (max 20 per user; first is auto-primary). `201` |
| `PATCH` | `/api/locations/{id}` | Bearer JWT | Update label/coordinates or mark `is_primary` (clears siblings). `404` if not owned |
| `DELETE` | `/api/locations/{id}` | Bearer JWT | Delete a saved location; deleting the primary promotes the earliest remaining. `204` |
| `GET` | `/api/shelters?search=&status=&lat=&lng=` | Bearer JWT | List shelters (18 seeded sample entries; optionally filtered by text / `operational` / `non_operational`); each row carries the derived `status` (`operational` / `full` / `standby`, mapped from `is_operational` + `available_spots` without a schema change); with `lat`/`lng` adds `distance_km` (haversine, 2 d.p.) and sorts nearest first. The `/shelters` page calls it with the active location and applies its own 100 km radius + nearest-6 fallback |
| `PATCH` | `/api/shelters/{id}` | Admin JWT | Update a shelter's live `status` (`operational` / `full` / `standby`), `capacity` and/or `available_spots`; refreshes `updated_at` and returns the saved shelter. `full` forces `available_spots=0`; `standby` sets `is_operational=false`; `operational` requires spaces > 0 or unknown (`null`). Rejects available > capacity (422). Requires the administrator role for every shelter row; regular signed-in users receive 403 |
| `GET` | `/api/reports?status=&category=&limit=&lat=&lng=` | Bearer JWT | List real community flood reports (filter by status/category — categories include `waterlogging`, `rising_water`, `flooded_road`, `blocked_route`, `other`; cap with `limit`, default 60); excludes seeded `sample_prototype` rows; with `lat`/`lng` adds `distance_km` and sorts nearest first |
| `POST` | `/api/reports/photo` | Bearer JWT | Upload a report photo as JSON `{ filename, content_type, data }` (`data` = base64, raw or `data:image/...;base64,` prefix). JPG/PNG/WebP, ≤ 5 MB. Returns `{ photo_url, content_type, size_bytes, filename }`; `415` wrong type, `413` too large, `422` invalid |
| `POST` | `/api/reports` | Bearer JWT | Create a report linked to the current user. `status` is **always** `unverified`; optional `photo_url` must be a previously uploaded `/uploads/reports/<32-hex>.<ext>` file. Auto-logs a timeline event (`event_type: "report"`, `source_label: "user_submitted"`). `201` |
| `GET` | `/api/reports/my?limit=` | Bearer JWT | The signed-in user's own reports, newest first (`limit` 1–100, default 50), including `status` |
| `GET` | `/api/reports/automated-risk?lat=&lng=&area_name=` | Bearer JWT | Read-only live automated flood/heavy-rain risk signals for the coordinates: array of `{ id, title, description, kind, severity, risk_level, area_name, lat, lng, source_label, source_name, source_url, issued_at, expires_at, observed_24h_mm, forecast_24h_mm, rainfall_mm, rainfall_basis, is_live: true, is_automated: true, data_label: "automated_live_risk" }`. Derived on demand from live Open-Meteo rainfall and active `ndma_sachet` / `open_meteo_rainfall` alerts; never written to `flood_reports`; returns `[]` when live sources show no elevated risk |
| `POST` | `/api/routes/find` | Bearer JWT | Find driving route alternatives. Body `{ start: { lat, lng, label? }, destination: { lat, lng, label? } }` (10 m minimum separation). Returns alternatives, hazard flags, recommended index, data source and the API disclaimer string. The `/routes` page pairs results with live point weather from the public `GET /api/weather/current?lat=&lng=` endpoint for the same start and destination; only real `user_submitted` non-rejected hazard reports are flagged (seeded `sample_prototype` rows excluded) |
| `GET` | `/api/routes/geocode?q=&lang=` | Bearer JWT | **Final polish:** free-text place search for the route planner. `q` 2–120 chars; returns up to 6 OpenStreetMap Nominatim suggestions in India as `{ query, results: [{ place_id, name, label, lat, lng, category, type }] }`. `lang` = `en` (default) or `hi` (Hindi labels preferred). `503` when Nominatim is unavailable; `422` for a missing or too-short `q` |
| `GET` | `/api/timeline?event_type=&area=&limit=` | Bearer JWT | Newest-first merged timeline: live NDMA SACHET alerts (`source_label: "ndma_sachet"`, or `"open_meteo_rainfall"` fallback signals), live Open-Meteo city rainfall/weather updates (`"open_meteo_weather"`), and real DB events (`user_submitted`, `system_generated`). Seeded `sample_prototype` rows are excluded; non-live weather fallbacks are omitted. `event_type` = `all` (default) or `alert` / `rainfall` / `report` / `risk_change` / `admin_update`; `area` matches area names (case-insensitive substring) across DB and live items; `limit` 1–200, default 60 |
| `GET` | `/api/alerts/live?severity=&q=&limit=&refresh=` | Bearer JWT | **Live All-India alerts** from the NDMA SACHET public feed (`data_source: "live_sachet_ndma"`, cached 15 min, `refresh=true` throttled) with labelled **Open-Meteo rainfall fallback** (`live_open_meteo_rainfall`, `is_fallback: true`) or `unavailable` (empty list, nothing invented). Returns `source_name`, `source_url`, `source_label`, `fetched_at`, `generated_at`, `is_live`, `fallback_reason`, `cache: { hit, ttl_seconds, stale }`, `count` and `alerts[]` (`ref` like `sachet:<id>`, `title`, `message`, `severity`, `alert_type`, `area_name`, `alert_source`, `issued_at`, `expires_at`, `lat`, `lng`, `area_covered_km2`, `language`). `severity` = `all` / `low` / `moderate` / `high`; `q` (≤ 80 chars) requires all location/keyword tokens to match area, title, message, issuer or type; `limit` 1–200, default 100. Excludes expired/incomplete SACHET rows. Not an official warning service |
| `GET` | `/api/alerts?severity=&limit=` | Bearer JWT | Legacy: list **simulated sample alerts**, newest first. `severity` = `all` (default) / `low` / `moderate` / `high`; `limit` 1–100, default 50. Each item carries `is_simulated: true`. No longer used by the `/alerts` page |
| `GET` | `/api/alerts/dispatches?limit=` | Bearer JWT | The signed-in user's saved **simulated dispatch previews** (live-alert previews + legacy sample previews merged newest first; `limit` 1–50, default 20). Each item has `alert_id` (null for live alerts), `alert_ref`, `alert_title`, `alert_source`, `channel`, `status: "simulated"`, masked recipients and `preview_text` |
| `POST` | `/api/alerts/live/{alert_ref}/dispatch` | Bearer JWT | Save a **simulated** SMS / voice-call preview for an active live alert (e.g. `sachet:1001`). Same body/rules as below; stored in `live_alert_dispatches`. `404` when the alert is unknown or no longer active; `422` no usable phone number or neither group selected. **Nothing is sent and no call is placed** |
| `POST` | `/api/alerts/{alert_id}/dispatch` | Bearer JWT | Legacy: save a **simulated** SMS / voice-call dispatch preview for a seeded sample alert. Body `{ channel: "sms" \| "voice_call", include_self: true, include_circle: true }` (at least one recipient group). Recipients = your own account phone and/or circle members with a phone; stored **masked only** (`******3210`). Returns `201` with `status: "simulated"` and the `[SIMULATED …]` preview text. `404` unknown alert; `422` no usable phone number or neither group selected. **Nothing is sent and no call is placed** |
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
| `GET` | `/api/sos/status` | Bearer JWT | **Feature 3.** The signed-in user's SOS / I'm Safe panel state: `safety_status` (`status`, `note`, `updated_at`), `last_sos`, `last_safe`, newest-first `recent_events` (max 5), `cooldown_seconds` (SOS) / `safe_cooldown_seconds`, live `sos_cooldown_remaining_seconds` / `safe_cooldown_remaining_seconds`, `email_configured`, the current masked `recipients` preview (you + verified Family Circle emails) and an honesty `note`. Empty on the clean baseline (`safety_status.status: "unknown"`) |
| `POST` | `/api/sos/trigger` | Bearer JWT | **Feature 3 Emergency SOS.** Body optional `{ message? (≤ 300), lat?, lng? }` (send both coordinates or neither). `201` with `event` (id, type `sos`, message, coordinates, `location_status` `captured`/`unavailable`, `email_status`, provider, recipient counts, masked recipients, `created_at`), `email` (delivery report), `safety_status` (`need_help`), `cooldown_seconds`, `cooldown_remaining_seconds` and `note`. Saves the check-in, updates the user's existing Family Circle status to `need_help` and emails the account + verified circle contacts. `429 {"detail": {"code": "sos_cooldown", "message", "retry_after_seconds": n}}` + `Retry-After` inside `SOS_COOLDOWN_SECONDS`; `422` for a one-sided coordinate pair, out-of-range coordinates or a message over 300 characters. **No responder is contacted** |
| `POST` | `/api/sos/safe` | Bearer JWT | **Feature 3 "I'm Safe" check-in.** Same body and response shape as `/trigger` with `event_type: "safe"` and `safety_status.status: "safe"`; uses its own `SOS_SAFE_COOLDOWN_SECONDS` window (`429 {"detail": {"code": "safe_cooldown", …}}` + `Retry-After`), so it is allowed immediately after an SOS |
| `GET` | `/api/safety-directory?district=&lat=&lng=` | Bearer JWT | **Feature 3 Safe Shelter Finder.** Transparent static reference directory: `generated_at`, `data_label: "reference_directory"`, `is_official_list: false`, `count` (after filter), `total_count: 42`, `districts[]` (`name`, `slug`, `camp_count` for 18 districts), `camps[]` (`id`, `name`, `district`, `kind` `relief_camp`/`safe_shelter`, `address`, `lat`, `lng`, `capacity` null unless published, `capacity_status: "not_published"`, `operational_status: "not_verified"`, `data_label: "reference_directory"`, optional `distance_km`), `filter`, `directory_note`, `helplines[]`, `helpline_note` and `sdrf_note`. Optional `district` accepts a district name or slug (unknown → empty `camps`, `count: 0`); `lat`+`lng` (both or neither; else `422`) adds `distance_km` (haversine, 2 d.p.) and sorts nearest-first. **Not an official or live government camp list** |
| `GET` | `/api/safety-directory/camps` | Bearer JWT | **Feature 3.** Same payload and filters as `GET /api/safety-directory` (alias used by the UI) |
| `GET` | `/api/safety-directory/helplines` | Bearer JWT | **Feature 3.** `generated_at`, `count: 12`, `callable_count: 11`, `helplines[]` (`id`, `category`, `name`, `number`, `dial` normalized for `tel:` links, `description`, `source`, `source_url`, `verified_public_number`), `helpline_note` and `sdrf_note`. Published Government of India / Bihar numbers only — the SDRF reference row has `number: null`, `dial: null`, `verified_public_number: false` and points to 1070 / 112 |
| `GET` | `/uploads/reports/<file>` | — (static) | Validated report photo uploaded via `/api/reports/photo` |

All endpoints with coordinates validate latitude/longitude ranges. `lang` defaults to the user's `preferred_language` when omitted. The Phase 4 endpoints create no new environment variables; the final polish adds only the optional `NOMINATIM_*` settings for place search, email verification adds the `EMAIL_*` / `RESEND_API_KEY` / `SMTP_*` / `FRONTEND_URL` settings, **Feature 2** adds `ALERT_ACTIVE_WINDOW_MINUTES`, `ALERT_EMAIL_COOLDOWN_MINUTES`, `ALERT_TEST_COOLDOWN_SECONDS` and `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES`, **Feature 3** adds `SOS_COOLDOWN_SECONDS` and `SOS_SAFE_COOLDOWN_SECONDS`, **Feature 4** adds `OPEN_METEO_FLOOD_URL`, `OPEN_METEO_MARINE_URL`, `HYDROLOGY_TIMEOUT_SECONDS`, `FLOOD_FORECAST_DAYS`, `RIVER_CACHE_TTL_SECONDS`, `COASTAL_CACHE_TTL_SECONDS` and `COAST_DISTANCE_THRESHOLD_KM`, and the **live alerts** feed adds `SACHET_ALERTS_URL`, `SACHET_CAP_URL`, `SACHET_FEED_URL`, `SACHET_TIMEOUT_SECONDS`, `SACHET_CACHE_TTL_SECONDS`, `SACHET_MIN_REFRESH_SECONDS` and `SACHET_STALE_MAX_AGE_SECONDS` (see Configuration). Error responses for verification, circle email sending/verifying, Test Alert cooldown and SOS / I'm Safe cooldowns use a structured `detail: { code, message, … }` object, while older auth errors (± bad credentials, duplicate email) keep their plain-string `detail`.

**Phase 4 honesty guarantees enforced by the API:** dispatch records are always stored with `status: "simulated"` and only masked phone numbers; preview text is prefixed `[SIMULATED SMS — NOT SENT]` or `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]` (with Hindi equivalents when the account language is `hi`); a new help request is always `open`; circle and help-request rows are scoped to the signed-in owner; every alert has `is_simulated: true`.

**Feature 2 honesty guarantees enforced by the API:** automatic alerts are created/updated/resolved only from a live Open-Meteo snapshot (`data_source: "live_open_meteo"`); a fallback estimate returns `auto_alert_eligible: false` and never touches alerts or sends email; a Test Alert is always labelled `kind: "test"`, `is_real_alert: false` with simulated High 42 mm content and never creates an alert; alert and circle-verification responses expose only **masked** recipient addresses (`m***@example.com`) and never raw tokens or token hashes; the public verify endpoint only ever reports the member's name; cooldowns are enforced server-side; and no email is faked when no provider is configured (`status: "unconfigured"` / `503 email_delivery_not_configured`).

**Feature 3 honesty guarantees enforced by the API:** SOS / "I'm Safe" responses state plainly that only the account and verified Family Circle contacts are emailed and that **no police, NDRF, ambulance or other emergency responder is contacted**; GPS coordinates are optional and saved only when both `lat` and `lng` are supplied (otherwise `location_status: "unavailable"` with null coordinates — nothing is invented); delivery is reported honestly as `sent` / `partial` / `failed` / `unconfigured` with masked recipients only; raw email addresses and raw provider errors are never returned (`email_error` is a short generic message); cooldowns are enforced per user, per kind, server-side with `Retry-After`; and directory rows always carry `data_label: "reference_directory"`, `is_official_list: false`, `capacity_status: "not_published"` and `operational_status: "not_verified"`, while helplines only include numbers marked `verified_public_number: true` with a `dial` value (the SDRF row has no number).

**Feature 4 honesty guarantees enforced by the API:** `/api/weather/current` and `/api/weather/forecast` reuse the weather snapshot's `data_source` (`live_open_meteo` or labelled `fallback_estimate`), never relabel fallback numbers as live; `/api/water/river` and `/api/water/coastal` are public and expose no user data; a failed Flood or Marine call returns `data_source: "unavailable"` with null numeric fields (nothing is estimated or invented); inland and out-of-coverage points never receive sea-level or wave values, and the Marine API is only called for points inside the India bounding box within `COAST_DISTANCE_THRESHOLD_KM` of the reference coastline; every river response carries the modelled / not-an-official-gauge note and every coastal response carries the not-an-official-coastal-or-tsunami-warning note (or the inland / outside-coverage explanation); one-sided `lat`/`lng` pairs return `422 incomplete_coordinates`.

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
        { "id": 4, "title": "Waterlogging near Kankarbagh bus stand", "category": "waterlogging", "severity": "moderate", "status": "unverified", "data_label": "user_submitted", "area_name": "Kankarbagh", "lat": 25.592, "lng": 85.15, "distance_m": 150, "distance_km": 0.15 }
      ]
    }
  ],
  "recommended_index": 0,
  "generated_at": "2026-12-26T10:00:00Z"
}
```

(The values above illustrate the shape only.) `data_source` is `osrm_live` when the OSRM demo server answered, or `fallback_estimate` with a `fallback_reason` and a single straight-line alternative when it could not be reached. `recommended_index` points at the alternative with the fewest flagged hazards, then the shortest duration. Hazard flags only check active (`status != rejected`) real `user_submitted` reports in the hazard categories (`waterlogging`, `flooded_road`, `blocked_route`) within `hazard_radius_m` of the route geometry (seeded `sample_prototype` rows are excluded) — **a route with no flags is not guaranteed safe**.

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

`event_type` is one of `alert`, `rainfall`, `report`, `risk_change`, `admin_update`. Live items use stable negative `id` values (database rows keep positive ids). `source_label` is `ndma_sachet` for live NDMA SACHET alerts, `open_meteo_rainfall` for labelled Open-Meteo fallback alert signals, `open_meteo_weather` for live Open-Meteo city rainfall/weather updates, `user_submitted` for events auto-logged from community reports, and `system_generated` for other real backend events. Seeded `sample_prototype` rows remain in the database but are excluded from `GET /api/timeline`.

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

`severity` is `low` / `moderate` / `high`; `alert_type` is `flood` / `rainfall` / `waterlogging` / `road_blockage` / `weather` / `geological` / `advisory`; `source_label` is `sample_prototype` for the 5 seeded sample alerts in the legacy `alerts` table (no endpoint creates sample alerts) and `ndma_sachet` or `open_meteo_rainfall` for live alerts, which are cached in-process and never stored in the database. `channel` is `sms` or `voice_call`; `status` is always `simulated` and `preview_text` always begins with the bracketed simulated marker (voice calls use `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]`; Hindi text when the account language is `hi`). Recipients only ever contain the masked phone (`mask_phone`: all but the last four digits replaced with `*`). The check constraints on `alert_dispatches` and `live_alert_dispatches` only allow `status = 'simulated'`. Live-alert dispatch previews use `alert_ref` like `sachet:<identifier>` (snapshot title/source stored on the preview row); the merged `GET /api/alerts/dispatches` returns `alert_id: null` for those rows and `alert_ref: "sample:<id>"` for legacy sample previews.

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

### SOS / I'm Safe (Feature 3 shapes)

`POST /api/sos/trigger` and `POST /api/sos/safe` return the same action shape (`201`):

```json
{
  "event": {
    "id": 12,
    "event_type": "sos",
    "message": "Trapped on terrace, need boat",
    "lat": 25.6123,
    "lng": 85.1456,
    "location_status": "captured",
    "location_available": true,
    "email_status": "sent",
    "email_provider": "resend",
    "recipients_total": 2,
    "recipients_sent": 2,
    "recipients_failed": 0,
    "recipients": [
      { "role": "self", "name": "Demo User", "email_masked": "d***@jalsanket.example" },
      { "role": "circle", "name": "Meera Devi", "email_masked": "m***@example.com" }
    ],
    "email_error": null,
    "created_at": "2026-12-30T06:05:23.699746+00:00"
  },
  "email": {
    "status": "sent",
    "provider": "resend",
    "configured": true,
    "recipients_total": 2,
    "recipients_sent": 2,
    "recipients_failed": 0,
    "recipients": [
      { "role": "self", "name": "Demo User", "email_masked": "d***@jalsanket.example" },
      { "role": "circle", "name": "Meera Devi", "email_masked": "m***@example.com" }
    ],
    "error": null
  },
  "safety_status": {
    "status": "need_help",
    "note": "Emergency SOS sent via JalSanket.",
    "updated_at": "2026-12-30T06:05:23.699746+00:00"
  },
  "cooldown_seconds": 60,
  "cooldown_remaining_seconds": 60,
  "note": "SOS and check-ins are saved to your account and emailed only to your account and verified Family Circle contacts. No police, NDRF, ambulance or other emergency responder is contacted. Call 112 in immediate danger."
}
```

- `event_type` is `sos` (from `/trigger`, sets safety status `need_help`) or `safe` (from `/safe`, sets `safe`). `message` is trimmed/collapsed and null when empty; both coordinates must be sent together (`location_status: "captured"`), otherwise both stay null (`location_status: "unavailable"`, `location_available: false`).
- `email_status` is `sent` / `partial` / `failed` / `unconfigured`; `recipients` are masked and limited to `role` `self` or `circle`. The request body is optional (`{}` is valid).
- Cooldown `429` response: `{"detail": {"code": "sos_cooldown", "message": "Emergency SOS was just sent. Please wait 37 seconds before sending another.", "retry_after_seconds": 37}}` plus a `Retry-After: 37` header (or `code: "safe_cooldown"` for `/safe`).
- `GET /api/sos/status` returns `generated_at`, `safety_status`, `last_sos`, `last_safe` (event objects or null), `recent_events` (newest first, max 5), `cooldown_seconds`, `safe_cooldown_seconds`, `sos_cooldown_remaining_seconds`, `safe_cooldown_remaining_seconds`, `email_configured`, `recipients` (the current masked preview) and `note`.

### Safety directory (Feature 3 shapes)

`GET /api/safety-directory` and `GET /api/safety-directory/camps` return:

```json
{
  "generated_at": "2026-12-30T06:05:45.662033+00:00",
  "data_label": "reference_directory",
  "is_official_list": false,
  "count": 4,
  "total_count": 42,
  "districts": [{ "name": "Patna", "slug": "patna", "camp_count": 4 }],
  "camps": [
    {
      "id": "patna-gandhi-maidan",
      "name": "Gandhi Maidan Grounds",
      "district": "Patna",
      "kind": "relief_camp",
      "address": "Gandhi Maidan, Ashok Rajpath, Patna",
      "lat": 25.6108,
      "lng": 85.1446,
      "capacity": null,
      "capacity_status": "not_published",
      "operational_status": "not_verified",
      "data_label": "reference_directory",
      "distance_km": 1.99
    }
  ],
  "filter": { "district": "Patna", "lat": 25.5941, "lng": 85.1376 },
  "directory_note": "Prototype reference directory of public buildings and open grounds that may be used as relief camps or safe shelters. It is not an official or live government camp list. …",
  "helplines": [
    {
      "id": "emergency_112",
      "category": "emergency",
      "name": "National Emergency Helpline (ERSS)",
      "number": "112",
      "dial": "112",
      "description": "Single emergency number for police, fire, ambulance and disaster response anywhere in India.",
      "source": "Government of India ERSS / Bihar Police",
      "source_url": "https://br.erss.in/",
      "verified_public_number": true
    }
  ],
  "helpline_note": "Published Government of India and Government of Bihar helpline numbers for convenience only. …",
  "sdrf_note": "No single verified statewide public Bihar SDRF helpline could be confirmed from official sources. Call 1070 or 112 and ask for SDRF assistance instead."
}
```

- `districts` always summarises all **18** districts (`camp_count` totals 42); `camps` is the filtered list (`count`) while `total_count` stays 42. `district` matches the district name or slug case-insensitively; an unknown district returns `camps: []`, `count: 0` (not a 404). `filter` echoes the query (or is `null` for an unfiltered call). `lat`+`lng` adds `distance_km` (haversine, 2 d.p.) and sorts nearest-first; sending only one of them returns `422`.
- `kind` is `relief_camp` or `safe_shelter`. Every row has `capacity: null`, `capacity_status: "not_published"` and `operational_status: "not_verified"` — the schema allows `published` / `reported_open` / `reported_closed`, but no row claims them without a verified source.
- `GET /api/safety-directory/helplines` returns `{ generated_at, count: 12, callable_count: 11, helplines, helpline_note, sdrf_note }`. Categories are `emergency`, `police`, `ambulance`, `fire`, `disaster`, `state_control_room`, `ndrf` and `sdrf`. `dial` is a `tel:`-safe value (short codes stay as-is, landlines are normalised to E.164, e.g. `+916122294204`). The 12 helplines are: 112 ERSS, 100 Police, 108 Ambulance, 101 Fire, 1070 Disaster, SEOC `0612-2294204`, SEOC line 2 `0612-2294205`, BSDMA `0612-2217305`, NDRF helpline `+91-9711077372`, NDRF control room `011-23438091` and `011-23438136`, and the SDRF reference row (`number: null`, `dial: null`, `verified_public_number: false`).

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
  "recent_reports": [],
  "reports_summary": { "total": 0, "active": 0, "verified": 0, "unverified": 0, "rejected": 0 },
  "automated_risk_signals": [
    {
      "id": "automated-rainfall-25.594,85.138",
      "title": "Automated heavy-rain risk — Patna",
      "description": "Live Open-Meteo rainfall signal: … Automated rainfall-threshold signal, not a user report or an official warning.",
      "kind": "heavy_rain",
      "severity": "high",
      "risk_level": "high",
      "area_name": "Patna",
      "lat": 25.5941,
      "lng": 85.1376,
      "source_label": "open_meteo_weather",
      "source_name": "Open-Meteo live weather",
      "source_url": "https://open-meteo.com/",
      "issued_at": "2026-12-26T10:00:00+00:00",
      "expires_at": null,
      "observed_24h_mm": 52.0,
      "forecast_24h_mm": 10.0,
      "rainfall_mm": 52.0,
      "rainfall_basis": "last_24h",
      "is_live": true,
      "is_automated": true,
      "data_label": "automated_live_risk"
    }
  ],
  "generated_at": "2026-12-26T10:00:00Z"
}
```

(`recent_reports` contains only area-matched non-rejected real `user_submitted` reports — seeded `sample_prototype` rows are excluded — and `reports_summary` counts those real area reports only. `automated_risk_signals` is populated only when `recent_reports` is empty; items carry `data_label: "automated_live_risk"`, `is_live: true` and `is_automated: true` and are derived on demand from live Open-Meteo rainfall and active NDMA SACHET / Open-Meteo alerts. They are never inserted into `flood_reports`, fallback weather estimates never create one, and the list is empty when live sources show no elevated risk. The numbers above illustrate the shape only — real values are whatever Open-Meteo returns, or the labelled fallback. `risk_indicator.level_key` is one of `low`, `moderate`, `elevated`; `weather.data_source` is `live_open_meteo` or `fallback_estimate`; `ai_analysis.source_label` is `ai_generated` or `rule_based_fallback`.)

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
  "daily": [
    {
      "date": "2026-12-28",
      "weather_code": 2,
      "condition_key": "partly_cloudy",
      "condition_label": "Partly cloudy",
      "temperature_max_c": 23.4,
      "temperature_min_c": 12.1,
      "precipitation_mm": 0.0,
      "precipitation_probability_pct": 6,
      "wind_speed_max_kmh": 11.2
    }
  ],
  "elevation_m": 55.0,
  "fetched_at": "2026-12-28T11:46:15+00:00",
  "fallback_reason": null,
  "cache": { "hit": false, "ttl_seconds": 600, "age_seconds": 0.0, "expires_in_seconds": 600.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

(The values above illustrate the shape only. `hourly` carries 24 upcoming points; `daily` carries up to 7 local days (Feature 4; fallback snapshots carry 7 labelled fallback days) and `elevation_m` is the Open-Meteo grid elevation (null in fallback). `data_source` is `live_open_meteo` with `is_live: true` and `fallback_reason: null`, or `fallback_estimate` with `is_live: false`, a `fallback_reason` and `cache.ttl_seconds: 60`. Partial coordinates return `422 {"detail": {"code": "incomplete_coordinates", "message": "…"}}`.)

### Weather current / forecast and water context (Feature 4 shapes)

`GET /api/weather/current?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar` (public; no coordinates = default Bhagalpur):

```json
{
  "location": { "area_name": "Patna, Bihar", "lat": 25.5941, "lng": 85.1376, "timezone": "Asia/Kolkata", "timezone_abbreviation": "GMT+5:30", "is_default": false },
  "data_source": "live_open_meteo",
  "is_live": true,
  "current": {
    "temperature_c": 20.8, "apparent_temperature_c": 20.1, "humidity_pct": 68, "precipitation_mm": 0.0, "rain_mm": 0.0,
    "wind_speed_kmh": 7.4, "cloud_cover_pct": 22, "weather_code": 1, "condition_key": "mainly_clear",
    "condition_label": "Mainly clear", "is_day": true, "observed_at": "2026-12-30T17:30"
  },
  "elevation_m": 55.0,
  "fetched_at": "2026-12-30T12:00:00+00:00",
  "fallback_reason": null,
  "cache": { "hit": false, "ttl_seconds": 600, "age_seconds": 0.0, "expires_in_seconds": 600.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

`GET /api/weather/forecast` returns the same `location` / `data_source` / `is_live` / `fetched_at` / `fallback_reason` / `cache` / `attribution` envelope plus `rainfall`, `hourly` (24 points) and `daily`:

```json
{
  "rainfall": { "last_24h_mm": 0.0, "next_24h_mm": 0.4, "peak_hourly_next_24h_mm": 0.1, "max_probability_next_24h_pct": 8 },
  "daily": [
    {
      "date": "2026-12-30", "weather_code": 1, "condition_key": "mainly_clear", "condition_label": "Mainly clear",
      "temperature_max_c": 24.0, "temperature_min_c": 11.8, "precipitation_mm": 0.4,
      "precipitation_probability_pct": 8, "wind_speed_max_kmh": 10.5
    }
  ]
}
```

`GET /api/water/river?lat=25.5941&lng=85.1376&area_name=Patna,%20Bihar` (public; live example values, modelled):

```json
{
  "location": { "area_name": "Patna, Bihar", "lat": 25.5941, "lng": 85.1376, "timezone": "Asia/Kolkata", "timezone_abbreviation": "GMT+5:30", "is_default": false },
  "data_source": "live_open_meteo_flood",
  "is_live": true,
  "unit": "m³/s",
  "today": { "date": "2026-12-30", "river_discharge_m3s": 0.43, "mean_m3s": 0.43, "median_m3s": 0.43, "max_m3s": 0.45, "min_m3s": 0.41 },
  "daily": [
    { "date": "2026-12-30", "river_discharge_m3s": 0.43, "mean_m3s": 0.43, "median_m3s": 0.43, "max_m3s": 0.45, "min_m3s": 0.41 }
  ],
  "peak_discharge_m3s": 0.45,
  "peak_date": "2026-12-30",
  "elevation_m": 55.0,
  "fetched_at": "2026-12-30T12:00:00+00:00",
  "fallback_reason": null,
  "note": "Modelled daily river discharge from the Open-Meteo Flood API - not an official gauge reading, water-level measurement or flood warning.",
  "cache": { "hit": false, "ttl_seconds": 900, "age_seconds": 0.0, "expires_in_seconds": 900.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

On upstream failure the same endpoint returns `data_source: "unavailable"`, `is_live: false`, `today: null`, `daily: []`, `peak_discharge_m3s: null`, `peak_date: null`, `elevation_m: null` and a short `fallback_reason` (never an estimate). `daily` carries 7 days when live.

`GET /api/water/coastal` (public) — inland example (Patna; no sea-level or wave numbers) and coastal example (Mumbai; live values):

```json
{
  "location": { "area_name": "Patna, Bihar", "lat": 25.5941, "lng": 85.1376, "timezone": null, "timezone_abbreviation": null, "is_default": false },
  "data_source": "not_applicable_inland",
  "status": "inland",
  "is_live": false,
  "sea_level_applicable": false,
  "distance_to_coast_km": 501.3,
  "elevation_m": null,
  "sea_level_height_msl_m": null,
  "wave_height_m": null,
  "wave_direction_deg": null,
  "wave_period_s": null,
  "observed_at": null,
  "fetched_at": "2026-12-30T12:00:00+00:00",
  "fallback_reason": null,
  "note": "Inland location - sea-level not applicable. Sea-level and wave readings are never shown for inland locations.",
  "cache": { "hit": false, "ttl_seconds": 1800, "age_seconds": 0.0, "expires_in_seconds": 1800.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

```json
{
  "location": { "area_name": "Mumbai, Maharashtra", "lat": 19.076, "lng": 72.8777, "timezone": "Asia/Kolkata", "timezone_abbreviation": "GMT+5:30", "is_default": false },
  "data_source": "live_open_meteo_marine",
  "status": "coastal",
  "is_live": true,
  "sea_level_applicable": true,
  "distance_to_coast_km": 1.0,
  "elevation_m": 6.0,
  "sea_level_height_msl_m": -0.44,
  "wave_height_m": 0.22,
  "wave_direction_deg": 309.0,
  "wave_period_s": 4.5,
  "observed_at": "2026-12-30T23:15",
  "fetched_at": "2026-12-30T12:00:00+00:00",
  "fallback_reason": null,
  "note": "Modelled sea level and wave conditions from the Open-Meteo Marine API - not an official coastal or tsunami warning.",
  "cache": { "hit": false, "ttl_seconds": 1800, "age_seconds": 0.0, "expires_in_seconds": 1800.0 },
  "attribution": { "name": "Open-Meteo", "url": "https://open-meteo.com/", "license": "CC BY 4.0" }
}
```

Outside the India bounding box the response is `status: "outside_coverage"`, `data_source: "outside_coverage"`, `is_live: false`, all numeric fields `null` and the outside-coverage note. A failed Marine call for a coastal point returns `status: "coastal"`, `data_source: "unavailable"`, `is_live: false`, `sea_level_applicable: true`, `distance_to_coast_km` set and every sea-level / wave field `null`.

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

### Live-data audit (Step 2 + Feature 1 + Feature 4)

| Data | Status | Where it is shown |
| --- | --- | --- |
| Weather (temperature, feels-like, humidity, wind, condition) | **Live** — Open-Meteo via `/api/weather/live` and `/api/weather/overview` | Landing live strip, dashboard live card, temperature metric, overview card, map sidebar |
| Rainfall last 24 h / next 24 h, hourly rainfall + chance | **Live** — Open-Meteo | Landing live strip, dashboard live card, rain metric, rainfall chart, overview |
| District flood-risk map (16 Bihar districts) | **Live weather → prototype risk** — Open-Meteo via public `/api/flood-risk/districts` (shared 10-minute cache; each district labelled live/fallback) | `/flood-risk` risk zones, legend, district list and popups (Prototype badge + rainfall-only disclaimer; **Partly live** / **Fallback estimate** when Open-Meteo is unreachable for any district) |
| Real-time rainfall alerts (Feature 2) | **Live Open-Meteo → active alert** only at High (35–60 mm) / Critical (> 60 mm); fallback estimates never create or resolve alerts | Dashboard **Active rainfall alerts** panel; email to account + verified Family Circle contacts (sent / partial / failed / unconfigured reported honestly). Test Alert is **simulated** (High, 42 mm) |
| River discharge (Feature 4) | **Live model** — Open-Meteo Flood API via public `/api/water/river` (15-min cache; `live_open_meteo_flood`), or **Unavailable** on outage with no numbers | Dashboard **River discharge** card and `/map` compact card under the map; labelled modelled, not an official gauge reading |
| Coastal / sea-level context (Feature 4) | **Live model** — Open-Meteo Marine API via public `/api/water/coastal` for coastal points only (30-min cache; `live_open_meteo_marine`); **Inland — sea-level not applicable** (with coast distance) or **Outside coastal coverage**; **Unavailable** on outage | Dashboard **Coastal & sea level** card and `/map` compact card under the map; labelled not an official coastal or tsunami warning; no numbers for inland cities |
| Weather current + 7-day daily forecast + grid elevation (Feature 4) | **Live** — Open-Meteo via public `/api/weather/current` and `/api/weather/forecast` (shared 10-min cache; fallback labelled) | Water cards use `elevation_m` for the inland grid-elevation note; endpoints are available to clients |
| Official river water level / gauge, tide gauge, tsunami warning | **Not connected** — no government gauge, tide-gauge or warning feed is integrated | Never shown; Feature 4's modelled cards say so and invent no official reading |
| Flood-risk score | **Prototype** — rainfall-point heuristic, not a gauge or official warning | Dashboard risk card, map |
| Live All-India alerts & timeline | **Live / real** — NDMA SACHET alerts, live Open-Meteo rainfall/weather updates and real backend events | `/alerts` live feed with source badges; `/timeline` source/timestamp badges and safety note; seeded sample timeline rows hidden |
| Automated flood/heavy-rain risk signals | **Live automated / derived** (`automated_live_risk`) — Open-Meteo 24 h rainfall + live NDMA SACHET / Open-Meteo alerts | Dashboard **Recent flood reports** and `/map` only when no real community report matches the area; labelled **Automated live risk** / **Automated live risk signal** and explicitly not a user report or official warning |
| Legacy sample alerts, seeded reports, shelters | **Sample / simulated** (`sample_prototype`) | Sample shelters are labelled **Sample** / **Sample data**; seeded sample reports are hidden from the report feed, dashboard, local map and route hazards; legacy `/api/alerts` sample feed stays hidden (**Simulated** / **Not an official broadcast** when accessed directly) |
| Landing hero preview card | **Live weather** — Open-Meteo via public `/api/weather/live` (default ward; shared 10-minute cache) | **Live** / **Cached** / **Fallback estimate** badge; temperature, rain and humidity are live, only the ward map graphic is a stylised illustration |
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

`register`, `login`, `verify-email-otp` and legacy `verify-email` return this shape. `verification_required` is `user.email_verified === false`; `verification_email_sent` says whether the provider actually accepted the signup email (always `false` when no provider is configured); `resend_after_seconds` is the remaining resend cooldown (`0` once verified or after the cooldown elapsed).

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

- **10 sample flood reports** (4 verified, 5 unverified, 1 rejected), all `data_label: "sample_prototype"`, `user_id: null`, with descriptions ending "(… Sample report for prototype display.)". They remain in seeded databases for backward compatibility, but are excluded from `GET /api/reports`, dashboard `recent_reports`/`reports_summary`, local map pins and safe-route hazard flags; when an area has no real user report, the dashboard/map show labelled live automated risk signals instead.
- **18 sample timeline events** covering all five event types (alerts, rainfall updates, community reports, risk changes, admin updates) around Patna and its localities, all `source_label: "sample_prototype"`, and every seeded title starts with "Sample". They remain in seeded databases for backward compatibility, but `GET /api/timeline` excludes `sample_prototype` rows so they are never shown on the live timeline.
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
- **Feature 3 tables also start empty:** `sos_events` has no seeded rows — it only holds SOS and "I'm Safe" check-ins you trigger (one row per check-in with the honest email-delivery outcome). The **Safe Shelter Finder** directory is **static data** in `backend/app/services/safety_directory.py`, not database rows: **42 reference locations across 18 Bihar districts** (every row `data_label: "reference_directory"`, `capacity: null` / `capacity_status: "not_published"`, `operational_status: "not_verified"`, `is_official_list: false`) plus **12 published helplines** (11 callable; the SDRF row has no number). The 18 Phase 2 sample shelters in `/api/shelters` remain separate `sample_prototype` rows and are untouched.
- **Seeded accounts are verified:** the admin and demo accounts are created with `email_verified: true`; accounts that already existed before email verification was added are grandfathered as verified by the startup migration, so nothing changes for existing demo flows.
- Re-running `python -m app.utils.seed` never duplicates or overwrites these rows (only `sample_prototype` shelter `updated_at` timestamps are refreshed to minutes ago so demo entries stay current). Community reports you submit are stored separately with `data_label: "user_submitted"`; saved dispatches, circle members/statuses and help requests belong to the account that created them and are never shared with other users.

---

## Frontend notes

- **Theme (light editorial):** warm paper and cream surfaces (`paper` `#f6f4ef`, `paper-light` `#fbfaf7`, `paper-dark` `#ece8df`) with crisp ink typography (`ink-950` `#141816`, `ink-600` `#3f4a44`), hairline ink borders and deep emerald/forest-teal accents (`brand-700` `#0f4c3a`, `brand-600` `#135d47`). Hues stay semantic but toned for daylight: green/emerald for open and verified, amber `#c9852b` for watch/low, coral `#c25b48`/rose for high severity, blue `#3b6f95`/indigo `#2f6f6a` for destination and info. Body text uses **Plus Jakarta Sans** (with Noto Sans Devanagari for हिंदी) and display headings use **Newsreader** (with Noto Serif Devanagari). `tailwind.config.js` exposes the tokens (`paper`, `ink` 50–950, `brand` 50–950); legacy `navy`/`surface`/`cyan`/`electric-*` names are aliased or remapped to the same editorial palette so existing utilities stay on-theme. **Component tokens** in `index.css`: `.glass-card` / `.glass-panel` are frosted light sheets (`bg-white/80` for `.glass-card`, `bg-white/85` for `.glass-panel`, `backdrop-blur-xl`, top inset highlight, soft diffused shadow); `.glass-dark` is a deep emerald surface; `.btn-primary` is a deep emerald pill with cream text, inset highlight, hover sheen and pressed inset shadow; `.btn-secondary` / `.btn-ghost` / `.btn-danger-soft` / `.btn-on-dark` / `.btn-light` cover light and dark contexts; `.chip-toggle` renders `aria-pressed` pills with an emerald tint; `.input-field` has a white fill, hover border and emerald focus ring; `.eyebrow` / `.badge-pill` (semi-solid cream `rgba(251,250,247,0.92)` pill with hairline border and dark ink text), `.text-gradient` (emerald → sea-teal, deepened for contrast on cream) and `.section-title` (Newsreader) set the editorial hierarchy; `focus-visible` rings cover buttons, links, inputs, selects, summaries and tab controls, with `ring-offset-paper`. `ShelterCard` uses `card-interactive` for hover lift. `color-scheme: light` is set so native controls and scrollbars follow the paper theme.
- **Location state:** `LocationContext` holds the active location `{kind: 'preset'|'saved'|'gps'|'search', areaName, label?, lat, lng}`, persisted in `localStorage` under `jalsanket_location_v1`. On first login the user's primary saved location is picked automatically; on logout saved locations are cleared and a saved active selection reverts to the Patna preset. GPS is requested only when the user taps a location button (the report and route pages call `navigator.geolocation` directly and do not overwrite your active location).
- **Data fetching:** `useWeatherOverview` fetches `/api/weather/overview` whenever the active location or language changes (and on manual refresh), keeping the previous payload visible while refreshing. **Feature 2:** `useAlerts` (Dashboard) loads `/api/alert-engine/active` and evaluates `/api/alert-engine/evaluate` for the active location, deduplicating in-flight requests and keeping state for the panel; the Dashboard `Refresh` button refreshes it alongside the weather data. **Step 2:** `useLiveWeather` calls the public `/api/weather/live` endpoint — with the active location's `lat`/`lng`/`area_name` on the dashboard, or with no coordinates (default Bhagalpur / Ganga riverside ward) on the landing strip — and exposes `{ live, loading, refreshing, error, refresh, usingDefaultZone, hasLive }`. The dashboard `Refresh` button refreshes both the overview and live weather. **Feature 4:** `useWaterContext` fetches the public `/api/water/river` and `/api/water/coastal` endpoints in parallel for the active location (independent settlement, reset on location change, exposes `refresh` used by the Retry buttons).
- **Live weather UI (Step 2):** `LiveDataBadge` renders a green **Live Data** pill (`data-live-state="live"`) only when `is_live` is true, an amber **Fallback estimate** pill (`data-live-state="fallback"`) otherwise, and a muted loading pill while the first request is in flight. `LiveWeatherStrip` (landing, `#live-weather-strip`) and the dashboard's **Live weather & rainfall** card (`#live-weather`) show the area (localised default-zone name when no location is selected), temperature, rain last/next 24 h, humidity, wind, updated time, cache-vs-fresh note, condition/timezone, the fallback reason when applicable, Open-Meteo CC BY 4.0 attribution and (on the dashboard) the Feature 4 water-context cards in place of the old static river-gauge **Not connected** row. The Temperature and Rain metric cards also carry a `LiveDataBadge` and prefer the live payload, falling back to the overview weather. The reload button uses the label **Reload live data** (not "Refresh") to keep the existing Refresh control unique for automated tests. `LiveDataBadge` also accepts `partial` → an amber **Partly live** pill (`data-live-state="partial"`), used by the flood-risk source card. **Feature 4:** the card renders `WaterContextCards` above the Open-Meteo attribution link instead of the old static river-gauge **Not connected** row — a **River discharge** card and a **Coastal & sea level** card with independent `data-water-state` = `loading | live | unavailable | inland | not-applicable | error` and `data-water-badge` pills (deliberately **not** `data-live-state`, so weather `LiveDataBadge` contracts stay intact), loading skeletons, error copy and ≥ 44 px **Retry** buttons.
- **River discharge & coastal / sea-level cards (Feature 4):** `WaterContextCards` is rendered inside `#live-weather` on `/dashboard` and as a compact card in `/map`'s responsive two-column row under the map, beside the reference photo gallery (`section[aria-label="River discharge & coastal context"]`; no map markers or layers are added, so 28 `.js-pin` stays intact). River card: **Live** badge + today's modelled discharge, 7-day peak with date, outlook day count (from `daily.length`), source line and the modelled-not-a-gauge note; **Unavailable** state (no numbers) with **Retry** and the note; error state with **Retry**. Coastal card: **Inland** badge + "Inland — sea-level not applicable" + "About {distance} km from the nearest coast" + optional "grid elevation about {value} m" (from weather `elevation_m`) + inland note; **Not applicable** badge + "Outside coastal coverage"; **Live** badge + Sea level (MSL), Wave height, Wave period, Wave direction, Observed time (local) and the not-an-official-warning note; **Unavailable** and error states with **Retry**. Both cards expose `data-water-context`, `data-water-card="river"|"coastal"` and `data-water-badge`; strings live under `water.*` in English and हिंदी.
- **Flood-risk map (Feature 1, `/flood-risk`):** `FloodRiskMapPage` is a protected route rendered inside `AppLayout` with breadcrumbs, an eyebrow/title, a **Reload risk data** button (disabled while loading; label **Reloading…** while busy), and `FloodMapTabs` (**Local map** `/map` ↔ **Bihar risk map** `/flood-risk`, `role="group"` links with `aria-current="page"` on the active view). `useFloodRisk` calls the public `GET /api/flood-risk/districts` once, keeps previous data while reloading and exposes `{ data, loading, refreshing, error, refresh }`; a first-load failure shows an honest error panel with **Try again**, while a later refresh failure keeps the last good map/list and shows a stale-data banner with retry.
  - `MapView` gained a `zones` prop (Leaflet `L.circle` layer rendered under polylines/markers with `className="js-risk-zone js-risk-zone--<level>"`, fill colours from `DISTRICT_RISK_TONES` at 0.18–0.30 opacity, 30 km radius, weight 1.6 / 2.2 critical, clickable only when it has a popup) and a `district` marker kind (30 px pin with the district glyph, `zIndexOffset` 400, `title` = district name, `.js-pin--district`); the existing `/map` marker, polyline and popup behaviour is unchanged, so the default local map still shows exactly 28 `.js-pin` markers.
  - The initial map view is centred on Bihar (`{25.7, 85.75}`, zoom 7) and fits the district pins; a **Locate me** button sits over the map next to the source pill (`Live Data` / `Partly live` / `Fallback estimate` + loading pill). A GPS pin is `.js-pin--user.js-pin--pulse` with key `gps-me` and a popup showing formatted coordinates (`25.610° N, 85.140° E`), accuracy (`≈ 25 m`) and a privacy note; permission denial, unavailable position, timeout (10 s) and missing `navigator.geolocation` each show a plain-language alert and leave the risk map intact.
  - The sidebar has four cards: **Risk data source** (badge, `{live} of {total} districts use live Open-Meteo weather` summary, fallback-district sentence when any failed — `1 district(s) could not be refreshed…` — timestamp, cache note explaining the 10-minute cache), **Risk levels** legend (Low · green, Moderate · yellow, High · orange, Critical · red, with live counts), **Districts ({count})** sorted Critical → Low then score, then name (each row is a full-width ≥ 56 px button showing the risk badge, localised district name, last/next 24 h rain and a **Fallback** chip when the district is not live; `aria-label` = `Focus {name} on the map — risk level {level}`; selecting a row flies to the district and opens its popup), and the **Prototype, not an official warning** disclaimer with Open-Meteo attribution plus links to `/map` and `/dashboard`.
  - District popups (`buildDistrictPopupHtml`, `data-district-popup="<id>"`) show the eyebrow, localised district name, coloured risk badge, **Prototype** badge and a **Fallback estimate** chip when the district is not live, a two-column grid (rain last 24 h, rain next 24 h, peak hourly next 24 h, conditions now, temperature, last updated), a live or fallback note, and the rainfall-threshold disclaimer. GPS popups use `data-gps-popup="true"`. `index.css` adds `.js-risk-zone` hover/focus fill/stroke emphasis and scales district pins to 0.76 on phones (0.88 on hover/focus).
- **Map:** plain Leaflet wrapper (`MapView.jsx`, no react-leaflet) with custom `L.divIcon` pins (`user`, `shelter`, `report`, `start`, `end`, `hazard`, `pin`), SVG polylines for route alternatives, daylight OpenStreetMap tiles lightly desaturated (`saturate(0.82) contrast(1.02) brightness(1.02)`) to sit calmly on the paper canvas, paper-glass zoom/attribution controls and light popups (`.js-popup*`) with ink text, escaped popup HTML and `data-nav` links routed through React Router. Map containers use `isolate`/`overflow-hidden` so Leaflet panes never break page layout. Zoom buttons are 44 px touch targets. Feature 4 adds the compact `WaterContextCards` (`compact`) in a responsive two-column row under the map beside the `PhotoSlider`; no map markers or toggles are added.
- **Shelter locator (`/shelters`):** the page sends the active location's `lat`/`lng` to `GET /api/shelters` and uses the backend's `distance_km` (haversine); a client-side haversine is only a fallback. It keeps shelters with `distance_km <= 100` (`NEARBY_RADIUS_KM`) and, when none qualify, shows the nearest 6 (`FALLBACK_NEAREST_COUNT`) with the amber notice "No shelters are listed within {radius} km of {location}. Showing the nearest {shown} instead — they may be far away." A radius chip shows "Within 100 km of {location}", the count line reads "Showing X of Y shelters", and the sort note reads "Operational, full, then standby shelters, nearest to {location}." A shelter opened with `?focus=<id>` is always kept. Changing the active location (preset, saved, GPS or search), the status filter or the text search re-filters immediately and sends the same coordinates with the request, so displayed distances always match the location shown. The sample banner names all four cities. Derived statuses are shown as **Operational** (`is_operational=true`, spaces > 0 or unknown), **Full** (operational with 0 spaces) and **Standby** (not operational). Relative timestamps use `Just updated` for under a minute and `Updated X min ago` / `X h ago` / `X d ago` otherwise, re-rendering every minute and after every refresh/save. **Refresh** re-fetches without blanking the list; the admin-only **Update status / capacity** dialog validates non-negative whole numbers, operational-space and capacity rules, saves via `PATCH /api/shelters/{id}`, keeps the row's `distance_km`, and shows a confirmation notice. Regular signed-in users do not see the update control and the backend rejects their update requests with 403. The backend keeps `data_label` unchanged (updates do not pretend to verify a sample address) and adds no database column — `status` is derived and `updated_at` is refreshed on every save. Re-running `python -m app.utils.seed` refreshes the illustrative sample timestamps to minutes ago while preserving saved status/capacity values, so demo cards show `Just updated` / `Updated X min ago` rather than `Updated 5 d ago`.
- **Report page (`/report`):** client-side validation mirrors the API limits; the map pin defaults to your active location and moving it by click auto-fills the area name with coordinates until you edit the area field. Photos are read with `FileReader` as a data URL, previewed, uploaded to `/api/reports/photo` first, then attached to the report via `photo_url`; thumbnails in **My submitted reports** are resolved against the API origin with `resolveMediaUrl()`.
- **Safe routes page (`/routes`):** start and destination endpoint cards (`EndpointCard`) use a free-text **combobox** (`#route-start-search` / `#route-destination-search`, `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, and `aria-controls` pointing at `route-start-search-listbox` / `route-destination-search-listbox` while the list is open) that queries `GET /api/routes/geocode` after a 450 ms debounce (`SEARCH_DEBOUNCE_MS`; 2 characters minimum, `MIN_SEARCH_LENGTH`) and lists up to 6 suggestions as `…-listbox-option-N`. ArrowUp/ArrowDown move the active option (tracked with `aria-activedescendant`), Enter selects it, Escape closes the list and restores the previous text; there are loading, "No matching places found in India…" and "Place search is unavailable right now…" states, and stale responses are ignored. Choosing a suggestion sets that place's label and coordinates (`data-preset="custom"` on the `[data-endpoint]` wrapper). Below each field, **Quick locations** chip rows (`data-preset-id`, `.chip-toggle` with `aria-pressed`) keep the 13 presets one tap away, alongside **Pick on map** (crosshair cursor, one click sets a "Map pin · lat, lng" endpoint) and **Use current location as start**; a swap button exchanges the endpoints and the 44 px clear button inside the field (`aria-label` "Clear text and keep the current location", showing a spinner while searching) empties the text without changing the chosen point. An attribution line links to OpenStreetMap copyright. Any endpoint change clears stale results. Results list alternatives as selectable cards (`aria-pressed`) with a Recommended badge, distance, duration and hazard chip; the selected route is drawn thicker (emerald/teal, or orange/coral when it passes near a reported hazard), other alternatives are dashed, and flagged hazard pins use amber (low/moderate) or coral (high). Start and destination pins are teal and blue. A compact **Weather & rainfall** card (`[data-route-live-context]`) sits above the results and shows each selected point (`[data-point-weather="start"]` / `"destination"`) with its live Open-Meteo temperature, condition and rain now from `GET /api/weather/current`, a **Live Data** / **Cached data** / **Fallback estimate** badge, an updated timestamp and Open-Meteo attribution, with loading, unavailable + **Try again**, and per-coordinate caching so a moved point never shows the previous place's numbers. Under the subtitle sits one concise awareness note (no bulky disclaimer banner). The hazard panel shows **Clear on reported hazards** with a **0 nearby hazard reports** chip (or the flagged-hazard list with a count chip) and alternative cards use the same **0 nearby hazard reports** pill.
- **Timeline page (`/timeline`):** vertical spine with colour-coded type nodes (alert amber, rainfall sky, report rose, risk change indigo, admin update emerald); filter pills and a 350 ms-debounced area search call `GET /api/timeline`; stale responses are ignored. Cards show the live source badge (**NDMA SACHET**, **Open-Meteo live weather**, **Open-Meteo rainfall signal**, **Community report**, **System-generated**), the event timestamp, and a concise note explaining the live sources and that this is not an official warning service (follow NDMA SACHET and local authorities; call 112 in an emergency). Community reports carry an Unverified note; seeded sample events are not returned.
- **Alerts page (`/alerts`):** loads `GET /api/alerts/live` (with `severity`, `q`, `limit`, and `refresh=true` on manual Refresh) plus `GET /api/alerts/dispatches` and `GET /api/circle`. One concise note banner states the feed is not an official warning service, to follow NDMA SACHET / local authorities and call 112, and that dispatch previews send nothing. The feed card (`section[data-source]`) shows the source name, a Live / Unavailable badge, a Cached / Cached snapshot chip, the last-updated timestamp with relative time, an external link to the source feed and a fallback note when SACHET is stale/unreachable or both sources fail. Filters: severity pills (All / Low / Moderate / High, `aria-pressed`) and a 350 ms-debounced location/keyword search (`#alerts-location-search`, with clear and Search buttons); the count line follows the server count. Each alert card (`article[data-alert-ref][data-severity][data-source]`) shows severity and type chips (flood, rainfall, waterlogging, road blockage, weather, geological, advisory), issue time, title, warning message, area, issuer (`Issued by …`) and validity end when present. States: loading skeleton, error + Try again, **Live alerts are unavailable** (explicit empty state when both sources fail), and filter-aware empty state with **Clear filters**. The per-alert **Simulated dispatch preview** panel has SMS / Voice call choices, recipient checkboxes (you — pre-ticked when your account has a phone; circle members with phones, with a hint and link to `/family` when none), a save button posting to `/api/alerts/live/{ref}/dispatch`, and a saved confirmation showing masked recipients + preview text. The **Saved dispatch previews** history lists newest first with channel, `Simulated · not sent` status, alert title, issuer when present, masked recipients, preview text and saved time; reopening a panel shows the latest saved preview for that `alert_ref`. Load failures show an error card with **Try again**; history errors are reported separately without hiding the alerts.
- **Family Safety Circle (`/family`):** your own check-in card (four `aria-pressed` status buttons Safe / Need help / Evacuating / Unknown, optional note, **Save check-in**, last-updated line or "never checked in") and the member list (`N of 30`). **Add member** form validates name, relation, optional phone (7–15 digits, optional `+`), optional **email** (validated only when filled; inbox hint explains verified contacts receive High/Critical alert emails), area and contact note; member cards show a status badge, masked phone (`******3210`), area, contact note, last-updated time, an inline status + note update form, inline edit form, and a two-step **Remove → Confirm remove** action. An empty state explains what the circle is for. Status saves show a **Status saved** confirmation that clears on manual refresh. **Feature 2 email opt-in:** when a member has an unverified email the card shows the masked address (`m***@example.com`), a badge (**Email not verified** / **Verification sent** / **Email verified**, `data-role="member-email-badge"` with `data-email-status`), and a `type="button"` **Send verification email** / **Resend verification email** button (`data-action="send-member-email"`, ≥ 44 px, disabled with a countdown after a send or `429 resend_cooldown`). Feedback is honest for success (`Verification email sent to m***@example.com…`), not configured (`503`), failed (`502`), cooldown (`429`), network and generic errors; the raw backend message is never shown. After a `400 already_verified` the badge flips to verified and the action block hides. Verified members show only the **Email verified** badge (no send button). Changing the email via inline edit resets the badge to unverified and brings the send button back.
- **Emergency SOS & Safe Shelter Finder (`/emergency`, Feature 3):** a protected page linked from the Dashboard entry strip (`data-role="emergency-entry"`, placed above `#modules` and outside it so `#modules a.glass-card` stays 10 for users / 11 for admins) and from a strip after the honest note on `/family` (`data-role="emergency-entry-family"`); the desktop and mobile navigation lists are unchanged. Sections: **quick dial** (`[data-role="quick-dial"]`, five `a[data-call]` `tel:` buttons 112 / 108 / 1070 / 100 / 101), the **Emergency SOS / I'm Safe** panel, the **Safe Shelter Finder** (`#district-filter` `<select>`, `[data-action="directory-gps"]`, `article[data-camp-id]` cards with `[data-role="camp-capacity"]` "Not published", `[data-role="camp-operational"]` `data-status="not_verified"`, `[data-role="camp-distance"]` and a Google Maps link) and **Helplines** (`article[data-helpline-id]` cards, 11 `a[data-call]` `tel:` links; the SDRF card has `data-callable="false"`, no call link and `emergency.helplines.unverifiedText`). The SOS panel shows the own safety status (`[data-role="sos-safety-status"]` `data-status`), an optional GPS card (`[data-role="sos-gps-status"]` `data-gps-status` = idle / requesting / captured / denied / unavailable / timeout; captured shows rounded 5-decimal coordinates + accuracy and a **Remove location** button), a single optional message `#sos-message` (`maxlength=300` with an `n/300 characters` counter), the **Emergency SOS** opener, the **I'm Safe** button, cooldown cards (`[data-role="sos-cooldown"]` / `safe-cooldown`, each SOS one carrying a `tel:112` link), an honest result card (`[data-role="sos-result"]` with `data-event-type`, `data-delivery-status`, delivery copy and recipient list `[data-role="delivery-recipients"]`) and `[data-role="sos-history-list"]` showing the newest 5 check-ins with masked recipients. The confirmation dialog `[data-role="sos-confirm-dialog"]` is rendered only while open (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`/`aria-describedby`), focuses **Cancel** on open, traps Tab/Shift+Tab, closes on Escape or a backdrop mousedown (unless the SOS request is in flight; the backdrop mousedown default is prevented so focus restore sticks), restores focus to the opener, previews type / message / location / masked recipients (`[data-role="modal-recipients"]`), shows the **Call 112** `tel:112` CTA (`[data-role="modal-call-112"]`), disables Confirm with a countdown and `[data-role="modal-cooldown"]` while the SOS cooldown is active, shows `[data-role="modal-email-unconfigured"]` when email is not configured, and keeps the dialog open with `[data-role="modal-error"]` on a failed send so you can retry. A `429` closes the dialog and shows `[data-role="sos-action-alert"]` with the wait time and (for SOS) a Call 112 link; other errors keep the message and GPS for retry. Server-side status/directory load failures show honest error cards with **Try again** (`[data-role="sos-load-error"]`, `[data-role="camps-error"]`). All controls are ≥ 44 px tall; tested at 390 px in English and हिंदी with no horizontal overflow.
- **Alert engine panel (`#active-alerts` on `/dashboard`, Feature 2):** `useAlerts` loads `GET /api/alert-engine/active` for the active location, then calls `POST /api/alert-engine/evaluate` unless a fresh stored alert already covers the area; `Refresh` / **Re-check now** force a fresh evaluation. `ActiveAlertsPanel` exposes `data-alert-state` = `loading | unavailable | error | active | clear | fallback`, `data-alert-level` = the top active level (or the evaluated live level when clear; blank for fallback) and `data-alert-live`. It shows the checked area, live level badge, evaluated rainfall, observed vs forecast 24 h values and the basis sentence, source badge (`LIVE OPEN-METEO` / `FALLBACK ESTIMATE`), checked time, active alert cards with level/rainfall/basis/triggered/updated/expires/last email status, level-specific safety tips (4 each for High and Critical), a fallback note when Open-Meteo is unreachable (never an alert level, no alert email), an honest error card with **Try again** (stale stored alerts stay visible with a warning), and the prototype disclaimer. The **Test Alert** box posts to `/api/alert-engine/test`, shows a sending state (button disabled), renders the simulated High 42 mm result with honest status (`sent` / `partial` / `failed` / `unconfigured`), provider, masked recipients, the "not a real alert" notice and any cooldown countdown from `test_cooldown_seconds`; `429 test_alert_cooldown` shows a localized wait message and restarts the countdown from `retry_after_seconds`. Neither the raw backend `note` nor raw provider errors are displayed.
- **Help Requests (`/assistance`):** the top note has the `tel:112` and `tel:108` buttons and a link to `/guide`. The form uses `aria-pressed` buttons for need type and severity, a number input for people (1–500, whole numbers), area, optional location details and details textarea; validation mirrors the API. **Your requests** has status filter pills (All / Open / Resolved / Cancelled) with counts, per-card status badge + meaning line, timestamps, and **Mark resolved** / **Cancel request** / **Reopen** actions (no confirm dialog; the action saves immediately and updates the card with an inline confirmation). Reload keeps the list; when a write fails an inline alert is shown without losing the loaded list.
- **Emergency Guide (`/guide`):** five-section layout with jump chips (`#helplines`, `#before`, `#during`, `#after`, `#checklists`) and `scroll-mt-24` / `scroll-padding-top` so anchored headings are not hidden under the fixed header. Helpline cards expose `data-helpline` and `a[data-call][href="tel:<number>"]` buttons (44 px tall, `aria-label` "Call <name> at <number>"). Checklists are plain controlled checkboxes: ticks are written to `localStorage` under `jalsanket_guide_checklists` as `{ kit: { <id>: true }, evacuation: { <id>: true } }`, sanitised on load against the known item ids; progress bars are `role="progressbar"` with `aria-valuenow`/`aria-valuemax`, and **Reset** disables itself when nothing is ticked. Nothing is sent to the server.
- **Charts:** Recharts `ComposedChart` with rainfall bars and a chance-of-rain line inside a fixed-height responsive container; the chart note states whether the data is live Open-Meteo or a fallback estimate.
- **Responsive:** mobile-first single column with a hamburger drawer, 2-column grids on tablet, multi-column grids up to `max-w-7xl` on desktop; interactive controls are at least 44 px tall; animations respect `prefers-reduced-motion`. Tested at 320, 375, 768, 1024 and 1440 px in both languages.
- **Email verification:** new sign-ups start unverified. After sign-up the page shows *"Check your email for a 6-digit code"* with a single clean 6-digit OTP input (`inputMode="numeric"`, `autocomplete="one-time-code"`), a **Verify email** button with a synchronous double-submit guard, a **Request a new code** button and a 60-second cooldown (disabled while the timer counts down, m:ss); the server's `429 resend_cooldown` restarts it and is the source of truth across refreshes. The same `OtpVerificationForm` powers `EmailVerificationPending` (signup panel and `EmailVerificationGate`) and `/verify-email`: signed-in users only enter the code; signed-out visitors enter their account email plus the code; resend requires a signed-in session. Entering the correct code calls `POST /api/auth/verify-email-otp`, applies the fresh session and unlocks the intended route (signup navigates to the dashboard, the gate unlocks automatically, `/verify-email` shows the success panel with **Go to dashboard**). Errors are specific and bilingual: incomplete code, invalid/already-used code, expired code, too many incorrect attempts (`429 too_many_attempts`), IP rate limit (`429 rate_limited` with retry seconds), network and generic failures. Signing in while unverified is allowed but lands on the verification prompt (`EmailVerificationGate`) in place of the protected module, with the intended URL kept in the address bar; the prompt re-checks on window focus, so verifying in another tab unlocks it. With no provider configured, the panel says so plainly (no fake "email sent" message) and no code is shown or logged. Legacy `/verify-email?token=…` links from older emails still verify through the legacy state (verifying → success or a clear error). Verified users visiting `/login`, `/signup` or `/verify-email` are redirected/offered a shortcut to their home. UI strings live under `auth.verify.*` in both locales (EN + हिंदी).
- **Forgot password (`/forgot-password`):** step 1 (`data-forgot-password="email"`) asks for the account email, validates it locally (EN/हिंदी) and calls `POST /api/auth/forgot-password` with the current UI language; on success it always advances to step 2 (`data-forgot-password="reset"`) with the same generic "if an account exists…" copy, never revealing whether the email is registered. Step 2 has a single 6-digit numeric OTP input (`inputMode="numeric"`, `autocomplete="one-time-code"`), **New password** and **Confirm new password** fields (shared `PasswordInput`, sign-up password rules, synchronous double-submit guards), a **Reset password** button, a **Resend 6-digit code** button disabled during the 60-second m:ss countdown (`data-testid="reset-resend-cooldown"`, restarted from the server's `resend_after_seconds` or a `429` retry hint), a **Use a different email** action and links back to `/login` that carry the email in router state. Errors are specific and bilingual: incomplete/invalid/expired code, too many incorrect attempts, IP rate limit with seconds, malformed input, network and generic failures; resend success shows an inline status notice. A successful reset calls `logout()` (clearing any locally stored JWT, which the backend has already revoked) and shows the success panel (`data-forgot-password="success"`) with **Go to login** (email prefilled) and **Back to home**. `/login` gains a **Forgot password?** link next to the password field and prefills the email passed back from the reset flow. Both cards use the existing `glass-panel` auth styling and are fully EN/हिंदी.
- **i18n:** every visible string lives in `src/locales/en.json` and `src/locales/hi.json` with identical keys, `{placeholder}` names and LF line endings (**1,755 keys per locale**). **Feature 2** strings live in `alertsEngine.*` (Dashboard panel, thresholds, levels, safety tips, fallback/error/clear states, Test Alert results and cooldown) and `verifyCircleEmail.*` (public verification landing page), plus new `circlePage.form.email*` / `circlePage.member.email*` keys and the extended `circlePage.note` sentence about optional emails and alert notifications. **Feature 3** strings live in the `emergency.*` namespace: page chrome (`eyebrow`, `title`, `subtitle`, breadcrumb), `quickDial.*` (title, note, aria-label templates, items for 112 / 108 / 1070 / 100 / 101), `entry.*` (Dashboard strip and Family Circle cross-link), the full `sos.*` tree (notes, status, roles, delivery statuses / hints / counts / `failedTag`, GPS states, validation and error copy, modal, history) and `camps.*` + `helplines.*` (kinds, field labels, capacity / operational labels, all 12 helpline items with descriptions, categories, badges, call-link aria templates, source and honesty notes). Dynamic `emergency.*` lookups (roles, helpline items, categories) use `translated(t, key, fallback)` so a missing key can never crash the page. `useLanguage()` exposes `t(key, vars)`, `language`, `setLanguage` and `toggleLanguage`. The language choice is stored in `localStorage` under `jalsanket_language`; when signed in it is also saved to the account and restored at login. Phase 4 strings live in the `alertsPage`, `circlePage`, `helpPage` and `guidePage` namespaces; `common.phase4` marks the phase everywhere. Final-polish strings live in `shelters.*` (`radiusChip`, `fallbackNotice`, `sortNote`) and `routesPage.search.*` (`suggestions`, `searching`, `empty`, `error`, `attribution`, `attributionLink`) plus `routesPage.quickLabel`, `startSearchLabel`, `startSearchPlaceholder`, `destinationSearchLabel`, `destinationSearchPlaceholder` and `searchClear`; the obsolete `routesPage.startSelectLabel`, `destinationSelectLabel` and `customPoint` keys were removed. The route-page polish replaced `routesPage.disclaimerTitle`, `disclaimer`, `disclaimerNote` and `planner.sampleAreaNote` with `routesPage.awarenessNote`, added `routesPage.liveContext.*` (`eyebrow`, `title`, `source`, `unavailable`, `rainNow`, `noRain`), `results.zeroHazards`, `results.clearContextNote` and `results.resetText`, and refreshed the hazard/empty/route-source copy in both locales. Email-verification strings live in `auth.verify.*` (45 keys, expanded for the 6-digit OTP flow: code label/placeholder, Verify/Verifying, incomplete/invalid/expired/too-many-attempts/generic errors, resend countdown and resend-requires-login copy). Feature 1 strings live in `floodRisk.*` (70 keys: page chrome, source card, legend and level names, district rows, popups, Locate-me button and GPS fallbacks, tabs, errors) plus `weather.liveData.partialBadge` (**Partly live** / **आंशिक लाइव**, used by the shared `LiveDataBadge`). **Feature 4** adds the `water.*` namespace (eyebrow/title/subtitle, loading/retry/error copy, river card labels/notes/unavailable/error, coastal card labels/notes and badges for live/inland/outside-coverage/unavailable/error) and removes the now-unused `weather.liveData.riverGauge*` keys. Password-reset strings live under `auth.forgot.*` (33 keys: step labels, titles/subtitles, buttons, OTP and password fields, cooldown notice, resend/change-email actions, success panel and all validation/error copy) plus `auth.login.forgotPassword`. Both locales carry the same key count (1,800 each after the live timeline update; 1,755 each after the forgot-password flow; 1,721 after the pending-signup update; 1,719 after the email-OTP update; 1,707 after Feature 4; 1,671 after Feature 3; 1,479 after Feature 2, including 70 `floodRisk.*` keys from Feature 1). The editorial landing refresh added `landing.quickRail.*`, `landing.metrics.*`, `landing.advisory.*`, `landing.quickCard.*` and `landing.disclaimer`. The Step 2 live-data pass added `weather.liveData.*` (29 keys including `partialBadge`) and `landing.liveWeather.*` (12 keys). UI chrome on the Phase 4 pages is fully translated, while stored user/seed content (alert titles and messages, timeline events, areas, names and notes you type) is displayed as stored. The backend composes simulated dispatch preview text in the account's `preferred_language`, so a saved preview after switching to हिंदी uses the Hindi simulated marker.
- **Sessions:** the JWT is stored in `localStorage` under `jalsanket_token`. A `401` from any endpoint other than login/register clears it and returns the user to the guest state. The session payload's `user.email_verified` drives the verification gate; the backend remains the authority and rejects every module endpoint with `403 email_not_verified` until the email is verified. `AuthContext` exposes `isVerified`, `verificationRequired`, `resendVerification()`, `fetchVerificationStatus()`, `verifyEmailOtp({ email, otp })` (used by the OTP form; applies the fresh session returned by the backend), `forgotPassword({ email, preferredLanguage })`, `resetPassword({ email, otp, newPassword })` and the legacy `verifyEmail(token)` kept for old emailed links. Because unrelated signed-in sessions remain unaffected, only the resetting account's tokens stop working (its `ver` claim no longer matches `users.token_version`).

### Frontend scripts

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the Vite dev server on <http://localhost:5173> |
| `npm.cmd run build` | Production build into `frontend\dist` |
| `npm.cmd run preview` | Preview the production build |
| `npm.cmd run lint` | Run Oxlint |

### Troubleshooting

- **"Request a new code" says email delivery isn't configured** — expected until a provider is configured. Add either `RESEND_API_KEY` (plus `EMAIL_FROM_EMAIL` and optionally `EMAIL_PROVIDER=resend`) or the `SMTP_HOST` / `SMTP_PORT` / `SMTP_USERNAME` / `SMTP_PASSWORD` group (plus `EMAIL_PROVIDER=smtp`) to `backend\.env` and restart the backend; see [Email verification delivery](#email-verification-delivery). No verification code is ever printed to the log or shown in the app for development.
- **Signed up but no verification email arrived** — check the backend startup log (`Email delivery is configured via …` vs `Email delivery is not configured`), and look for `Email delivered via <provider> to <address>.` (delivery accepted by the provider) or a logged failure kind (`timeout`, `unreachable`, `rejected`, `delivery`) from `jalsanket.email`. With a provider configured, check spam, confirm `EMAIL_FROM_EMAIL` matches the mailbox/domain the provider allows (Gmail requires the authenticated account or a verified "Send mail as" alias; Resend requires a verified domain or `onboarding@resend.dev`) and that `SMTP_USERNAME` / `SMTP_PASSWORD` (a Gmail App Password, not the normal password) are correct. You can request a fresh code after the 60-second cooldown; each new code invalidates the previous one.
- **A verification code is rejected, expired or locked** — codes last 10 minutes (`EMAIL_VERIFICATION_EXPIRE_MINUTES`), only the newest code for an account works, and `EMAIL_OTP_MAX_ATTEMPTS` (default 5) wrong guesses lock that code with `429 too_many_attempts`. Sign in as that account and use **Request a new code** to get a fresh one (this also resets the wrong-guess counter). Re-entering a code after the account is already verified is harmless and returns success.
- **Existing account suddenly asked to verify** — shouldn't happen: the startup migration marks every pre-existing account (and the seeded admin/demo accounts) as verified. Only accounts created after the migration start unverified.
- **Test Alert says "not configured" or is disabled in the panel** — expected when no email provider is configured on the backend (`EMAIL_PROVIDER=auto` with no `RESEND_API_KEY` / `SMTP_HOST`). The panel reports `unconfigured` honestly instead of pretending an email was sent; configure a provider (see [Email verification delivery](#email-verification-delivery)) and restart the backend. The same provider is used for live alert emails and Family Circle verification links.
- **Test Alert button says "available in 30s" / API answers `429 test_alert_cooldown`** — expected rate limit (`ALERT_TEST_COOLDOWN_SECONDS`, default 30 s). The button re-enables when the countdown reaches zero; the server cooldown is the source of truth.
- **Live alert email was not sent even though the Dashboard shows High/Critical** — automatic emails are sent only on a new High/Critical alert or an escalation, and only once per user + area per `ALERT_EMAIL_COOLDOWN_MINUTES` (default 60). A same-level refresh (for example clicking **Re-check now** again) does not re-send (`email_skipped_reason: "not_required"`); a cooldown block is reported as `"cooldown"`. The panel's alert card shows the last email status (`sent` / `partial` / `failed` / `unconfigured`). If no provider is configured, nothing is sent and the status is `unconfigured`.
- **Dashboard alert panel shows "Fallback estimate" with no alert level** — Open-Meteo could not be reached for the active location. Fallback estimates never create, update or resolve alerts and never send alert email. The panel shows the technical `fallback_reason`; try **Re-check now** later. Stored active alerts (if any) remain visible only when the panel can show them with an honest stale note.
- **"Send verification email" for a Family Circle member says email isn't configured / fails** — the backend has no email provider configured (`503 email_delivery_not_configured`, nothing stored or faked) or the provider rejected the send (`502 email_delivery_failed`; the pending token and cooldown are cleared so you can retry immediately). Configure `RESEND_API_KEY` or SMTP and restart the backend. A `429` means the 60-second per-member resend cooldown is active; the button shows a countdown.
- **Family Circle verification link says invalid or expired** — links are single-use per token, last `CIRCLE_EMAIL_VERIFICATION_EXPIRE_MINUTES` (default 1,440 = 24 h), and only the newest link for that member works (sending a new one replaces the old token). Ask the circle owner to tap **Resend verification email** (after the 60-second cooldown). Changing the member's email resets verification and requires a fresh link; a re-opened link that already verified the address still shows the success state ("already verified").
- **A Family Circle member is not receiving alert emails** — only addresses shown with the **Email verified** badge receive alert emails. An **Email not verified** or **Verification sent** badge means the contact has not opened the verification link yet. Also remember automatic alert emails follow the per-user + area cooldown and are sent only at High/Critical from live data (Test Alert emails are always available, subject to the Test Alert cooldown).
- **Emergency SOS / I'm Safe says "wait Ns" or the API answers `429 sos_cooldown` / `safe_cooldown`** — expected duplicate-tap guard (`SOS_COOLDOWN_SECONDS`, default 60 s; `SOS_SAFE_COOLDOWN_SECONDS`, default 10 s; separate windows). The countdown re-enables the action when it reaches zero and the server cooldown is the source of truth. **Call 112** stays enabled during cooldowns.
- **SOS result says email was not delivered, partially delivered or not configured** — the check-in is still saved to your account and reflected in your safety status. `unconfigured` means no email provider is set on the backend (see [Email verification delivery](#email-verification-delivery)); `failed` / `partial` means the configured provider rejected some or all recipients (bad key, unverified sender domain, timeout, or a circle address that cannot receive mail with the current sender). Configure/fix the provider and retry after the cooldown — or call 112 in an emergency.
- **SOS modal says no GPS location / "Use my location" was denied, timed out or unavailable** — coordinates are optional. The check-in is still saved and emailed with `location_status: "unavailable"` and no invented coordinates. Allow location permission and try **Use my location** again, or include your area in the optional message. On an insecure origin or a browser without geolocation, the button explains that location is unavailable.
- **A Family Circle contact did not receive an SOS / I'm Safe email** — only circle members with a **verified** email address receive them (same rule as Feature 2 alerts), and the account holder always gets a copy. Check the member's **Email verified** badge on `/family` and resend the verification link if needed. Also check the result card's `recipients_sent` / `recipients_failed` counts.
- **Safe Shelter Finder says "Not published" / "Not verified" or "reference directory"** — expected. The 42 locations are a static reference list of well-known public buildings and open grounds, **not** an official or live government camp list, and capacity/operational status are not maintained. Confirm with the district administration or call **1070** before travelling; the 18 `/shelters` entries remain separate sample rows.
- **The SDRF helpline card has no call button** — no single verified statewide public Bihar SDRF helpline could be confirmed from official sources, so no number is shown or invented. Call **1070** (Bihar Disaster Helpline) or **112** and ask for SDRF assistance; the NDRF helpline and control-room numbers are listed with their official sources.
- **Login says the server cannot be reached** — make sure the backend terminal is still running on port 8000.
- **Weather card shows "Fallback estimate"** — the backend could not reach Open-Meteo (offline, firewall or upstream outage). The numbers are labelled fallback estimates, not live data; check connectivity and press Refresh or **Reload live data**. The dedicated live-weather card on `/dashboard` and the landing live strip show the same amber **Fallback estimate** badge with the technical reason; a fallback snapshot is cached for up to 60 seconds so the next reload can recover quickly.
- **Live weather shows the same timestamp / "From the 10-minute cache"** — expected: `/api/weather/live` caches each location's snapshot for 10 minutes (`WEATHER_CACHE_TTL_SECONDS`). Reload inside that window returns the cached snapshot (`cache.hit: true`); after it expires a fresh Open-Meteo request is made.
- **River discharge card says "Unavailable" / "No estimate is invented"** — the backend could not reach the Open-Meteo Flood API (offline, firewall or upstream outage). The response is `data_source: "unavailable"` with no numeric values and a failure cache of at most 60 s; press **Retry** once connectivity returns. The card is modelled discharge, not an official gauge reading or flood warning — follow official district / irrigation-department warnings.
- **Coastal card says "Inland — sea-level not applicable" for Patna / Bhagalpur** — expected: the point is more than `COAST_DISTANCE_THRESHOLD_KM` (25 km) from the coarse India coastline reference. It shows the approximate distance to the coast (and grid elevation when weather is live) and no sea-level or wave numbers; the Open-Meteo Marine API is not called for inland points.
- **Coastal card says "Outside coastal coverage"** — the active location is outside the India bounding box; coastal / sea-level context is currently modelled only for locations in India (switch to Mumbai or Chennai for a live coastal card).
- **Coastal card says "Unavailable" for a coastal city** — the backend could not reach the Open-Meteo Marine API; no sea-level or wave value is shown (nothing is invented). Press **Retry** later.
- **Same river / coastal numbers persist for a while** — expected: live river discharge is cached in-process for 15 minutes (`RIVER_CACHE_TTL_SECONDS`) and live coastal context for 30 minutes (`COASTAL_CACHE_TTL_SECONDS`), separate from the 10-minute weather cache; failed water calls are cached for at most 60 s.
- **Water endpoint returns `422 incomplete_coordinates`** — send both `lat` and `lng`, or neither (neither uses the default Bhagalpur / Ganga riverside ward). Sending only one coordinate is rejected on `/api/weather/live`, `/api/weather/current`, `/api/weather/forecast`, `/api/water/river` and `/api/water/coastal`.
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

JalSanket is a Phase 4 prototype with live Open-Meteo weather and water context (Step 2 + Feature 4), two live-data features (Feature 1 district flood-risk map, Feature 2 real-time rainfall alerts), Feature 3 emergency SOS check-ins and a static Bihar safety reference directory. Every value is labelled with where it came from:

- **Weather** is from the live Open-Meteo forecast (`data_source: "live_open_meteo"`) or a clearly labelled fallback estimate (`fallback_estimate`) when upstream is unreachable. The public `GET /api/weather/live` endpoint (10-minute in-process cache, default **Bhagalpur / Ganga riverside ward** when no coordinates are sent) reports `is_live`; the UI and landing strip show the green **Live Data** badge only when `is_live` is true and the amber **Fallback estimate** badge (with the reason) otherwise. Open-Meteo data is used under **CC BY 4.0** with attribution on the live card and strip. **Official river water levels / gauges are not connected** to any live source; Feature 4 adds **modelled** river discharge and coastal context instead (see the Feature 4 bullet below), never an official gauge reading. Badges distinguish a fresh fetch (green **Live Data**) from an in-process cache hit (blue **Cached data**, when `cache.hit` is true) and a labelled fallback (amber **Fallback estimate**); river and coastal cards likewise show **Cached** with the cache age when served from cache. The landing hero preview card and live strip show the same live Open-Meteo weather for the default ward (only the preview's ward map graphic is stylised, not a live map); the flood-risk score stays a prototype rainfall-point indicator, not a gauge reading.
- **River discharge and coastal / sea-level context (Feature 4)** come from the keyless Open-Meteo **Flood** and **Marine** APIs and are **model outputs**, not official measurements. River values (`GET /api/water/river`) are modelled daily discharge for the nearest grid cell — never an official gauge reading, water-level measurement or flood warning — cached 15 minutes, and shown as **Unavailable** with no numbers when the Flood API cannot be reached. Coastal values (`GET /api/water/coastal`) are modelled sea level and wave conditions for coastal points inside India only (within `COAST_DISTANCE_THRESHOLD_KM` of a coarse reference coastline), cached 30 minutes, and are **not an official coastal or tsunami warning**; when the Marine API is unreachable they show **Unavailable** with no numbers. Inland cities such as Patna and Bhagalpur show **Inland — sea-level not applicable** with the approximate straight-line distance to the coast and **never** receive sea-level or wave numbers; locations outside India show **Outside coastal coverage**. Grid elevation is the Open-Meteo model elevation when live and omitted / `null` otherwise. These water cards are additive and do **not** feed the Feature 1 flood-risk score, the Feature 2 alert engine or any official warning.
- **Clean weather endpoints (Feature 4):** `GET /api/weather/current` and `GET /api/weather/forecast` return the same Open-Meteo snapshot (or labelled `fallback_estimate` with the reason) as `/api/weather/live`, including the 7-day daily outlook and grid elevation (`elevation_m: null` in fallback). They are public, expose no user data, share the 10-minute in-process cache and are not an official weather or flood warning.
- **Risk levels** are a transparent prototype score built from simple rainfall thresholds — always shown with a **Prototype indicator** badge and a disclaimer that it is **not an official flood warning**.
- **District flood-risk map (Feature 1):** `GET /api/flood-risk/districts` scores **16 major Bihar districts** from live Open-Meteo weather using transparent rainfall thresholds (Low / Moderate / High / Critical). It is a weather-derived planning prototype, **not** an official flood warning and **not** based on river gauges, embankments, drainage or official alerts — the page and every district popup say so. Feature 4's river-discharge and coastal endpoints are separate and do not change this risk score or add water cards to `/flood-risk`. Each district keeps its own `data_source` / `is_live` / `fallback_reason`: when Open-Meteo cannot be reached for some districts the response is `mixed` and the page shows **Partly live** with a **Fallback** chip and fallback note on each affected district; when all fail it shows **Fallback estimate**. Open-Meteo attribution (CC BY 4.0) is shown on the page. The **Locate me** pin is computed in the browser from your device's GPS and is not sent to or stored on the server.
- **AI analysis** is either generated by the configured model (labelled *AI generated*) or produced by transparent rules from the actual weather numbers (labelled *Rule-based*). The AI model never invents the risk score or weather numbers.
- **Shelters** are sample data (`data_label: "sample_prototype"`): 18 sample shelters across Patna, Bhagalpur, New Delhi and Mumbai. Addresses (suffixed "(sample location)"), capacities and open status are illustrative, no phone numbers are invented, and every card/popup is labelled sample unless an administrator verifies it. Seeded demo timestamps are illustrative too and are refreshed to minutes ago whenever the seed is re-run. The 10 seeded `sample_prototype` reports remain in the database for backward compatibility but are hidden from the community report list, dashboard recent reports, local map and route hazard flags; rejected real reports are also excluded from the map.
- **Community reports** are user-submitted and always start as **Unverified** (`status: "unverified"`, `data_label: "user_submitted"`). Submitting one does not trigger an official alert or emergency response. Verified/Rejected states only change through administrator review, which is not built yet — the only verified/rejected rows in the seeded database are hidden `sample_prototype` examples.
- **Automated live flood/heavy-rain risk signals** (`data_label: "automated_live_risk"`) are derived on demand from live Open-Meteo 24 h rainfall thresholds and live NDMA SACHET / Open-Meteo flood, rainfall or waterlogging alerts matched by area or radius. They appear on the dashboard and map only when no real community report matches the selected area, are labelled **Automated live risk** / **Automated live risk signal**, and say plainly they are not user submissions or official warnings. Fallback weather estimates never generate one, and automated signals are never written into `flood_reports`, so user reports stay untouched.
- **Safe routes** come from the public OSRM demo server or a labelled straight-line fallback. Hazard flags only reflect submitted reports near a route and can be incomplete or out of date. The API always returns and the page always shows: *"Route information is for awareness only — JalSanket cannot guarantee any route is safe. Always follow official emergency instructions."* The "Recommended" label means "fewest flagged hazards, then shortest duration" — not "safe".
- **Route place search** is real OpenStreetMap Nominatim data via the backend proxy (Data © OpenStreetMap contributors), limited to India and shown with attribution. Suggestions are only place names and coordinates for choosing route endpoints — they say nothing about safety. When Nominatim is unavailable the API returns `503` and the UI says place search is unavailable; no places are invented.
- **Timeline events (`GET /api/timeline`)** merge live NDMA SACHET alerts (`source_label: "ndma_sachet"`, or `open_meteo_rainfall` fallback signals), live Open-Meteo rainfall/weather updates for 18 major Indian cities (`open_meteo_weather`, only when `data_source == "live_open_meteo"`), and real backend events: auto-logged community reports (`user_submitted`, Unverified) plus any stored risk changes / admin updates (`system_generated`). Seeded `sample_prototype` rows are deliberately excluded and never returned; non-live weather fallback estimates are omitted rather than invented. Each item shows its source and timestamp, and the page carries a concise safety note that this is not an official warning service and to call 112 in an emergency. Upstream alert/weather text is rendered as issued in English.
- **Live All-India alerts (`GET /api/alerts/live`)** are read from the public **NDMA SACHET** alert list (`sachet.ndma.gov.in`, keyless) with a polite User-Agent, cached in-process for 15 minutes and never stored in the database. Responses always state their source: `live_sachet_ndma` (with `cache.hit` / `cache.stale` and `fetched_at`), `live_open_meteo_rainfall` when SACHET is unreachable and no usable cached snapshot exists (explicitly labelled rainfall-threshold **prototype signals, not official weather warnings**, built only from live Open-Meteo snapshots), or `unavailable` with an empty alert list when both sources fail — no alert is invented or replayed from sample data. The page shows the source, timestamp and one concise note that this is **not an official warning service**, to follow NDMA SACHET and local authorities, call **112** in an emergency, and that dispatch previews send nothing. SACHET text is shown as issued (including Hindi-language alerts); severity and type are normalised for display, and expired rows are hidden.
- **Legacy Phase 4 `/alerts` sample feed** is **simulated demo content only**: the 5 seeded alerts in the `alerts` table are `source_label: "sample_prototype"` (titles start "Sample alert:", bodies say "Sample demo alert — not a real warning"), every alert carries `is_simulated: true`, and the page no longer displays them (only `GET /api/alerts` and `POST /api/alerts/{id}/dispatch` remain for backward compatibility). No endpoint creates official alerts or broadcasts anything.
- **Real-time rainfall alerts (Feature 2)** are a transparent **prototype indicator**, not an official flood warning: `POST /api/alert-engine/evaluate` classifies the larger of observed last-24 h and forecast next-24 h Open-Meteo rainfall into Low (< 15 mm), Moderate (15–35 mm), High (35–60 mm) and Critical (> 60 mm), and stores an active alert in `rainfall_alerts` (separate from the Phase 4 sample feed) only at **High** or **Critical** when the snapshot is **live** (`data_source: "live_open_meteo"`). Fallback estimates (`is_live: false`, `auto_alert_eligible: false`) never create, refresh, escalate or resolve alerts and never send email — the Dashboard panel shows a labelled fallback state with no alert level. Alerts expire after `ALERT_ACTIVE_WINDOW_MINUTES` without a fresh live confirmation. Every alert and email says it is a prototype, not official, and to call **112** in an emergency. Email is sent through the configured provider only; when no provider is configured the status is honestly `unconfigured` and nothing is sent. There is no SMS, voice, push or government-broadcast integration.
- **Test Alert (Feature 2)** is explicitly **simulated**: `POST /api/alert-engine/test` uses a fixed High level and 42 mm value, never calls Open-Meteo, never creates or modifies a real alert and says "Test Alert"/"simulated" throughout its bilingual email and Dashboard result. It is rate-limited per user by `ALERT_TEST_COOLDOWN_SECONDS` and reports the real provider status (`sent` / `partial` / `failed` / `unconfigured`) with masked recipients only.
- **Family Circle alert emails (Feature 2)** go only to the account holder and members whose optional email address is **verified** by opening the emailed `/verify-circle-email?token=…` link. Verification tokens are random 256-bit secrets stored only as SHA-256 hashes with a 24 h default expiry; the raw token is never returned by an API response and is never rendered on the landing page. Emails are shown masked (`m***@example.com`) in the UI and responses. A member without a verified email receives nothing, changing an email resets verification, and Circle statuses remain self-reported (no status invites or notifications are sent).
- **Emergency SOS and "I'm Safe" check-ins (Feature 3)** are **self-reported** and delivered by **email only** to the account holder and verified Family Circle addresses — they are **not** dispatched to police, NDRF, ambulance, SDRF or any emergency responder, and no SMS gateway or calling integration exists. The UI, API responses and every email say so and tell you to call **112** in immediate danger. Delivery is reported honestly as `sent` / `partial` / `failed` / `unconfigured`; with no email provider configured the check-in is still saved and nothing is faked. GPS coordinates are captured in the browser only when you tap **Use my location**, rounded for display and sent only with the check-in you confirm; if location is denied, unavailable or times out, the check-in is saved with `location_status: "unavailable"` and no coordinates. Cooldowns (60 s SOS / 10 s I'm Safe by default) only guard against duplicate taps and never hide the Call 112 link. SOS updates your own Family Circle status to `need_help`; I'm Safe sets it to `safe` — these remain self-reported.
- **Safe Shelter Finder / Bihar relief-camp directory (Feature 3)** is a **static reference directory** of 42 well-known public buildings and open grounds across 18 districts, not a live or official government camp list (`data_label: "reference_directory"`, `is_official_list: false`). Every row reports capacity as **Not published** (`capacity: null`) and operational status as **Not verified**; the page tells you to confirm with the district administration or call **1070** before travelling. It is kept separate from the 18 Phase 2 sample shelters in `/api/shelters`, which remain `sample_prototype` rows.
- **Helplines (Feature 3)** are 12 widely published Government of India / Government of Bihar numbers with their official source links and `tel:` dial values (112, 100, 108, 101, 1070, SEOC `0612-2294204` / `0612-2294205`, BSDMA `0612-2217305`, NDRF `+91-9711077372`, NDRF control room `011-23438091` / `011-23438136`). Numbers and availability can change, tap-to-call works only on a phone, and JalSanket cannot place calls. No verified statewide public Bihar SDRF number could be confirmed, so the SDRF entry deliberately shows **no number / no call link** and directs you to 1070 or 112 instead — nothing is invented.
- **Dispatch previews** are never sent: saving one only stores a preview record for your own account with `status: "simulated"`, preview text prefixed `[SIMULATED SMS — NOT SENT]` or `[SIMULATED VOICE CALL SCRIPT — NO CALL PLACED]`, and recipients stored **masked** (`******3210`). No SMS gateway, telephony provider or push service is called. The UI labels every saved preview **Simulated · not sent**.
- **Family Safety Circle** statuses are **self-reported**: members are entries you type in yourself, and their Safe / Need help / Evacuating / Unknown status is recorded by you. No status invite or notification is ever sent to members. The only emails a member can receive are (a) a verification link when the owner adds an optional email and taps **Send verification email**, and (b) after that address is verified, High/Critical rainfall alert emails (and Test Alerts) sent to the owner's account and verified circle addresses. Nothing is shared with other accounts or authorities, and the circle never contacts emergency services — call 112 in an emergency.
- **Help requests** are **private tracking records, not a rescue channel**: the page says "Not connected to responders" and the API never transmits a request to emergency services, NDRF or any responder. Each request is saved as `open` and its status only changes when you mark it resolved, cancelled or reopened yourself. For real danger the page links to `tel:112` and `tel:108`, and to the Emergency Guide.
- **Emergency Guide:** helplines are widely published Government of India numbers (112, 108, 100, 101, 1078, 1098, 181) shown for convenience with `tel:` links; the page asks you to verify before relying on them, states that JalSanket cannot place calls or route them to a responder, and numbers can change. The before/during/after steps are general preparedness information, not official, medical or legal advice. Checklist ticks live only in this browser's `localStorage` (`jalsanket_guide_checklists`) and are never uploaded or synced.
- **Email verification:** accounts created through `/signup` stay unverified until the emailed 6-digit code is accepted on `/verify-email-otp` (or via the signup panel / verification gate); the backend rejects every module endpoint for them with `403 email_not_verified` and the UI shows a verification prompt instead of the module. Codes are generated with `secrets.randbelow` (1,000,000 possibilities), expire after 10 minutes, are single-use in practice (only the newest code is valid), and are stored only as HMAC-SHA256 hashes keyed with the server secret and bound to the account id — never as plaintext. Five wrong guesses lock that code (`429 too_many_attempts`) until a new code is requested, and the verify route is rate-limited per client IP (`RATE_LIMIT_VERIFY_EMAIL_OTP_PER_MINUTE`, default 20/min). The raw code is never returned by an API response and never written to logs in any environment. When no email provider is configured, nothing pretends to send: the UI says email delivery is not configured and resend answers `503`. Legacy 256-bit link tokens issued before the OTP switch remain verifiable through the legacy `/api/auth/verify-email` endpoint. Seeded and pre-existing accounts are marked verified; the seeded `@jalsanket.example` addresses are non-routable and are never emailed.
- **Password reset:** `/api/auth/forgot-password` answers identically (`200` generic message, constant `resend_after_seconds: 60`) for known emails, unknown emails, cooldown drops, unconfigured delivery and failed sends, so it cannot be used to enumerate accounts. Reset codes are 6-digit `secrets.randbelow` values stored only as a purpose-specific keyed HMAC-SHA256 hash bound to the account id in `password_reset_tokens` (never plaintext, never returned or logged), expire after 10 minutes, are single-use, allow 5 wrong guesses before a new code is required, and are invalidated by a resend. Both reset routes are rate-limited per client IP. A successful reset increments `users.token_version`, so every JWT issued before the reset is rejected while other accounts' sessions stay valid. Reset codes cannot be used to verify an email address, and email-verification codes cannot reset a password.
- **Uploaded photos** are stored locally on the server for this prototype; they are not sent to any third-party service. Do not upload photos containing personal or sensitive information.
- **Unbuilt modules** are visibly labelled **Planned** and open a placeholder page — only Profile (`/profile`) remains planned.

The goal is simple: if we don't know, we say we don't know.

---

## Team

**Team NextGen Innovators** — PW IOI Next-Gen Innovators Challenge 2.0
