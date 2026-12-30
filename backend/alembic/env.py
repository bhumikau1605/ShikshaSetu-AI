"""Alembic environment configuration for async SQLAlchemy + PostgreSQL.

Supports both offline and online migration modes. The online mode creates
an async engine from ``app.config.settings.DATABASE_URL`` and runs
migrations within an async connection using ``run_sync``.

AI-domain models are registered via ``app.models.ai.register_ai_models()``
so that all 10 AI tables participate in autogeneration once the AI package
is integrated (Phase 1B). Until then, only application tables are present
in the metadata.
"""

from __future__ import annotations

import asyncio
from logging.config import fileConfig

from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from alembic import context

from app.config import settings
from app.models.ai import register_ai_models
from app.models.base import Base

# Ensure AI models are registered on Base.metadata (no-op if ai.* unavailable).
register_ai_models()

# Alembic Config object
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Target metadata for autogeneration
target_metadata = Base.metadata


def get_url() -> str:
    """Return the DATABASE_URL from application settings."""
    url = settings.DATABASE_URL
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env "
            "(e.g. postgresql+asyncpg://user:password@localhost:5432/db)."
        )
    return url


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    No database connection is made; SQL is emitted to stdout.
    """
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Run migrations within a sync connection context (called via run_sync)."""
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    """Run migrations in 'online' mode using an async engine."""
    connectable = create_async_engine(
        get_url(),
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
