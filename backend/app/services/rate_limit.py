"""In-process sliding-window rate limiting for public and sensitive API routes.

The limiter is intentionally dependency-free and thread-safe (FastAPI runs
sync endpoints in a threadpool). It is keyed by client IP — and, for
authenticated write routes, additionally by an opaque hash of the bearer token
so one shared IP (office/NAT) cannot exhaust another account's write budget.

Limits are configurable through ``Settings`` (``RATE_LIMIT_*``) and can be
reset in tests via :func:`reset_rate_limiter`. For multi-process deployments a
shared store (e.g. Redis) should replace the in-memory store.
"""

from __future__ import annotations

import hashlib
import math
import re
import threading
import time
from collections import deque
from dataclasses import dataclass

from starlette.responses import JSONResponse

from app.config import settings as default_settings

RATE_LIMITED_MESSAGE = "Too many requests. Please wait a moment and try again."

_CIRCLE_SEND_RE = re.compile(r"^/circle/members/\d+/email/send$")
_ALERT_DISPATCH_RE = re.compile(r"^/alerts/(?:\d+|live/[^/]+)/dispatch$")
_ALERT_TEST_RE = re.compile(r"^/alert-engine/test$")

# (regex, methods, bucket, settings attribute for the limit, scope)
# Public auth routes are always IP-scoped: an unauthenticated caller can put an
# arbitrary Authorization header on the request, so including that header in
# the key would hand them a fresh bucket per request. Authenticated write
# routes stay IP+token scoped so one shared IP cannot exhaust another account's
# write budget.
_SPECIFIC_RULES: tuple[
    tuple[re.Pattern[str], frozenset[str], str, str, str], ...
] = (
    (re.compile(r"^/auth/login$"), frozenset({"POST"}), "auth:login", "rate_limit_login_per_minute", "ip"),
    (re.compile(r"^/auth/register$"), frozenset({"POST"}), "auth:register", "rate_limit_register_per_minute", "ip"),
    (re.compile(r"^/auth/verify-email$"), frozenset({"POST"}), "auth:verify-email", "rate_limit_verify_email_per_minute", "ip"),
    (re.compile(r"^/auth/verify-email-otp$"), frozenset({"POST"}), "auth:verify-email-otp", "rate_limit_verify_email_otp_per_minute", "ip"),
    (re.compile(r"^/auth/resend-verification$"), frozenset({"POST"}), "auth:resend-verification", "rate_limit_resend_verification_per_minute", "ip"),
    (re.compile(r"^/auth/forgot-password$"), frozenset({"POST"}), "auth:forgot-password", "rate_limit_forgot_password_per_minute", "ip"),
    (re.compile(r"^/auth/reset-password$"), frozenset({"POST"}), "auth:reset-password", "rate_limit_reset_password_per_minute", "ip"),
    (re.compile(r"^/circle/verify-email$"), frozenset({"POST"}), "circle:verify-email", "rate_limit_circle_verify_per_minute", "ip"),
    (_CIRCLE_SEND_RE, frozenset({"POST"}), "circle:send-email", "rate_limit_circle_send_per_minute", "ip+token"),
    (re.compile(r"^/sos/(trigger|safe)$"), frozenset({"POST"}), "sos:checkin", "rate_limit_sensitive_per_minute", "ip+token"),
    (re.compile(r"^/reports/photo$"), frozenset({"POST"}), "reports:photo", "rate_limit_upload_per_minute", "ip+token"),
    (re.compile(r"^/routes/find$"), frozenset({"POST"}), "routes:find", "rate_limit_sensitive_per_minute", "ip+token"),
    (re.compile(r"^/alert-engine/evaluate$"), frozenset({"POST"}), "alert-engine:evaluate", "rate_limit_sensitive_per_minute", "ip+token"),
    (_ALERT_TEST_RE, frozenset({"POST"}), "alert-engine:test", "rate_limit_sensitive_per_minute", "ip+token"),
    (_ALERT_DISPATCH_RE, frozenset({"POST"}), "alerts:dispatch", "rate_limit_sensitive_per_minute", "ip+token"),
    (re.compile(r"^/places/search$"), frozenset({"GET"}), "places:search", "rate_limit_geocode_per_minute", "ip+token"),
    (re.compile(r"^/places/reverse$"), frozenset({"GET"}), "places:reverse", "rate_limit_geocode_per_minute", "ip+token"),
    (re.compile(r"^/weather/geocode$"), frozenset({"GET"}), "weather:geocode", "rate_limit_geocode_per_minute", "ip+token"),
    (re.compile(r"^/routes/geocode$"), frozenset({"GET"}), "routes:geocode", "rate_limit_geocode_per_minute", "ip+token"),
)

