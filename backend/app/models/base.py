"""Shared SQLAlchemy declarative base for the application and AI domains.

Both application models and AI-domain models register their tables on this
single metadata so that Alembic can manage all tables in one migration
history.

When the AI package (``ai.*``) has been integrated into this repository
(Phase 1B), ``ai.database.AIBase`` is imported and re-exported as ``Base``,
so AI models that inherit from ``AIBase`` automatically share the same
metadata as application models. Until the AI package is available, a
standalone ``Base`` is provided for application models.
"""

from __future__ import annotations

try:
    from ai.database import AIBase as Base
except ImportError:  # pragma: no cover - fallback until AI package is copied
    from sqlalchemy.orm import DeclarativeBase

    class Base(DeclarativeBase):
        """Fallback declarative base used before the AI package is integrated."""

        pass


__all__ = ["Base"]
