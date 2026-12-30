"""Contact email normalisation and masking helpers (Feature 2)."""

from __future__ import annotations


def normalize_email(value: str | None) -> str | None:
    """Return a trimmed, lower-cased email address, or ``None`` when empty.

    Pydantic's ``EmailStr`` validates the address at the API boundary; this
    helper only canonicalises values that are already accepted or stored.
    """
    if value is None:
        return None
    cleaned = str(value).strip().lower()
    return cleaned or None


def mask_email(value: str | None) -> str | None:
    """Mask an email address for display, e.g. ``a***@example.com``.

    Used in family-circle responses and alert notification logs so full
    contact addresses are not echoed back in delivery summaries.
    """
    email = normalize_email(value)
    if not email:
        return None
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if not local:
        masked_local = "***"
    elif len(local) == 1:
        masked_local = local[0] + "***"
    else:
        masked_local = local[0] + "***"
    return f"{masked_local}@{domain}"
