"""Tutor package for the AI Backend."""

from ai.tutor.context import ContextAssembler, TutorContext
from ai.tutor.prompts import (
    SUPPORTED_LANGUAGES,
    SUPPORTED_LEVELS,
    SUPPORTED_PREFERENCES,
    build_tutor_prompt,
    validate_language,
    validate_level,
    validate_preference,
)
from ai.tutor.schemas import TutorRequest, TutorResponse, TutorSourceReference
from ai.tutor.service import TutorService, TutorServiceError

__version__ = "0.1.0"

__all__ = [
    "ContextAssembler",
    "TutorContext",
    "TutorRequest",
    "TutorResponse",
    "TutorSourceReference",
    "TutorService",
    "TutorServiceError",
    "build_tutor_prompt",
    "validate_language",
    "validate_level",
    "validate_preference",
    "SUPPORTED_LANGUAGES",
    "SUPPORTED_LEVELS",
    "SUPPORTED_PREFERENCES",
]
