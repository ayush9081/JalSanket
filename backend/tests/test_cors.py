"""CORS preflight coverage for the deployed frontend and Vercel previews."""

from __future__ import annotations

import pytest

from app.config import settings


def _preflight(client, origin: str):
    return client.options(
        "/api/auth/login",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://jalsanket-sable.vercel.app",
        "https://jalsanket-git-main-ayush.vercel.app",
        "https://jalsanket-preview-123.vercel.app",
    ],
)
def test_login_preflight_allows_frontend_and_vercel_origins(client, origin):
    response = _preflight(client, origin)
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == origin
    assert response.headers.get("access-control-allow-credentials") == "true"
    assert "POST" in response.headers.get("access-control-allow-methods", "")


def test_configured_cors_settings_include_vercel_support():
    assert "https://jalsanket-sable.vercel.app" in settings.cors_origins_list
    assert settings.cors_origin_regex
