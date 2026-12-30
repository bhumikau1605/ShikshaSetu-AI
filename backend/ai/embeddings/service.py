"""Multilingual embedding service using sentence-transformers.

Wraps ``intfloat/multilingual-e5-small`` (384-dimensional) with E5's
required prefixes:

- ``passage: `` for document passages
- ``query: `` for search queries

The model is loaded lazily and reused across calls. All embeddings are
L2-normalized and returned as plain float lists compatible with pgvector.

The service is designed so the underlying model can be replaced with a
test double for offline unit testing.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from ai.config import AISettings, get_settings
from ai.embeddings.schemas import EmbeddingResult
from ai.exceptions import (
    EmbeddingDimensionError,
    EmbeddingGenerationError,
    EmbeddingModelLoadError,
)

# E5 model prefixes — applied exactly once.
PASSAGE_PREFIX = "passage: "
QUERY_PREFIX = "query: "

# Expected dimension for intfloat/multilingual-e5-small.
EXPECTED_DIMENSION = 384


@runtime_checkable
class EmbeddingModel(Protocol):
    """Protocol for the underlying sentence-transformers model.

    Allows test doubles to replace the real model without network access.
    """

    def encode(
        self,
        sentences: str | list[str],
        *,
        convert_to_numpy: bool = True,
        normalize_embeddings: bool = True,
        show_progress_bar: bool = False,
    ) -> object:
        ...


class EmbeddingService:
    """Service for generating multilingual text embeddings.

    Uses the E5 multilingual model with passage/query prefixes.
    Model loading is lazy: the model is only downloaded/initialized on
    first use.
    """

    def __init__(
        self,
        model_id: str | None = None,
        device: str | None = None,
        settings: AISettings | None = None,
        model: EmbeddingModel | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._model_id = model_id or settings.EMBEDDING_MODEL_ID
        self._device = device or settings.AI_DEVICE
        self._settings = settings
        self._model: EmbeddingModel | None = model

    @property
    def model_id(self) -> str:
        return self._model_id

    @property
    def dimension(self) -> int:
        return EXPECTED_DIMENSION

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def _ensure_loaded(self) -> EmbeddingModel:
        """Lazy-load the sentence-transformers model."""
        if self._model is not None:
            return self._model

        try:
            from sentence_transformers import SentenceTransformer
        except ImportError as exc:
            raise EmbeddingModelLoadError(
                "sentence-transformers is not installed. "
                "Install it with: pip install sentence-transformers"
            ) from exc

        try:
            model = SentenceTransformer(
                self._model_id,
                device=self._device,
                trust_remote_code=False,
            )
        except Exception as exc:
            raise EmbeddingModelLoadError(
                f"Failed to load embedding model '{self._model_id}': {exc}"
            ) from exc

        self._model = model
        return model

    def _apply_prefix(self, text: str, prefix: str) -> str:
        """Apply an E5 prefix exactly once.

        Raises EmbeddingGenerationError if the text already starts with
        the same prefix (to prevent double-prefixing).
        """
        if text.startswith(prefix):
            raise EmbeddingGenerationError(
                f"Text already starts with prefix '{prefix.strip()}'; "
                "refusing to double-prefix."
            )
        return prefix + text

    def _normalize_vector(self, vector: list[float]) -> list[float]:
        """L2-normalize a vector to unit length."""
        import math

        norm = math.sqrt(sum(x * x for x in vector))
        if norm == 0.0:
            return vector
        return [x / norm for x in vector]

    def _encode_single(self, text: str, prefix: str) -> EmbeddingResult:
        """Embed a single text with the given prefix."""
        model = self._ensure_loaded()

        prefixed = self._apply_prefix(text, prefix)

        try:
            raw = model.encode(
                prefixed,
                convert_to_numpy=True,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
        except Exception as exc:
            raise EmbeddingGenerationError(
                f"Failed to embed text with model '{self._model_id}': {exc}"
            ) from exc

        # Sentence-transformers returns a numpy array; convert to list.
        if hasattr(raw, "tolist"):
            embedding = raw.tolist()
        else:
            embedding = list(raw)

        if len(embedding) != EXPECTED_DIMENSION:
            raise EmbeddingDimensionError(
                f"Expected embedding dimension {EXPECTED_DIMENSION}, "
                f"got {len(embedding)}"
            )

        # Ensure L2 normalization (sentence-transformers may already do
        # this, but we enforce it for consistency with pgvector).
        embedding = self._normalize_vector(embedding)

        return EmbeddingResult(
            text=text,
            embedding=embedding,
            dimension=len(embedding),
            model_id=self._model_id,
            prefix=prefix.strip(),
        )

    def embed_passage(self, text: str) -> EmbeddingResult:
        """Embed a document passage with the ``passage:`` prefix."""
        return self._encode_single(text, PASSAGE_PREFIX)

    def embed_query(self, text: str) -> EmbeddingResult:
        """Embed a search query with the ``query:`` prefix."""
        return self._encode_single(text, QUERY_PREFIX)

    def embed_passages(self, texts: list[str]) -> list[EmbeddingResult]:
        """Embed multiple document passages with the ``passage:`` prefix."""
        return [self.embed_passage(t) for t in texts]

    def embed_queries(self, texts: list[str]) -> list[EmbeddingResult]:
        """Embed multiple search queries with the ``query:`` prefix."""
        return [self.embed_query(t) for t in texts]
