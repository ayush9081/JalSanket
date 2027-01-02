"""Password hashing (argon2id), JWT creation and authentication dependencies."""

from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Annotated

import bcrypt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.user import User

# auto_error=False lets us return consistent JSON 401 responses ourselves.
bearer_scheme = HTTPBearer(auto_error=False, description="JWT access token")


@lru_cache(maxsize=1)
def _argon2_hasher() -> PasswordHasher:
    """Argon2id hasher with explicit, reviewed parameters (OWASP baseline).

    * type: Argon2id (hybrid of Argon2i and Argon2d; recommended default)
    * memory: 64 MiB
    * iterations (time cost): 3
    * parallelism: 4
    * hash / salt length: 32 / 16 bytes
    """
    return PasswordHasher(
        time_cost=3,
        memory_cost=64 * 1024,
        parallelism=4,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )


@lru_cache(maxsize=1)
def _dummy_hash() -> str:
    """A throwaway argon2id hash used to equalise timing for unknown emails."""
    return _argon2_hasher().hash("jalsanket-dummy-password-for-timing")


def _is_argon2_hash(password_hash: str) -> bool:
    return password_hash.startswith("$argon2")


def _is_bcrypt_hash(password_hash: str) -> bool:
    return password_hash.startswith(("$2a$", "$2b$", "$2y$"))


def hash_password(password: str) -> str:
    """Hash a plaintext password with argon2id."""
    if not isinstance(password, str) or not password:
        raise ValueError("Password must be a non-empty string.")
    return _argon2_hasher().hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a password against an argon2id hash (or a legacy bcrypt hash).

    Uses the library's constant-time verification. Unknown or malformed hashes
    fail closed. Legacy bcrypt hashes are still accepted so existing accounts
    keep working; callers should upgrade them via :func:`needs_rehash`.
    """
    if not isinstance(plain_password, str) or not isinstance(password_hash, str):
        return False
    if not password_hash:
        return False

    if _is_argon2_hash(password_hash):
        try:
            return _argon2_hasher().verify(password_hash, plain_password)
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            return False

    if _is_bcrypt_hash(password_hash):
        try:
            return bcrypt.checkpw(
                plain_password.encode("utf-8"), password_hash.encode("utf-8")
            )
        except (ValueError, TypeError):
            return False

    return False


def needs_rehash(password_hash: str) -> bool:
    """True when a stored hash is legacy (bcrypt) or uses outdated parameters."""
    if not isinstance(password_hash, str) or not password_hash:
        return True
    if not _is_argon2_hash(password_hash):
        return True
    try:
        return _argon2_hasher().check_needs_rehash(password_hash)
    except (InvalidHashError, VerificationError):
        return True


def verify_password_or_dummy(plain_password: str, password_hash: str | None) -> bool:
    """Constant-work login check: unknown accounts still pay for one verification.

    Always returns False when ``password_hash`` is None (account not found).
    """
    if not password_hash:
        try:
            _argon2_hasher().verify(_dummy_hash(), plain_password or "")
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            pass
        return False
    return verify_password(plain_password, password_hash)


def upgrade_password_hash_if_needed(
    db: Session, user: User, plain_password: str
) -> bool:
    """Transparently rehash a legacy (bcrypt) hash with argon2id after login.

    Returns True when the stored hash was upgraded. Never logs the password or
    the hash. A failure to write the upgrade never blocks a valid login.
    """
    if not needs_rehash(user.password_hash):
        return False
    try:
        user.password_hash = hash_password(plain_password)
        db.commit()
        db.refresh(user)
        return True
    except Exception:  # pragma: no cover - defensive; login still succeeds
        db.rollback()
        return False


def create_access_token(
    subject: str | int,
    expires_delta: timedelta | None = None,
    *,
    token_version: int = 0,
) -> str:
    """Create a signed JWT access token for the given user id.

    ``token_version`` is embedded as the ``ver`` claim and must match the
    user's current ``token_version``; a password reset bumps that counter so
    every previously issued token is rejected.
    """
    now = datetime.now(timezone.utc)
    expire = now + (
        expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    )
    payload = {
        "sub": str(subject),
        "iat": now,
        "exp": expire,
        "type": "access",
        "ver": int(token_version or 0),
    }
    return jwt.encode(
        payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )


def _unauthorized(detail: str = "Could not validate credentials.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve the authenticated user from the Bearer token, or raise 401."""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise _unauthorized("Not authenticated.")

    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except JWTError:
        raise _unauthorized() from None

    if payload.get("type") != "access":
        raise _unauthorized()

    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        raise _unauthorized() from None

    user = db.get(User, user_id)
    if user is None:
        raise _unauthorized()

    # Tokens issued before token versioning existed have no ``ver`` claim and
    # are treated as version 0. After a password reset bumps the account's
    # version, every token with an older version stops working.
    raw_version = payload.get("ver", 0)
    if isinstance(raw_version, bool) or not isinstance(raw_version, int):
        raise _unauthorized()
    if raw_version != int(user.token_version or 0):
        raise _unauthorized()
    return user


def get_current_verified_user(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Allow only accounts with a verified email address, otherwise raise 403."""
    if not current_user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "email_not_verified",
                "message": "Please verify your email address to access this feature.",
            },
        )
    return current_user


def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Allow only administrators through, otherwise raise 403."""
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges are required for this resource.",
        )
    return current_user
