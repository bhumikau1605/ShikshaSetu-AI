"""PostgreSQL async database engine and session management (SQLAlchemy 2.x).

Replaces the previous raw ``sqlite3`` implementation. All database access
goes through an async SQLAlchemy engine with an ``AsyncSession`` factory.
Application code obtains a session via the ``get_session()`` dependency
(or ``async_session_maker`` directly), and the caller owns transaction
commit/rollback. AI repositories receive an injected ``AsyncSession`` and
only call ``flush()`` -- they never commit.

The engine is disposed during FastAPI application shutdown
(``app/main.py`` lifespan).
"""

from __future__ import annotations

from typing import AsyncIterator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import settings

# ---------------------------------------------------------------------------
# Engine and session factory
# ---------------------------------------------------------------------------

_engine = None
_async_session_maker = None


def _get_database_url() -> str:
    """Return the configured DATABASE_URL, raising if not set."""
    url = settings.DATABASE_URL
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env "
            "(e.g. postgresql+asyncpg://user:password@localhost:5432/db)."
        )
    return url


def get_engine():
    """Lazily create and return the async SQLAlchemy engine."""
    global _engine
    if _engine is None:
        _engine = create_async_engine(
            _get_database_url(),
            echo=False,
            pool_pre_ping=True,
        )
    return _engine


def get_async_session_maker() -> async_sessionmaker[AsyncSession]:
    """Lazily create and return the async session factory."""
    global _async_session_maker
    if _async_session_maker is None:
        _async_session_maker = async_sessionmaker(
            get_engine(),
            class_=AsyncSession,
            expire_on_commit=False,
        )
    return _async_session_maker


async def dispose_engine() -> None:
    """Dispose the engine connection pool (call on application shutdown)."""
    global _engine, _async_session_maker
    if _engine is not None:
        await _engine.dispose()
        _engine = None
        _async_session_maker = None


# ---------------------------------------------------------------------------
# Session dependency
# ---------------------------------------------------------------------------

async def get_session() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency that yields an AsyncSession.

    The session is committed on success and rolled back on exception. The
    caller (route handler) is responsible for commit ownership; this
    dependency commits automatically when no exception occurs, matching the
    previous ``db_session()`` behaviour.
    """
    session = get_async_session_maker()()
    try:
        yield session
        await session.commit()
    except Exception:
        await session.rollback()
        raise
    finally:
        await session.close()


async def init_db() -> None:
    """Initialize the database (create tables if not present).

    In production, schema changes are managed via Alembic migrations.
    This function is kept for backwards compatibility and local dev;
    it calls ``Base.metadata.create_all`` which should not be used as
    the production migration strategy once Alembic is in place.
    """
    from app.models.base import Base

    engine = get_engine()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


__all__ = [
    "get_engine",
    "get_async_session_maker",
    "get_session",
    "init_db",
    "dispose_engine",
    "AsyncSession",
]
