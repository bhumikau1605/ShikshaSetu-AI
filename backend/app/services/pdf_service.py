"""PDF ingestion, chunking, full-text indexing, search, and cascade delete (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

import pymupdf

from app.config import settings
from app.db import AsyncSession, get_session
from app.services.storage_service import delete_pdf_object, get_pdf_bytes, put_pdf

MAX_PDF_BYTES = 20 * 1024 * 1024  # 20 MB
CHUNK_TARGET_WORDS = 350
CHUNK_OVERLAP_WORDS = 50


def _chunk_page_text(text: str) -> list[str]:
    words = text.split()
    if not words:
        return []
    if len(words) <= CHUNK_TARGET_WORDS:
        return [" ".join(words)]

    chunks: list[str] = []
    step = max(1, CHUNK_TARGET_WORDS - CHUNK_OVERLAP_WORDS)
    for start in range(0, len(words), step):
        piece = " ".join(words[start : start + CHUNK_TARGET_WORDS])
        if piece.strip():
            chunks.append(piece)
        if start + CHUNK_TARGET_WORDS >= len(words):
            break
    return chunks


def _sanitize_fts_query(query: str) -> str:
    """Convert a free-text query to PostgreSQL tsquery syntax (prefix match, OR-joined)."""
    tokens = [t for t in re.findall(r"[\w]+", query, flags=re.UNICODE) if t]
    if not tokens:
        return ""
    return " | ".join(f"{t}:*" for t in tokens[:8])


def _extract_pages(content: bytes) -> list[tuple[int, str]]:
    pages: list[tuple[int, str]] = []
    with pymupdf.open(stream=content, filetype="pdf") as doc:
        for idx, page in enumerate(doc, start=1):
            raw = (page.get_text("text") or "").strip()
            pages.append((idx, raw))
    return pages


def _build_default_steps(pages: list[tuple[int, str]]) -> list[tuple[int, str, int, int, str]]:
    """Build simple grouped lesson steps from pages (works instantly even offline)."""
    if not pages:
        return []
    total = len(pages)
    group_size = 1 if total <= 5 else 2
    steps: list[tuple[int, str, int, int, str]] = []
    order = 1
    for start in range(1, total + 1, group_size):
        end = min(total, start + group_size - 1)
        snippet_source = " ".join(
            text for num, text in pages if start <= num <= end and text
        ).strip()
        first_line = next(
            (line.strip() for line in snippet_source.splitlines() if len(line.strip()) > 3),
            f"Pages {start}–{end}",
        )
        title = first_line[:80]
        summary = " ".join(snippet_source.split()[:40])
        steps.append((order, title, start, end, summary))
        order += 1
    return steps


async def _ensure_learner(session: AsyncSession, learner_id: str) -> None:
    """Insert a demo learner if not already present (no-op if exists)."""
    await session.execute(
        text(
            """
            INSERT INTO learners (id, name) VALUES (:id, :name)
            ON CONFLICT (id) DO NOTHING
            """
        ),
        {
            "id": learner_id,
            "name": "Demo Learner" if learner_id == "default" else learner_id,
        },
    )


async def ingest_pdf(
    *,
    filename: str,
    content: bytes,
    learner_id: str = "default",
    title: str | None = None,
    source_lang: str = "en",
) -> dict[str, Any]:
    """Ingest a PDF: validate, extract pages, chunk, index full-text, store metadata."""
    if not content:
        raise ValueError("Uploaded PDF file is empty.")
    if len(content) > MAX_PDF_BYTES:
        raise ValueError("PDF exceeds 20 MB limit.")
    if not content.startswith(b"%PDF"):
        raise ValueError("File is not a valid PDF document.")

    pdf_id = uuid.uuid4().hex
    safe_name = Path(filename or "document.pdf").name
    clean_title = (title or Path(safe_name).stem or "Untitled PDF").strip()

    try:
        pages = _extract_pages(content)
    except Exception as exc:
        raise ValueError("Could not parse PDF file.") from exc

    if not pages:
        raise ValueError("PDF contains no pages.")

    stored_ref = put_pdf(f"{pdf_id}.pdf", content)

    full_text = " ".join(t for _, t in pages if t).strip()
    quick_summary = " ".join(full_text.split()[:60]) if full_text else ""
    steps = _build_default_steps(pages)

    async for session in get_session():
        await _ensure_learner(session, learner_id)
        await session.execute(
            text(
                """
                INSERT INTO pdfs (id, learner_id, title, filename, file_path, page_count, source_lang, summary, processing_status)
                VALUES (:id, :learner_id, :title, :filename, :file_path, :page_count, :source_lang, :summary, :processing_status)
                """
            ),
            {
                "id": pdf_id,
                "learner_id": learner_id,
                "title": clean_title,
                "filename": safe_name,
                "file_path": stored_ref,
                "page_count": len(pages),
                "source_lang": source_lang,
                "summary": quick_summary,
                "processing_status": "pending",
            },
        )
        for page_num, page_text in pages:
            await session.execute(
                text(
                    "INSERT INTO pdf_pages (pdf_id, page_num, text) VALUES (:pdf_id, :page_num, :text)"
                ),
                {"pdf_id": pdf_id, "page_num": page_num, "text": page_text},
            )
            for chunk_text in _chunk_page_text(page_text):
                chunk_id = uuid.uuid4().hex
                await session.execute(
                    text(
                        """
                        INSERT INTO chunks (id, pdf_id, page_num, section, topic_id, text)
                        VALUES (:id, :pdf_id, :page_num, :section, :topic_id, :text)
                        """
                    ),
                    {
                        "id": chunk_id,
                        "pdf_id": pdf_id,
                        "page_num": page_num,
                        "section": f"Page {page_num}",
                        "topic_id": f"p{page_num}",
                        "text": chunk_text,
                    },
                )
                await session.execute(
                    text(
                        "INSERT INTO chunks_fts (chunk_id, search_vector) VALUES (:chunk_id, to_tsvector('simple', :text))"
                    ),
                    {"chunk_id": chunk_id, "text": chunk_text},
                )
        for order, step_title, start_p, end_p, step_summary in steps:
            await session.execute(
                text(
                    """
                    INSERT INTO lesson_steps (pdf_id, step_order, title, start_page, end_page, summary)
                    VALUES (:pdf_id, :step_order, :title, :start_page, :end_page, :summary)
                    """
                ),
                {
                    "pdf_id": pdf_id,
                    "step_order": order,
                    "title": step_title,
                    "start_page": start_p,
                    "end_page": end_p,
                    "summary": step_summary,
                },
            )

    return await get_pdf_detail(pdf_id) or {}


async def list_pdfs(learner_id: str = "default") -> list[dict[str, Any]]:
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT p.id, p.learner_id, p.title, p.filename, p.file_path, p.page_count, p.source_lang, p.summary, p.processing_status, p.created_at,
                       d.document_id
                FROM pdfs p
                LEFT JOIN sessions s ON s.pdf_id = p.id
                LEFT JOIN documents d ON d.session_id = s.id
                WHERE p.learner_id = :learner_id
                ORDER BY p.created_at DESC
                """
            ),
            {"learner_id": learner_id},
        )
    return [dict(r) for r in result.mappings().all()]


