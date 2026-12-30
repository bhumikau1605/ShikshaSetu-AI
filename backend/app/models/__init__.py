"""Application models package.

Registers all application (non-AI) SQLAlchemy models on the shared
``Base`` metadata. AI-domain models are registered in ``ai.py`` and
imported from the ``ai.*`` package once it has been integrated (Phase 1B).
"""

from __future__ import annotations

from app.models.base import Base

__all__ = ["Base"]
