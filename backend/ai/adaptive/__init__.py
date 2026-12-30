"""Adaptive learning package for the AI Backend (Phase 7)."""

from ai.adaptive.analyzer import ConceptPerformanceAnalyzer
from ai.adaptive.repository import AdaptiveRepository
from ai.adaptive.schemas import (
    ConceptPerformanceAnalysis,
    ConceptPerformanceRecord,
    RelearningMaterial,
    WeakConcept,
)
from ai.adaptive.service import AdaptiveService, AdaptiveServiceError

__version__ = "0.1.0"

__all__ = [
    "AdaptiveService",
    "AdaptiveServiceError",
    "AdaptiveRepository",
    "ConceptPerformanceAnalyzer",
    "ConceptPerformanceAnalysis",
    "ConceptPerformanceRecord",
    "RelearningMaterial",
    "WeakConcept",
]
