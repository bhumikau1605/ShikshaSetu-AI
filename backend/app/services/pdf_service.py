"""PDF ingestion, chunking, FTS5 indexing, search, and cascade delete."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Any

import pymupdf

from app.config import settings
from app.db import db_session

MAX_PDF_BYTES = 20 * 1024 * 1024  # 20 MB
CHUNK_TARGET_WORDS = 350
CHUNK_OVERLAP_WORDS = 50


def _ensure_learner(conn: Any, learner_id: str) -> None:
    conn.execute(
        "INSERT OR IGNORE INTO learners (id, name) VALUES (?, ?)",
        (learner_id, "Demo Learner" if learner_id == "default" else learner_id),
    )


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
    tokens = [t for t in re.findall(r"[\w]+", query, flags=re.UNICODE) if t]
    if not tokens:
        return ""
    return " OR ".join(f'"{t}"*' for t in tokens[:8])


def _extract_pages(file_path: Path) -> list[tuple[int, str]]:
    pages: list[tuple[int, str]] = []
    with pymupdf.open(str(file_path)) as doc:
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


def ingest_pdf(
    *,
    filename: str,
    content: bytes,
    learner_id: str = "default",
    title: str | None = None,
    source_lang: str = "en",
) -> dict[str, Any]:
    if not content:
        raise ValueError("Uploaded PDF file is empty.")
    if len(content) > MAX_PDF_BYTES:
        raise ValueError("PDF exceeds 20 MB limit.")
    if not content.startswith(b"%PDF"):
        raise ValueError("File is not a valid PDF document.")

    pdf_id = uuid.uuid4().hex
    safe_name = Path(filename or "document.pdf").name
    clean_title = (title or Path(safe_name).stem or "Untitled PDF").strip()

    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    file_path = (settings.UPLOAD_DIR / f"{pdf_id}.pdf").resolve()
    file_path.write_bytes(content)

    try:
        pages = _extract_pages(file_path)
    except Exception as exc:
        file_path.unlink(missing_ok=True)
        raise ValueError("Could not parse PDF file.") from exc

    if not pages:
        file_path.unlink(missing_ok=True)
        raise ValueError("PDF contains no pages.")

    full_text = " ".join(t for _, t in pages if t).strip()
    quick_summary = " ".join(full_text.split()[:60]) if full_text else ""
    steps = _build_default_steps(pages)

    with db_session() as conn:
        _ensure_learner(conn, learner_id)
        conn.execute(
            """
            INSERT INTO pdfs (id, learner_id, title, filename, file_path, page_count, source_lang, summary)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (pdf_id, learner_id, clean_title, safe_name, str(file_path), len(pages), source_lang, quick_summary),
        )
        for page_num, text in pages:
            conn.execute(
                "INSERT INTO pdf_pages (pdf_id, page_num, text) VALUES (?, ?, ?)",
                (pdf_id, page_num, text),
            )
            for chunk_text in _chunk_page_text(text):
                chunk_id = uuid.uuid4().hex
                conn.execute(
                    "INSERT INTO chunks (id, pdf_id, page_num, section, topic_id, text) VALUES (?, ?, ?, ?, ?, ?)",
                    (chunk_id, pdf_id, page_num, f"Page {page_num}", f"p{page_num}", chunk_text),
                )
                conn.execute(
                    "INSERT INTO chunks_fts (chunk_id, pdf_id, page_num, text) VALUES (?, ?, ?, ?)",
                    (chunk_id, pdf_id, page_num, chunk_text),
                )
        for order, step_title, start_p, end_p, step_summary in steps:
            conn.execute(
                """
                INSERT INTO lesson_steps (pdf_id, step_order, title, start_page, end_page, summary)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (pdf_id, order, step_title, start_p, end_p, step_summary),
            )

    return get_pdf_detail(pdf_id) or {}


def list_pdfs(learner_id: str = "default") -> list[dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, learner_id, title, filename, page_count, source_lang, summary, created_at
            FROM pdfs
            WHERE learner_id = ?
            ORDER BY created_at DESC
            """,
            (learner_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def get_pdf_detail(pdf_id: str) -> dict[str, Any] | None:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT id, learner_id, title, filename, page_count, source_lang, summary, created_at
            FROM pdfs
            WHERE id = ?
            """,
            (pdf_id,),
        ).fetchone()
        if not row:
            return None
        steps = conn.execute(
            """
            SELECT step_order, title, start_page, end_page, summary
            FROM lesson_steps
            WHERE pdf_id = ?
            ORDER BY step_order ASC
            """,
            (pdf_id,),
        ).fetchall()
    data = dict(row)
    data["lesson_steps"] = [dict(s) for s in steps]
    return data


def get_pdf_file_path(pdf_id: str) -> tuple[Path, str] | None:
    with db_session() as conn:
        row = conn.execute(
            "SELECT file_path, filename FROM pdfs WHERE id = ?",
            (pdf_id,),
        ).fetchone()
    if not row:
        return None
    path = Path(row["file_path"]).resolve()
    if not path.exists():
        return None
    return path, row["filename"]


def get_pdf_page(pdf_id: str, page_num: int) -> dict[str, Any] | None:
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT pdf_id, page_num, text
            FROM pdf_pages
            WHERE pdf_id = ? AND page_num = ?
            """,
            (pdf_id, page_num),
        ).fetchone()
    return dict(row) if row else None


def search_pdf_chunks(pdf_id: str, query: str, limit: int = 5) -> list[dict[str, Any]]:
    fts_query = _sanitize_fts_query(query)
    if not fts_query:
        return []
    safe_limit = max(1, min(limit, 20))
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT chunk_id, pdf_id, page_num, text, bm25(chunks_fts) AS rank
            FROM chunks_fts
            WHERE pdf_id = ? AND chunks_fts MATCH ?
            ORDER BY rank ASC
            LIMIT ?
            """,
            (pdf_id, fts_query, safe_limit),
        ).fetchall()
    return [dict(r) for r in rows]


def delete_pdf(pdf_id: str) -> bool:
    with db_session() as conn:
        row = conn.execute("SELECT file_path FROM pdfs WHERE id = ?", (pdf_id,)).fetchone()
        if not row:
            return False
        file_path = Path(row["file_path"]).resolve()
        conn.execute("DELETE FROM chunks_fts WHERE pdf_id = ?", (pdf_id,))
        conn.execute("DELETE FROM pdfs WHERE id = ?", (pdf_id,))
    file_path.unlink(missing_ok=True)
    return True
