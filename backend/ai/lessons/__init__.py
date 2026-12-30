"""Lesson generation package for the AI Backend."""

from ai.lessons.schemas import GlossaryEntry, LessonResponse, LessonSection, SourceReference
from ai.lessons.service import LessonService, LessonGenerationError, LessonSourceReferenceError

__version__ = "0.1.0"

__all__ = [
    "LessonService",
    "LessonGenerationError",
    "LessonSourceReferenceError",
    "LessonResponse",
    "LessonSection",
    "GlossaryEntry",
    "SourceReference",
]
