"""Hybrid RAG engine: Gemini embeddings (cosine) + PostgreSQL full-text search fused via RRF."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import numpy as np
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import AsyncSession, get_session
from app.services.llm import _get_client
from app.services.pdf_service import search_pdf_chunks

logger = logging.getLogger(__name__)

EMBED_BATCH_SIZE = 32
RRF_K = 60


def embed_texts(texts: list[str]) -> list[np.ndarray]:
    """Embed a batch of texts into L2-normalized float32 vectors using Gemini."""
    if not texts:
        return []
    client = _get_client()
    vectors: list[np.ndarray] = []
    for start in range(0, len(texts), EMBED_BATCH_SIZE):
        batch = texts[start : start + EMBED_BATCH_SIZE]
        res = client.models.embed_content(
            model=settings.GEMINI_EMBED_MODEL,
            contents=batch,
        )
        for item in res.embeddings or []:
            vec = np.array(item.values, dtype=np.float32)
            norm = float(np.linalg.norm(vec))
            if norm > 0:
                vec = vec / norm
            vectors.append(vec)
    return vectors


async def index_pdf_embeddings(pdf_id: str) -> int:
    """Compute and store embeddings for any chunks of pdf_id missing an embedding."""
    async for session in get_session():
        result = await session.execute(
            text(
                "SELECT id, text FROM chunks WHERE pdf_id = :pdf_id AND embedding IS NULL"
            ),
            {"pdf_id": pdf_id},
        )
        rows = result.mappings().all()
    if not rows:
        return 0

    try:
        vectors = await asyncio.to_thread(embed_texts, [r["text"] for r in rows])
    except Exception as exc:
        logger.warning("Embedding generation failed for pdf %s: %s", pdf_id, exc)
        return 0

    async for session in get_session():
        for row, vec in zip(rows, vectors):
            await session.execute(
                text(
                    "UPDATE chunks SET embedding = :embedding WHERE id = :id"
                ),
                {
                    "embedding": vec.astype(np.float32).tobytes(),
                    "id": row["id"],
                },
            )
    return len(vectors)


async def _search_vectors(
    pdf_id: str, query: str, limit: int = 10
) -> list[dict[str, Any]]:
    """Semantic search over stored embeddings using cosine similarity in numpy."""
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT id AS chunk_id, pdf_id, page_num, section, text, embedding
                FROM chunks
                WHERE pdf_id = :pdf_id AND embedding IS NOT NULL
                """
            ),
            {"pdf_id": pdf_id},
        )
        rows = result.mappings().all()
    if not rows:
        return []

    try:
        q_vecs = await asyncio.to_thread(embed_texts, [query])
        if not q_vecs:
            return []
        q_vec = q_vecs[0]
    except Exception as exc:
        logger.warning("Query embedding failed (%s); falling back to FTS only.", exc)
        return []

    doc_vecs = [np.frombuffer(r["embedding"], dtype=np.float32) for r in rows]
    expected_dim = q_vec.shape[0]
    valid = [(r, v) for r, v in zip(rows, doc_vecs) if v.shape[0] == expected_dim]
    if not valid:
        return []

    matrix = np.vstack([v for _, v in valid])
    scores = matrix @ q_vec
    top_idx = np.argsort(scores)[::-1][:limit]

    results: list[dict[str, Any]] = []
    for idx in top_idx:
        row = valid[int(idx)][0]
        results.append(
            {
                "chunk_id": row["chunk_id"],
                "pdf_id": row["pdf_id"],
                "page_num": row["page_num"],
                "section": row["section"] or f"Page {row['page_num']}",
                "text": row["text"],
                "vector_score": float(scores[int(idx)]),
            }
        )
    return results


async def search_hybrid(
    pdf_id: str, query: str, top_k: int = 4
) -> list[dict[str, Any]]:
    """Hybrid search combining PostgreSQL full-text search + Gemini embeddings via RRF."""
    # Backfill embeddings lazily if this PDF was uploaded before RAG was enabled.
    async for session in get_session():
        result = await session.execute(
            text(
                "SELECT 1 FROM chunks WHERE pdf_id = :pdf_id AND embedding IS NULL LIMIT 1"
            ),
            {"pdf_id": pdf_id},
        )
        missing = result.first()
    if missing:
        await index_pdf_embeddings(pdf_id)

    vec_hits = await _search_vectors(pdf_id, query, limit=10)
    fts_hits = await search_pdf_chunks(pdf_id, query, limit=10)

    by_id: dict[str, dict[str, Any]] = {}
    rrf_scores: dict[str, float] = {}

    for rank, hit in enumerate(vec_hits, start=1):
        cid = hit["chunk_id"]
        by_id[cid] = hit
        rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (RRF_K + rank)

    for rank, hit in enumerate(fts_hits, start=1):
        cid = hit["chunk_id"]
        if cid not in by_id:
            by_id[cid] = {
                "chunk_id": cid,
                "pdf_id": hit["pdf_id"],
                "page_num": hit["page_num"],
                "section": f"Page {hit['page_num']}",
                "text": hit["text"],
                "vector_score": None,
            }
        rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (RRF_K + rank)

    ranked_ids = sorted(rrf_scores, key=lambda cid: rrf_scores[cid], reverse=True)[:top_k]
    return [
        {**by_id[cid], "rrf_score": round(rrf_scores[cid], 5)}
        for cid in ranked_ids
    ]


def extract_citations(chunks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen_pages: set[int] = set()
    citations: list[dict[str, Any]] = []
    for chunk in chunks:
        page = int(chunk["page_num"])
        if page in seen_pages:
            continue
        seen_pages.add(page)
        citations.append(
            {
                "page": page,
                "section": chunk.get("section") or f"Page {page}",
            }
        )
    citations.sort(key=lambda c: c["page"])
    return citations
