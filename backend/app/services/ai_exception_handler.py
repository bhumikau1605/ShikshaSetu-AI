"""Maps AI-domain typed exceptions to consistent HTTP error responses.

Route handlers catch AI exceptions and call ``ai_error_to_http`` to
produce a standard ``{"error": ..., "code": ..., "details": ...}`` body
with the appropriate HTTP status code. Internal details (API keys, stack
traces, credentials) are never leaked to clients.
"""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException

from ai.exceptions import (
    AIConfigurationError,
    AIError,
    AIProviderAuthenticationError,
    AIProviderRateLimitError,
    AIProviderTimeoutError,
    AIProviderUnavailableError,
    AIOutputValidationError,
    EmptyDocumentError,
    InsufficientDocumentContextError,
    InvalidPDFError,
    OCRRequiredError,
    PasswordProtectedPDFError,
    PDFPageLimitExceededError,
    PDFSizeLimitExceededError,
    PDFValidationError,
    VectorStoreError,
    VectorStoreUnavailableError,
    DocumentNotFoundError,
    InvalidQuizSubmissionError,
    LessonGenerationError,
    LessonSourceReferenceError,
    QuizServiceError,
    TutorServiceError,
    AdaptiveServiceError,
)


def _error_body(
    *,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a consistent error response body."""
    body: dict[str, Any] = {"error": message, "code": code}
    if details:
        body["details"] = details
    return body


def ai_error_to_http(exc: AIError) -> HTTPException:
    """Map an AI-domain exception to an HTTPException.

    Status code mapping:
    - InvalidPDFError, PasswordProtectedPDFError, OCRRequiredError,
      PDFSizeLimitExceededError, PDFPageLimitExceededError -> 400
    - EmptyDocumentError -> 400
    - DocumentNotFoundError -> 404
    - InsufficientDocumentContextError -> 400
    - InvalidQuizSubmissionError -> 400
    - AIConfigurationError, AIProviderAuthenticationError -> 503
    - AIProviderRateLimitError -> 429
    - AIProviderTimeoutError, AIProviderUnavailableError -> 503
    - AIOutputValidationError -> 502
    - VectorStoreError, VectorStoreUnavailableError -> 503
    - LessonGenerationError, LessonSourceReferenceError -> 400
    - QuizServiceError, TutorServiceError, AdaptiveServiceError -> 500
    - AIError (base) -> 500
    """
    details = exc.details or {}

    if isinstance(exc, InvalidPDFError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="invalid_pdf",
                message="The uploaded PDF is corrupt or unreadable.",
                details=details,
            ),
        )
    if isinstance(exc, PasswordProtectedPDFError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="password_protected_pdf",
                message="The PDF is password-protected and cannot be processed.",
                details=details,
            ),
        )
    if isinstance(exc, OCRRequiredError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="ocr_required",
                message="The PDF appears scanned/image-only and contains no extractable text.",
                details=details,
            ),
        )
    if isinstance(exc, PDFSizeLimitExceededError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="pdf_size_limit_exceeded",
                message="The PDF file size exceeds the configured maximum.",
                details=details,
            ),
        )
    if isinstance(exc, PDFPageLimitExceededError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="pdf_page_limit_exceeded",
                message="The PDF page count exceeds the configured maximum.",
                details=details,
            ),
        )
    if isinstance(exc, PDFValidationError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="pdf_validation_error",
                message="PDF validation failed.",
                details=details,
            ),
        )
    if isinstance(exc, EmptyDocumentError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="empty_document",
                message="The document has no extractable text to index.",
                details=details,
            ),
        )
    if isinstance(exc, DocumentNotFoundError):
        return HTTPException(
            status_code=404,
            detail=_error_body(
                code="document_not_found",
                message="The requested document was not found.",
                details=details,
            ),
        )
    if isinstance(exc, InsufficientDocumentContextError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="insufficient_document_context",
                message="Not enough source material in the document to answer.",
                details=details,
            ),
        )
    if isinstance(exc, InvalidQuizSubmissionError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="invalid_quiz_submission",
                message="The quiz submission is invalid.",
                details=details,
            ),
        )
    if isinstance(exc, AIConfigurationError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="ai_configuration_error",
                message="AI service is not configured.",
                details=details,
            ),
        )
    if isinstance(exc, AIProviderAuthenticationError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="ai_authentication_error",
                message="AI provider authentication failed.",
                details=details,
            ),
        )
    if isinstance(exc, AIProviderRateLimitError):
        return HTTPException(
            status_code=429,
            detail=_error_body(
                code="ai_rate_limit",
                message="AI provider rate limit or quota exceeded.",
                details=details,
            ),
        )
    if isinstance(exc, AIProviderTimeoutError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="ai_timeout",
                message="AI provider request timed out.",
                details=details,
            ),
        )
    if isinstance(exc, AIProviderUnavailableError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="ai_unavailable",
                message="AI provider is unavailable.",
                details=details,
            ),
        )
    if isinstance(exc, AIOutputValidationError):
        return HTTPException(
            status_code=502,
            detail=_error_body(
                code="ai_output_validation_error",
                message="AI provider returned invalid output.",
                details=details,
            ),
        )
    if isinstance(exc, VectorStoreUnavailableError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="vector_store_unavailable",
                message="Vector store is unavailable.",
                details=details,
            ),
        )
    if isinstance(exc, VectorStoreError):
        return HTTPException(
            status_code=503,
            detail=_error_body(
                code="vector_store_error",
                message="Vector storage or retrieval failed.",
                details=details,
            ),
        )
    if isinstance(exc, LessonSourceReferenceError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="lesson_source_reference_error",
                message="Generated source references do not match document content.",
                details=details,
            ),
        )
    if isinstance(exc, LessonGenerationError):
        return HTTPException(
            status_code=400,
            detail=_error_body(
                code="lesson_generation_error",
                message="Lesson generation failed.",
                details=details,
            ),
        )
    if isinstance(exc, QuizServiceError):
        return HTTPException(
            status_code=500,
            detail=_error_body(
                code="quiz_service_error",
                message="Quiz service failed.",
                details=details,
            ),
        )
    if isinstance(exc, TutorServiceError):
        return HTTPException(
            status_code=500,
            detail=_error_body(
                code="tutor_service_error",
                message="Tutor service failed.",
                details=details,
            ),
        )
    if isinstance(exc, AdaptiveServiceError):
        return HTTPException(
            status_code=500,
            detail=_error_body(
                code="adaptive_service_error",
                message="Adaptive learning service failed.",
                details=details,
            ),
        )
    if isinstance(exc, AIError):
        return HTTPException(
            status_code=500,
            detail=_error_body(
                code="ai_error",
                message=str(exc.message) or "An AI service error occurred.",
                details=details,
            ),
        )

    # Fallback for unexpected exceptions
    return HTTPException(
        status_code=500,
        detail=_error_body(
            code="internal_error",
            message="An unexpected error occurred.",
        ),
    )