async def get_pdf_detail(pdf_id: str) -> dict[str, Any] | None:
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT id, learner_id, title, filename, file_path, page_count, source_lang, summary, processing_status, created_at
                FROM pdfs
                WHERE id = :pdf_id
                """
            ),
            {"pdf_id": pdf_id},
        )
        row = result.mappings().first()
        if not row:
            return None
        steps_result = await session.execute(
            text(
                """
                SELECT step_order, title, start_page, end_page, summary
                FROM lesson_steps
                WHERE pdf_id = :pdf_id
                ORDER BY step_order ASC
                """
            ),
            {"pdf_id": pdf_id},
        )
        # Resolve document_id via sessions -> documents chain
        doc_result = await session.execute(
            text(
                """
                SELECT d.document_id
                FROM documents d
                JOIN sessions s ON s.id = d.session_id
                WHERE s.pdf_id = :pdf_id
                ORDER BY d.created_at DESC
                LIMIT 1
                """
            ),
            {"pdf_id": pdf_id},
        )
        doc_row = doc_result.mappings().first()
    data = dict(row)
    data["lesson_steps"] = [dict(s) for s in steps_result.mappings().all()]
    if doc_row:
        data["document_id"] = doc_row["document_id"]
    return data


async def get_pdf_file_bytes(pdf_id: str) -> tuple[bytes, str] | None:
    async for session in get_session():
        result = await session.execute(
            text("SELECT file_path, filename FROM pdfs WHERE id = :pdf_id"),
            {"pdf_id": pdf_id},
        )
        row = result.mappings().first()
    if not row:
        return None
    data = get_pdf_bytes(row["file_path"])
    if data is None:
        return None
    return data, row["filename"]


async def get_pdf_page(pdf_id: str, page_num: int) -> dict[str, Any] | None:
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT pdf_id, page_num, text
                FROM pdf_pages
                WHERE pdf_id = :pdf_id AND page_num = :page_num
                """
            ),
            {"pdf_id": pdf_id, "page_num": page_num},
        )
        row = result.mappings().first()
    return dict(row) if row else None


async def search_pdf_chunks(
    pdf_id: str, query: str, limit: int = 5
) -> list[dict[str, Any]]:
    """Search chunks using PostgreSQL full-text search (tsvector + ts_rank_cd)."""
    fts_query = _sanitize_fts_query(query)
    if not fts_query:
        return []
    safe_limit = max(1, min(limit, 20))
    async for session in get_session():
        result = await session.execute(
            text(
                """
                SELECT c.id AS chunk_id, c.pdf_id, c.page_num, c.text,
                       ts_rank_cd(fts.search_vector, to_tsquery('simple', :query)) AS rank
                FROM chunks_fts fts
                JOIN chunks c ON c.id = fts.chunk_id
                WHERE c.pdf_id = :pdf_id
                  AND fts.search_vector @@ to_tsquery('simple', :query)
                ORDER BY rank DESC
                LIMIT :limit
                """
            ),
            {"pdf_id": pdf_id, "query": fts_query, "limit": safe_limit},
        )
    return [dict(r) for r in result.mappings().all()]


async def delete_pdf(pdf_id: str) -> bool:
    async for session in get_session():
        result = await session.execute(
            text("SELECT file_path FROM pdfs WHERE id = :pdf_id"),
            {"pdf_id": pdf_id},
        )
        row = result.mappings().first()
        if not row:
            return False
        stored_ref = row["file_path"]
        await session.execute(
            text("DELETE FROM chunks_fts WHERE chunk_id IN (SELECT id FROM chunks WHERE pdf_id = :pdf_id)"),
            {"pdf_id": pdf_id},
        )
        await session.execute(
            text("DELETE FROM chunks WHERE pdf_id = :pdf_id"),
            {"pdf_id": pdf_id},
        )
        await session.execute(
            text("DELETE FROM pdfs WHERE id = :pdf_id"),
            {"pdf_id": pdf_id},
        )
    delete_pdf_object(stored_ref)
    return True
