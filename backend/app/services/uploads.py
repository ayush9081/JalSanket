"""Safe local photo uploads for community reports.

Photos are sent as base64 JSON (no multipart dependency required), validated
by declared content type, file extension and magic bytes, capped at
``settings.max_upload_bytes`` (5 MB by default) and saved under
``{uploads_path}/reports/`` with a random, unguessable filename. The folder is
served read-only at ``/uploads`` by FastAPI's StaticFiles.
"""

from __future__ import annotations

import base64
import binascii
import re
import uuid
from pathlib import Path

from fastapi import HTTPException, status

from app.config import settings

PHOTO_SUBDIR = "reports"
PHOTO_URL_PATTERN = re.compile(r"^/uploads/reports/[0-9a-f]{32}\.(jpg|png|webp)$")

# content type -> (canonical extension, allowed filename extensions)
ALLOWED_PHOTO_TYPES: dict[str, tuple[str, tuple[str, ...]]] = {
    "image/jpeg": ("jpg", (".jpg", ".jpeg")),
    "image/png": ("png", (".png",)),
    "image/webp": ("webp", (".webp",)),
}


def _sniff_image_type(data: bytes) -> str | None:
    """Return the image MIME type implied by magic bytes, or None."""
    if len(data) >= 3 and data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if (
        len(data) >= 12
        and data[:4] == b"RIFF"
        and data[8:12] == b"WEBP"
    ):
        return "image/webp"
    return None


def decode_photo_payload(data: str) -> bytes:
    """Decode raw base64 or a ``data:image/...;base64,`` data URL."""
    payload = (data or "").strip()
    if payload.lower().startswith("data:"):
        marker = ";base64,"
        index = payload.lower().find(marker)
        if index == -1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Photo data must be base64 encoded.",
            )
        payload = payload[index + len(marker) :]
    payload = "".join(payload.split())
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Photo data is empty.",
        )
    try:
        return base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Photo data is not valid base64.",
        ) from exc


def save_report_photo(filename: str, content_type: str, data: str) -> dict[str, object]:
    """Validate and store an uploaded report photo. Returns upload metadata."""
    declared_type = (content_type or "").split(";")[0].strip().lower()
    if declared_type not in ALLOWED_PHOTO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported photo type. Upload a JPG, PNG or WebP image.",
        )
    canonical_ext, allowed_exts = ALLOWED_PHOTO_TYPES[declared_type]
    lower_name = Path(filename or "").name.lower()
    if not lower_name or Path(lower_name).suffix not in allowed_exts:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                "Photo filename does not match its type. "
                "Use .jpg / .jpeg, .png or .webp."
            ),
        )

    raw = decode_photo_payload(data)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Photo file is empty.",
        )
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,  # Content Too Large
            detail=(
                f"Photo is too large. Maximum size is {settings.max_upload_size_mb} MB."
            ),
        )

    sniffed = _sniff_image_type(raw)
    if sniffed != declared_type:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                "Photo content does not match its declared type. "
                "Upload a real JPG, PNG or WebP image."
            ),
        )

    target_dir = settings.uploads_path / PHOTO_SUBDIR
    target_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}.{canonical_ext}"
    (target_dir / stored_name).write_bytes(raw)

    return {
        "photo_url": f"/uploads/{PHOTO_SUBDIR}/{stored_name}",
        "content_type": declared_type,
        "size_bytes": len(raw),
        "filename": stored_name,
    }


def validate_photo_url(photo_url: str | None) -> str | None:
    """Accept only photo URLs produced by :func:`save_report_photo`."""
    if photo_url is None:
        return None
    cleaned = photo_url.strip()
    if not cleaned:
        return None
    if not PHOTO_URL_PATTERN.match(cleaned):
        raise HTTPException(
            status_code=422,
            detail=(
                "Photo reference is invalid. Upload the photo again using the "
                "photo upload step."
            ),
        )
    stored_name = cleaned.rsplit("/", 1)[-1]
    candidate = settings.uploads_path / PHOTO_SUBDIR / stored_name
    try:
        resolved = candidate.resolve()
        base = (settings.uploads_path / PHOTO_SUBDIR).resolve()
    except OSError as exc:
        raise HTTPException(
            status_code=422,
            detail="Photo reference could not be verified. Upload the photo again.",
        ) from exc
    if resolved.parent != base or not resolved.is_file():
        raise HTTPException(
            status_code=422,
            detail="Photo could not be found. Upload the photo again.",
        )
    return cleaned
