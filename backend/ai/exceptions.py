"""Typed AI-domain exceptions.

N's App Backend translates these into appropriate HTTP status codes and
response formats. Internal details (API keys, stack traces, credentials)
are never leaked through these exceptions.
"""

from __future__ import annotations


class AIError(Exception):
    """Base exception for all AI-domain errors."""

    def __init__(self, message: str, details: dict | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class AIConfigurationError(AIError):
    """Missing or invalid AI configuration (e.g. API key, model ID)."""


class AIProviderAuthenticationError(AIError):
    """Invalid Gemini credentials or authentication failure."""


class AIProviderRateLimitError(AIError):
    """Gemini rate limit or quota exceeded."""


class AIProviderTimeoutError(AIError):
    """Gemini request timed out."""


class AIProviderUnavailableError(AIError):
    """Gemini service is unavailable or returned an error."""


class AIOutputValidationError(AIError):
    """Malformed or invalid model output that failed Pydantic validation."""


class InsufficientDocumentContextError(AIError):
    """Not enough source material in the uploaded document to answer."""


class VectorStoreError(AIError):
    """Vector storage or retrieval failure."""


class InvalidQuizSubmissionError(AIError):
    """Unknown question ID or option ID in a quiz submission."""


class PDFValidationError(AIError):
    """Base exception for PDF validation errors."""


class InvalidPDFError(PDFValidationError):
    """Corrupt, malformed, or unreadable PDF (invalid signature or structure)."""


class PasswordProtectedPDFError(PDFValidationError):
    """PDF is password-protected and cannot be processed without credentials."""


class OCRRequiredError(PDFValidationError):
    """PDF appears scanned/image-only and contains no extractable text; OCR required."""


class PDFSizeLimitExceededError(PDFValidationError):
    """PDF file size exceeds the configured maximum."""


class PDFPageLimitExceededError(PDFValidationError):
    """PDF page count exceeds the configured maximum."""


class EmbeddingError(AIError):
    """Base exception for embedding generation failures."""


class EmbeddingModelLoadError(EmbeddingError):
    """Failed to load the embedding model."""


class EmbeddingDimensionError(EmbeddingError):
    """Embedding dimension does not match the expected dimension."""


class EmbeddingGenerationError(EmbeddingError):
    """Failed to generate embeddings for text."""


class VectorStoreUnavailableError(VectorStoreError):
    """Vector store is unavailable (e.g. pgvector extension missing)."""


class DocumentNotFoundError(AIError):
    """Requested document ID does not exist in the vector store."""


class EmptyDocumentError(AIError):
    """Document has no extractable text chunks to index."""


class LessonGenerationError(AIError):
    """Base exception for lesson generation failures."""


class LessonSourceReferenceError(LessonGenerationError):
    """Gemini returned source references that do not match retrieved chunks."""


class TutorServiceError(AIError):
    """Base exception for tutor service failures."""


class MemoryServiceError(AIError):
    """Base exception for memory service failures."""


class QuizServiceError(AIError):
    """Base exception for quiz service failures."""


class QuizGenerationError(QuizServiceError):
    """Quiz generation failure after repair attempts."""


class AdaptiveServiceError(AIError):
    """Base exception for adaptive service failures."""


__all__ = [
    "AIError",
    "AIConfigurationError",
    "AIProviderAuthenticationError",
    "AIProviderRateLimitError",
    "AIProviderTimeoutError",
    "AIProviderUnavailableError",
    "AIOutputValidationError",
    "InsufficientDocumentContextError",
    "VectorStoreError",
    "InvalidQuizSubmissionError",
    "PDFValidationError",
    "InvalidPDFError",
    "PasswordProtectedPDFError",
    "OCRRequiredError",
    "PDFSizeLimitExceededError",
    "PDFPageLimitExceededError",
    "EmbeddingError",
    "EmbeddingModelLoadError",
    "EmbeddingDimensionError",
    "EmbeddingGenerationError",
    "VectorStoreUnavailableError",
    "DocumentNotFoundError",
    "EmptyDocumentError",
    "LessonGenerationError",
    "LessonSourceReferenceError",
    "TutorServiceError",
    "MemoryServiceError",
    "QuizServiceError",
    "QuizGenerationError",
    "AdaptiveServiceError",
]