_WRITE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    limit: int
    remaining: int
    retry_after: int
    bucket: str


class SlidingWindowRateLimiter:
    """Thread-safe sliding-window counter keyed by an arbitrary string."""

    def __init__(self, max_keys: int = 10_000) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = {}
        self._max_keys = max_keys

    def check(
        self, key: str, limit: int, window_seconds: float, *, now: float | None = None
    ) -> tuple[bool, int, int]:
        """Record one hit and return ``(allowed, remaining, retry_after)``."""
        if limit <= 0:
            return True, limit, 0
        window = max(1.0, float(window_seconds))
        stamp = time.monotonic() if now is None else now
        cutoff = stamp - window
        with self._lock:
            hits = self._hits.get(key)
            if hits is None:
                hits = deque()
                self._hits[key] = hits
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= limit:
                retry_after = max(1, int(math.ceil(hits[0] + window - stamp)))
                return False, 0, retry_after
            hits.append(stamp)
            remaining = max(0, limit - len(hits))
            if len(self._hits) > self._max_keys:
                self._prune(cutoff)
            return True, remaining, 0

    def _prune(self, cutoff: float) -> None:
        # Caller already holds the lock.
        stale = [key for key, hits in self._hits.items() if not hits or hits[-1] <= cutoff]
        for key in stale:
            self._hits.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def reset_rate_limiter() -> None:
    """Clear every counter (used between tests or after config changes)."""
    rate_limiter.reset()


def _token_key(authorization: str | None) -> str:
    if not authorization:
        return "anon"
    # Opaque key: never store or log the raw bearer token.
    digest = hashlib.sha256(authorization.encode("utf-8", "replace")).hexdigest()
    return digest[:16]


def _rule_for(
    method: str, sub_path: str, active_settings
) -> tuple[str, int, str]:
    """Return ``(bucket, limit, scope)`` for one request."""
    for pattern, methods, bucket, limit_attr, scope in _SPECIFIC_RULES:
        if method in methods and pattern.match(sub_path):
            return bucket, int(getattr(active_settings, limit_attr)), scope
    if method in _WRITE_METHODS:
        return (
            f"write:{method}",
            int(active_settings.rate_limit_write_per_minute),
            "ip+token",
        )
    return (
        "api:read",
        int(active_settings.rate_limit_default_per_minute),
        "ip",
    )


class RateLimitMiddleware:
    """ASGI middleware returning a clean JSON 429 with Retry-After."""

    def __init__(self, app, *, active_settings=None) -> None:
        self.app = app
        self._settings_override = active_settings

    def _active_settings(self):
        return self._settings_override or default_settings

    async def __call__(self, scope, receive, send) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        active = self._active_settings()
        if not getattr(active, "rate_limit_enabled", True):
            await self.app(scope, receive, send)
            return

        method = str(scope.get("method") or "GET").upper()
        path = str(scope.get("path") or "")
        prefix = (active.api_prefix or "/api").rstrip("/")
        if not path.startswith(prefix + "/"):
            await self.app(scope, receive, send)
            return
        sub_path = path[len(prefix):]

        bucket, limit, scope_kind = _rule_for(method, sub_path, active)
        client = scope.get("client")
        client_ip = str(client[0]) if client else "unknown"
        headers = {
            key.decode("latin-1").lower(): value.decode("latin-1")
            for key, value in (scope.get("headers") or [])
        }
        if scope_kind == "ip+token":
            key = f"{bucket}:{client_ip}:{_token_key(headers.get('authorization'))}"
        else:
            key = f"{bucket}:{client_ip}"

        window = float(getattr(active, "rate_limit_window_seconds", 60) or 60)
        allowed, remaining, retry_after = rate_limiter.check(key, limit, window)
        if not allowed:
            response = JSONResponse(
                status_code=429,
                content={
                    "detail": {
                        "code": "rate_limited",
                        "message": RATE_LIMITED_MESSAGE,
                        "retry_after_seconds": retry_after,
                    }
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
            )
            await response(scope, receive, send)
            return

        await self.app(scope, receive, send)
