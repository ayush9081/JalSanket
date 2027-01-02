"""SQLAlchemy engine, session factory, declarative base and helpers."""

from collections.abc import Generator
from typing import Any

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


class Base(DeclarativeBase):
    """Declarative base for all JalSanket models."""


engine_kwargs: dict[str, Any] = {"pool_pre_ping": True}

# SQLite needs check_same_thread=False when used with FastAPI's threadpool.
if settings.database_url.lower().startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(settings.database_url, **engine_kwargs)

if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency that yields a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_flood_reports_sqlite() -> None:
    """Rebuild an older SQLite ``flood_reports`` table in place (Phase 3).

    SQLite cannot alter CHECK constraints or add columns that carry new
    constraints, so when a Phase-2 table is detected (missing ``photo_url``
    and/or the ``blocked_route`` category) its rows are copied into the
    current schema. Safe to call repeatedly: it returns immediately once the
    table is up to date, and a fresh database never enters this path.
    """
    if engine.dialect.name != "sqlite":
        return

    from sqlalchemy.schema import CreateTable

    from app.models.report import FloodReport

    table = FloodReport.__table__
    raw = engine.raw_connection()
    try:
        cursor = raw.cursor()
        row = cursor.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='flood_reports'"
        ).fetchone()
        if not row or not row[0]:
            return
        create_sql = str(row[0])
        existing_cols = [
            info[1] for info in cursor.execute("PRAGMA table_info(flood_reports)").fetchall()
        ]
        if "photo_url" in existing_cols and "'blocked_route'" in create_sql:
            return

        common_cols = [col.name for col in table.columns if col.name in existing_cols]
        column_list = ", ".join(f'"{name}"' for name in common_cols)
        new_ddl = str(CreateTable(table).compile(dialect=engine.dialect))

        cursor.execute("PRAGMA foreign_keys=OFF")
        cursor.execute("DROP TABLE IF EXISTS flood_reports__phase2_backup")
        cursor.execute("ALTER TABLE flood_reports RENAME TO flood_reports__phase2_backup")
        cursor.execute("DROP INDEX IF EXISTS ix_flood_reports_user_id")
        cursor.execute(new_ddl)
        cursor.execute(
            f"INSERT INTO flood_reports ({column_list}) "
            f"SELECT {column_list} FROM flood_reports__phase2_backup"
        )
        cursor.execute("DROP TABLE flood_reports__phase2_backup")
        cursor.execute(
            "CREATE INDEX IF NOT EXISTS ix_flood_reports_user_id "
            "ON flood_reports (user_id)"
        )
        raw.commit()
        cursor.execute("PRAGMA foreign_keys=ON")
    except Exception:
        raw.rollback()
        raise
    finally:
        raw.close()


def _migrate_users_email_verification() -> None:
    """Add email-verification columns to an existing ``users`` table.

    SQLite and PostgreSQL both support ``ALTER TABLE ... ADD COLUMN``, so no
    table rebuild is needed. Accounts that already existed before email
    verification was introduced are grandfathered as verified (otherwise every
    pre-existing user would suddenly be locked out). Fresh databases already
    have the columns from ``create_all`` and never enter this path.
    """
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("users")}
    is_sqlite = engine.dialect.name == "sqlite"
    true_literal = "1" if is_sqlite else "TRUE"
    statements: list[str] = []
    if "email_verified" not in existing:
        statements.append(
            "ALTER TABLE users ADD COLUMN email_verified "
            f"BOOLEAN NOT NULL DEFAULT {true_literal}"
        )
    if "email_verified_at" not in existing:
        column_type = "DATETIME" if is_sqlite else "TIMESTAMP WITH TIME ZONE"
        statements.append(
            f"ALTER TABLE users ADD COLUMN email_verified_at {column_type}"
        )
    if not statements:
        return

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
        connection.execute(
            text(
                "UPDATE users SET email_verified_at = created_at "
                f"WHERE email_verified = {true_literal} AND email_verified_at IS NULL"
            )
        )


def _migrate_circle_member_emails() -> None:
    """Add optional alert-email columns to an existing ``circle_members`` table.

    SQLite and PostgreSQL both support ``ALTER TABLE ... ADD COLUMN``, so no
    table rebuild is needed. Existing members stay without an email (and are
    therefore never emailed) until the owner adds and verifies one. Fresh
    databases already have the columns from ``create_all``.
    """
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "circle_members" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("circle_members")}
    is_sqlite = engine.dialect.name == "sqlite"
    false_literal = "0" if is_sqlite else "FALSE"
    timestamp_type = "DATETIME" if is_sqlite else "TIMESTAMP WITH TIME ZONE"
    statements: list[str] = []
    if "email" not in existing:
        statements.append("ALTER TABLE circle_members ADD COLUMN email VARCHAR(254)")
    if "email_verified" not in existing:
        statements.append(
            "ALTER TABLE circle_members ADD COLUMN email_verified "
            f"BOOLEAN NOT NULL DEFAULT {false_literal}"
        )
    if "email_verified_at" not in existing:
        statements.append(
            f"ALTER TABLE circle_members ADD COLUMN email_verified_at {timestamp_type}"
        )
    if "email_verification_token_hash" not in existing:
        statements.append(
            "ALTER TABLE circle_members ADD COLUMN email_verification_token_hash "
            "VARCHAR(64)"
        )
    if "email_verification_expires_at" not in existing:
        statements.append(
            "ALTER TABLE circle_members ADD COLUMN email_verification_expires_at "
            f"{timestamp_type}"
        )
    if "email_verification_sent_at" not in existing:
        statements.append(
            "ALTER TABLE circle_members ADD COLUMN email_verification_sent_at "
            f"{timestamp_type}"
        )
    if not statements:
        return

    with engine.begin() as connection:
        for statement in statements:
            connection.execute(text(statement))
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS "
                "ix_circle_members_email_verification_token_hash "
                "ON circle_members (email_verification_token_hash)"
            )
        )


def _migrate_users_token_version() -> None:
    """Add the ``users.token_version`` column used to revoke old JWTs.

    Existing rows default to version 0, so tokens issued before this column
    existed (which have no ``ver`` claim) stay valid until that account resets
    its password, at which point its version is bumped and all older tokens
    are rejected. Fresh databases already have the column from ``create_all``.
    """
    from sqlalchemy import inspect, text

    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("users")}
    if "token_version" in existing:
        return

    with engine.begin() as connection:
        connection.execute(
            text(
                "ALTER TABLE users ADD COLUMN token_version "
                "INTEGER NOT NULL DEFAULT 0"
            )
        )


def init_db() -> None:
    """Create missing tables and apply small built-in migrations.

    Importing ``app.models`` registers every model on ``Base.metadata``.
    SQLite is the local database; PostgreSQL deployments can additionally apply
    the Row-Level Security policies in ``backend/migrations/postgres_rls.sql``
    (defence in depth on top of the API's server-side ownership checks).
    For larger schema changes in production, use Alembic migrations later.
    """
    from app import models  # noqa: F401  (ensures models are registered)

    Base.metadata.create_all(bind=engine)
    _migrate_flood_reports_sqlite()
    _migrate_users_email_verification()
    _migrate_users_token_version()
    _migrate_circle_member_emails()
