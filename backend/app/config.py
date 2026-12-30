"""Application configuration loaded from environment variables / `.env`."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ directory (the .env file lives here, regardless of the shell's cwd)
BACKEND_DIR = Path(__file__).resolve().parent.parent

# Development-only fallback. Never use this value in production.
DEV_JWT_SECRET = "dev-only-insecure-secret-change-me-in-env"


class Settings(BaseSettings):
    """Typed application settings.

    Values are read from environment variables first and then from
    ``backend/.env``. See ``backend/.env.example`` for all options.
    """

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "JalSanket API"
    app_version: str = "0.4.0"
    app_env: str = "development"
    api_prefix: str = "/api"

    # Database — SQLite fallback keeps local Windows testing zero-setup.
    database_url: str = "sqlite:///./jalsanket.db"

    # Authentication / JWT
    jwt_secret_key: str = DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 days

    # CORS — comma-separated origins in the environment.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Seed accounts (local prototype defaults; override them in backend/.env).
    admin_name: str = "JalSanket Admin"
    admin_email: str = "admin@jalsanket.example"
    admin_password: str = "Admin@12345"

    demo_user_name: str = "Demo User"
    demo_user_email: str = "demo@jalsanket.example"
    demo_user_phone: str = "9876543210"
    demo_user_password: str = "Demo@12345"

    # ------------------------------------------------------------------
    # Authentication — email verification & transactional email delivery
    # ------------------------------------------------------------------
    # Public base URL of the frontend, used to build the /verify-email link.
    frontend_url: str = "http://localhost:5173"
    # How long a verification link stays valid (10 minutes by default).
    email_verification_expire_minutes: int = 10
    # Minimum time between two verification emails for the same account.
    email_verification_resend_cooldown_seconds: int = 60

    # Email delivery provider: auto | resend | smtp | none
    #   auto   -> Resend when RESEND_API_KEY is set, else SMTP when SMTP_HOST is
    #             set, else none (no email is sent or faked).
    #   resend -> Resend HTTPS API (https://resend.com)
    #   smtp   -> any standard SMTP server (STARTTLS 587 or SSL 465)
    #   none   -> disable email delivery explicitly
    email_provider: str = "auto"
    email_from_name: str = "JalSanket"
    email_from_email: str = "no-reply@jalsanket.example"
    email_timeout_seconds: float = 10.0

    # Resend (stdlib HTTPS call, no SDK required)
    resend_api_key: str = ""
    resend_api_url: str = "https://api.resend.com/emails"

    # SMTP (e.g. Gmail app password, Brevo, Mailgun, Amazon SES SMTP)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True  # STARTTLS upgrade (usually port 587)
    smtp_use_ssl: bool = False  # implicit TLS connection (usually port 465)

    # ------------------------------------------------------------------
    # Phase 2 — weather (Open-Meteo), prototype risk & sample seed area
    # ------------------------------------------------------------------
    # Open-Meteo needs no API key: https://open-meteo.com/
    open_meteo_base_url: str = "https://api.open-meteo.com/v1/forecast"
    open_meteo_geocoding_url: str = (
        "https://geocoding-api.open-meteo.com/v1/search"
    )
    weather_timeout_seconds: float = 8.0
    weather_cache_ttl_seconds: int = 600
    weather_geocode_ttl_seconds: int = 21600

    # Default location for GET /api/weather/live when no lat/lng are supplied:
    # Bhagalpur's Ganga riverside ward (Barari Ghat area). Kept separate from the
    # seeded sample-area centre below so existing sample shelters/reports stay
    # around Patna.
    live_weather_default_area_name: str = "Bhagalpur, Bihar (Ganga riverside ward)"
    live_weather_default_lat: float = 25.2560
    live_weather_default_lng: float = 87.0120

    # Default map centre for seeded sample shelters & reports (Patna, Bihar).
    default_city_name: str = "Patna"
    default_lat: float = 25.5941
    default_lng: float = 85.1376

    # ------------------------------------------------------------------
    # Phase 2 — optional AI provider (OpenAI-compatible chat completions)
    # ------------------------------------------------------------------
    # Leave AI_API_KEY empty to use the built-in bilingual rule-based helper.
    ai_api_key: str = ""
    ai_api_base_url: str = "https://api.openai.com/v1"
    ai_model: str = "gpt-4o-mini"
    ai_timeout_seconds: float = 20.0

    # ------------------------------------------------------------------
    # Phase 3 — report photos, safe-route awareness & timeline
    # ------------------------------------------------------------------
    # Local folder for uploaded report photos (served read-only at /uploads).
    upload_dir: str = "uploads"
    max_upload_size_mb: int = 5

    # Free public OSRM demo server (no API key). Results are cached briefly.
    osrm_base_url: str = "https://router.project-osrm.org"
    osrm_timeout_seconds: float = 8.0
    route_cache_ttl_seconds: int = 300
    # A route is flagged when it passes within this many metres of an active
    # hazard-category flood report (waterlogging / flooded_road / blocked_route).
    route_hazard_radius_m: int = 250

    # OpenStreetMap Nominatim place search for the safe-route planner's
    # free-text start/destination lookup. Nominatim's public usage policy asks
    # callers to identify the app, stay at or below 1 request/second and cache
    # results, so outbound calls are spaced out and cached in-process.
    nominatim_search_url: str = "https://nominatim.openstreetmap.org/search"
    nominatim_user_agent: str = (
        "JalSanket-Prototype/0.5 (local development; flood awareness prototype)"
    )
    nominatim_timeout_seconds: float = 6.0
    nominatim_cache_ttl_seconds: int = 21600
    nominatim_min_interval_seconds: float = 1.0

    # ------------------------------------------------------------------
    # Feature 2 — real-time alert engine & Family Circle email alerts
    # ------------------------------------------------------------------
    # How long an automatic High/Critical alert stays active without a fresh
    # confirming evaluation (default 6 hours).
    alert_active_window_minutes: int = 360
    # Minimum gap between automatic High/Critical alert emails for the same
    # user + area (prevents duplicate spam on repeated checks / reloads).
    alert_email_cooldown_minutes: int = 60
    # Minimum gap between manual "Test Alert" emails for the same user.
    alert_test_cooldown_seconds: int = 30
    # How long a Family Circle contact's email-verification link stays valid.
    circle_email_verification_expire_minutes: int = 60 * 24

    # ------------------------------------------------------------------
    # Feature 3 - Emergency SOS & "I'm Safe" check-ins
    # ------------------------------------------------------------------
    # Minimum gap between two Emergency SOS emails for the same user. Guards
    # against accidental duplicate taps; a genuine SOS is never suppressed in
    # the UI without an on-screen countdown and reminder to call 112.
    sos_cooldown_seconds: int = 60
    # Minimum gap between two "I'm Safe" check-ins for the same user. Kept
    # separate and short so marking yourself safe right after an SOS works.
    sos_safe_cooldown_seconds: int = 10

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_api_key.strip())

    @property
    def active_email_provider(self) -> str:
        """Resolve which email transport is actually usable right now."""
        choice = self.email_provider.strip().lower()
        from_email = self.email_from_email.strip()
        if choice == "resend":
            return "resend" if self.resend_api_key.strip() and from_email else "none"
        if choice == "smtp":
            return "smtp" if self.smtp_host.strip() and from_email else "none"
        if choice == "auto":
            if self.resend_api_key.strip() and from_email:
                return "resend"
            if self.smtp_host.strip() and from_email:
                return "smtp"
        return "none"

    @property
    def email_delivery_configured(self) -> bool:
        """True only when a real provider (Resend or SMTP) can send email."""
        return self.active_email_provider != "none"

    @property
    def uploads_path(self) -> Path:
        """Absolute path to the local uploads directory."""
        path = Path(self.upload_dir)
        return path if path.is_absolute() else BACKEND_DIR / path

    @property
    def max_upload_bytes(self) -> int:
        return max(1, int(self.max_upload_size_mb)) * 1024 * 1024

    @property
    def cors_origins_list(self) -> list[str]:
        """Return CORS origins as a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.strip().lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
