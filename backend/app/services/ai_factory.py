"""Factory for creating AI service instances with the shared AsyncSession.

All AI services are stateless and receive their dependencies through
the constructor. This factory wires together the shared SQLAlchemy
AsyncSession, the pgvector repository, the embedding service, the
Gemini LLM provider, and the quiz repository.

The factory is dependency-injection friendly: each creator function
accepts an AsyncSession and optional overrides so that tests can inject
mocks for the LLM provider and embedding service.
"""

from __future__ import annotations

from typing import Any, Protocol

from sqlalchemy.ext.asyncio import AsyncSession

from ai.adaptive.analyzer import ConceptPerformanceAnalyzer
from ai.adaptive.repository import AdaptiveRepository
from ai.adaptive.service import AdaptiveService
from ai.embeddings import EmbeddingService
from ai.exceptions import AIConfigurationError
from ai.ingestion.service import DocumentIngestionService
from ai.lessons.service import LessonService
from ai.provider.gemini import GeminiProvider
from ai.provider.protocol import LLMProvider
from ai.quizzes.repository import QuizRepository
from ai.quizzes.service import QuizService
from ai.tutor.context import ContextAssembler
from ai.tutor.service import TutorService
from ai.vector.repository import PgVectorRepository


class MockLLMProvider(Protocol):
    """Protocol for mock LLM providers used in tests."""

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.3,
        max_output_tokens: int = 1500,
    ) -> str:
        ...


def create_embedding_service() -> EmbeddingService:
    """Create an EmbeddingService instance (synchronous model loader)."""
    return EmbeddingService()


def create_vector_store(session: AsyncSession) -> PgVectorRepository:
    """Create a PgVectorRepository backed by the shared AsyncSession."""
    return PgVectorRepository(session)


def create_quiz_repository(session: AsyncSession) -> QuizRepository:
    """Create a QuizRepository backed by the shared AsyncSession."""
    return QuizRepository(session)


def create_llm_provider(
    override: LLMProvider | None = None,
) -> LLMProvider:
    """Create a GeminiProvider, or return an injected override.

    If ``override`` is provided (e.g. a mock in tests), it is returned
    directly. Otherwise a real GeminiProvider is constructed, which reads
    GEMINI_API_KEY and GEMINI_MODEL_ID from the AI settings.
    """
    if override is not None:
        return override
    try:
        return GeminiProvider()
    except AIConfigurationError as exc:
        # Re-raise with a clear message for the route layer to map to 503.
        raise exc


def create_ingestion_service(
    session: AsyncSession,
    embedding_service: EmbeddingService | None = None,
    vector_store: PgVectorRepository | None = None,
) -> DocumentIngestionService:
    """Create a DocumentIngestionService with shared dependencies."""
    emb = embedding_service or create_embedding_service()
    vs = vector_store or create_vector_store(session)
    return DocumentIngestionService(embedding_service=emb, vector_store=vs)


def create_lesson_service(
    session: AsyncSession,
    embedding_service: EmbeddingService | None = None,
    vector_store: PgVectorRepository | None = None,
    llm_provider: LLMProvider | None = None,
) -> LessonService:
    """Create a LessonService with shared dependencies."""
    emb = embedding_service or create_embedding_service()
    vs = vector_store or create_vector_store(session)
    llm = create_llm_provider(llm_provider)
    return LessonService(
        embedding_service=emb,
        vector_store=vs,
        llm_provider=llm,
    )


def create_tutor_service(
    session: AsyncSession,
    embedding_service: EmbeddingService | None = None,
    vector_store: PgVectorRepository | None = None,
    llm_provider: LLMProvider | None = None,
) -> TutorService:
    """Create a TutorService with shared dependencies."""
    emb = embedding_service or create_embedding_service()
    vs = vector_store or create_vector_store(session)
    context_assembler = ContextAssembler(
        embedding_service=emb, vector_store=vs
    )
    llm = create_llm_provider(llm_provider)
    return TutorService(
        context_assembler=context_assembler,
        llm_provider=llm,
    )


def create_quiz_service(
    session: AsyncSession,
    embedding_service: EmbeddingService | None = None,
    vector_store: PgVectorRepository | None = None,
    llm_provider: LLMProvider | None = None,
    quiz_repository: QuizRepository | None = None,
) -> QuizService:
    """Create a QuizService with shared dependencies."""
    emb = embedding_service or create_embedding_service()
    vs = vector_store or create_vector_store(session)
    qr = quiz_repository or create_quiz_repository(session)
    llm = create_llm_provider(llm_provider)
    return QuizService(
        embedding_service=emb,
        vector_store=vs,
        llm_provider=llm,
        quiz_repository=qr,
    )


def create_adaptive_service(
    session: AsyncSession,
    embedding_service: EmbeddingService | None = None,
    vector_store: PgVectorRepository | None = None,
    llm_provider: LLMProvider | None = None,
    quiz_repository: QuizRepository | None = None,
) -> AdaptiveService:
    """Create an AdaptiveService with shared dependencies."""
    emb = embedding_service or create_embedding_service()
    vs = vector_store or create_vector_store(session)
    qr = quiz_repository or create_quiz_repository(session)
    context_assembler = ContextAssembler(
        embedding_service=emb, vector_store=vs
    )
    analyzer = ConceptPerformanceAnalyzer()
    adaptive_repo = AdaptiveRepository(quiz_repository=qr)
    llm = create_llm_provider(llm_provider)
    quiz_service = QuizService(
        embedding_service=emb,
        vector_store=vs,
        llm_provider=llm,
        quiz_repository=qr,
    )
    return AdaptiveService(
        analyzer=analyzer,
        repository=adaptive_repo,
        context_assembler=context_assembler,
        llm_provider=llm,
        quiz_service=quiz_service,
        quiz_repository=qr,
    )
