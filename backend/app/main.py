"""JalSanket FastAPI application entrypoint."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import DEV_JWT_SECRET, settings
from app.database import init_db
from app.services.rate_limit import RateLimitMiddleware
from app.routers import (
    admin,
    alert_engine,
    alerts,
    auth,
    circle,
    flood_risk,
    help_requests,
    places,
    reports,
    routes,
    safety_directory,
    shelters,
    sos,
    timeline,
    water,
    weather,
)

logger = logging.getLogger("jalsanket")
if not logger.handlers:
    # Uvicorn only configures its own loggers, so without a handler our INFO
    # lines (active AI / email provider at startup) would be dropped silently.
    _startup_handler = logging.StreamHandler()
    _startup_handler.setFormatter(logging.Formatter("%(levelname)s:     %(message)s"))
    logger.addHandler(_startup_handler)
    logger.setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Create missing tables at startup and warn about unsafe dev defaults."""
    init_db()
    if settings.jwt_secret_key == DEV_JWT_SECRET:
        logger.warning(
            "JalSanket is using the development JWT secret. "
            "Set JWT_SECRET_KEY in backend/.env before deploying."
        )
    if settings.ai_enabled:
        logger.info("AI analysis provider is configured (%s).", settings.ai_model)
    else:
        logger.info(
            "AI_API_KEY is not set; using the built-in rule-based analysis helper."
        )
    if settings.email_delivery_configured:
        logger.info(
            "Email delivery is configured via %s.", settings.active_email_provider
        )
    else:
        logger.warning(
            "Email delivery is not configured (EMAIL_PROVIDER=%s). New sign-ups "
            "stay unverified and no verification code is logged or returned. "
            "See backend/.env.example to configure Resend or SMTP.",
            settings.email_provider,
        )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Backend API for JalSanket — an AI-powered hyperlocal flood awareness "
        "and community preparedness platform (prototype). Phase 1: authentication "
        "and access control. Phase 2: live weather (Open-Meteo) with prototype "
        "risk indicator, bilingual AI-assisted analysis, saved locations, "
        "shelters and community flood reports. Phase 3: citizen report submissions "
        "with optional photos, route awareness with reported-hazard flags (OSRM) "
        "and a community timeline. Phase 4: simulated demo alerts with saved "
        "SMS/voice-call dispatch previews, a private family safety circle, "
        "structured help requests for personal tracking, and an emergency "
        "preparedness guide. Nothing is sent to carriers, responders or "
        "authorities. The Bihar district flood-risk layer maps live Open-Meteo "
        "rainfall onto four prototype risk bands (low, moderate, high, critical) "
        "and is not an official warning service. Feature 2 adds a live rainfall "
        "alert engine (Low < 15 mm, Moderate 15-35 mm, High 35-60 mm, "
        "Critical > 60 mm) that creates High/Critical alerts from live "
        "Open-Meteo snapshots and emails the account holder plus verified "
        "Family Circle contacts, with per-area cooldowns and a clearly labelled "
        "simulated Test Alert. Alert emails are prototype notifications, not an "
        "official warning service. Feature 3 adds Emergency SOS and I'm Safe "
        "check-ins (saved to the account, emailed to the account holder and "
        "verified Family Circle contacts, rate-limited against duplicate taps) "
        "and a transparent reference directory of Bihar relief camps / safe "
        "shelters and published emergency helpline numbers. SOS check-ins are "
        "prototype notifications and are never dispatched to police, NDRF, "
        "ambulances or other emergency responders - call 112 in real danger. "
        "The /api/alerts/live feed adds live All-India alerts from the public "
        "NDMA SACHET feed (cached in-process, with a labelled Open-Meteo "
        "rainfall fallback when SACHET is unreachable); dispatch previews stay "
        "simulated and send nothing. Feature 4 adds clean public /api/weather/current and "
        "/api/weather/forecast endpoints, modelled daily river discharge from "
        "the keyless Open-Meteo Flood API (/api/water/river) and coastal / "
        "sea-level context from the Open-Meteo Marine API for coastal points "
        "only (/api/water/coastal). Inland locations such as Patna and "
        "Bhagalpur are explicitly marked inland with no sea-level readings, "
        "river discharge is modelled rather than an official gauge reading, "
        "and none of this is an official flood warning."
    ),
    lifespan=lifespan,
)

# Rate limiting wraps the API routes; CORS is added last so it stays the
# outermost layer and 429 responses still carry CORS + Retry-After headers.
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=settings.cors_origin_regex.strip() or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-RateLimit-Limit", "X-RateLimit-Remaining"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Return a clean JSON 500 without leaking internals or tracebacks."""
    logger.exception(
        "Unhandled error on %s %s: %s", request.method, request.url.path, type(exc).__name__
    )
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong on the server. Please try again."},
    )

app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(admin.router, prefix=settings.api_prefix)
app.include_router(weather.router, prefix=settings.api_prefix)
app.include_router(flood_risk.router, prefix=settings.api_prefix)
app.include_router(water.router, prefix=settings.api_prefix)
app.include_router(shelters.router, prefix=settings.api_prefix)
app.include_router(reports.router, prefix=settings.api_prefix)
app.include_router(routes.router, prefix=settings.api_prefix)
app.include_router(places.router, prefix=settings.api_prefix)
app.include_router(timeline.router, prefix=settings.api_prefix)
app.include_router(alerts.router, prefix=settings.api_prefix)
app.include_router(alert_engine.router, prefix=settings.api_prefix)
app.include_router(circle.router, prefix=settings.api_prefix)
app.include_router(help_requests.router, prefix=settings.api_prefix)
app.include_router(sos.router, prefix=settings.api_prefix)
app.include_router(safety_directory.router, prefix=settings.api_prefix)

# Locally uploaded report photos (validated jpg / png / webp, max 5 MB).
_uploads_dir = settings.uploads_path
_uploads_dir.mkdir(parents=True, exist_ok=True)
(_uploads_dir / "reports").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_uploads_dir)), name="uploads")


@app.get("/", tags=["Meta"], include_in_schema=False)
def read_root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "status": "running",
        "docs": "/docs",
        "health": f"{settings.api_prefix}/health",
        "note": (
            "Prototype API — Phase 4 adds simulated demo alerts with saved dispatch "
            "previews, a private family safety circle and structured help requests "
            "for personal tracking. Feature 2 adds live Open-Meteo rainfall alert "
            "evaluation (High/Critical) with email notifications to the account "
            "holder and verified Family Circle contacts, plus a labelled Test "
            "Alert. Feature 3 adds Emergency SOS and I'm Safe check-ins emailed "
            "to the account holder and verified Family Circle contacts, plus a "
            "reference directory of Bihar relief camps / safe shelters and "
            "published helpline numbers. Feature 4 adds clean public weather "
            "current/forecast endpoints, modelled daily river discharge from "
            "the keyless Open-Meteo Flood API and coastal / sea-level context "
            "for coastal points only (inland cities show no sea-level "
            "readings). Simulated alerts, help requests and SOS check-ins are "
            "never sent to carriers, responders or authorities, river "
            "discharge is not an official gauge reading, and alert emails are "
            "not an official flood warning service."
        ),
    }


@app.get(f"{settings.api_prefix}/health", tags=["Meta"], summary="Health check")
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
    }
