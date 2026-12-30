"""Phone number normalisation and masking helpers (Phase 4)."""

import re

_PHONE_SEPARATORS = re.compile(r"[\s\-().]")
_PHONE_PATTERN = re.compile(r"^\+?[0-9]{7,15}$")


def normalize_phone(value: str | None) -> str | None:
    """Return a compact ``+`` / digits phone number, or ``None`` when empty.

    Accepts spaces, dashes, dots and brackets as separators. Raises
    ``ValueError`` when the cleaned value is not 7–15 digits with an optional
    leading ``+`` country code.
    """
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Phone number must be text.")
    cleaned = _PHONE_SEPARATORS.sub("", value.strip())
    if not cleaned:
        return None
    if not _PHONE_PATTERN.fullmatch(cleaned):
        raise ValueError(
            "Enter a valid phone number (7–15 digits, optional country code)."
        )
    return cleaned


def mask_phone(value: str | None) -> str:
    """Mask a phone number, keeping only the last four digits."""
    digits = re.sub(r"\D", "", value or "")
    if len(digits) <= 4:
        return "*" * len(digits)
    return "*" * (len(digits) - 4) + digits[-4:]
