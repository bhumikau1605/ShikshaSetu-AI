"""PDF library, reader, search, and cascade delete endpoints (PostgreSQL + SQLAlchemy async)."""

from __future__ import annotations

import logging
import re
import uuid
from typing import Any

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response

from app.db import get_session
from app.schemas.pdf import ExplainRequest
from app.services.llm import LLMNotConfiguredError
from app.services.pdf_service import (
    delete_pdf,
    get_pdf_detail,
    get_pdf_file_bytes,
    get_pdf_page,
    ingest_pdf,
    list_pdfs,
    search_pdf_chunks,
)
from app.services.rag_service import index_pdf_embeddings
from app.services.session_service import create_session
from app.services.storage_service import get_pdf_bytes
from app.services.study_service import explain_selection

logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
_UPLOAD_CHUNK_BYTES = 1024 * 1024
_SAFE_FILENAME_RE = re.compile(r'[^A-Za-z0-9._-]+')


def _safe_header_filename(raw_name: str) -> str:
    cleaned = _SAFE_FILENAME_RE.sub("_", (raw_name or "document.pdf").replace("\r", "").replace("\n", "")).strip("._")
    return cleaned[:120] if cleaned else "document.pdf"


async def _read_upload_capped(file: UploadFile, max_bytes: int = MAX_UPLOAD_BYTES) -> bytes:
    buf = bytearray()
    while True:
        chunk = await file.read(_UPLOAD_CHUNK_BYTES)
        if not chunk:
            break
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"PDF exceeds the {max_bytes // (1024 * 1024)} MB upload limit.",
            )
    return bytes(buf)


async def _ai_ingest_pdf_background(
    pdf_id: str,
    file_path: str,
    filename: str,
    session_id: str | None,
) -> None:
    """Background task: run AI document ingestion (extract, chunk, embed, vector-store).

    Runs after the primary upload completes. Retrieves the stored PDF
    bytes, extracts text via the AI extractor, and persists chunks with
    embeddings to the AI document_chunks table using the shared
    AsyncSession.

    The processing_status column on the pdfs table is updated to
    "completed" on success or "failed" on error so students can
    determine whether a document is ready for AI operations. Exceptions
    are logged with context but never propagated — the upload flow is
    unaffected by AI ingestion failures.
    """
    from ai.document.extractor import extract_pdf_text
    from app.services.ai_factory import create_ingestion_service
    import tempfile

    async for db_session in get_session():
        try:
            content = get_pdf_bytes(file_path)
            if content is None:
                await db_session.execute(
                    text("UPDATE pdfs SET processing_status = 'failed' WHERE id = :pdf_id"),
                    {"pdf_id": pdf_id},
                )
                await db_session.commit()
                logger.error(
                    "AI ingestion failed for pdf %s: stored file not found",
                    pdf_id,
                )
                return

            # Write bytes to a temp file because extract_pdf_text expects a file path
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
                tmp.write(content)
                tmp_path = tmp.name

            try:
                extraction_result = extract_pdf_text(tmp_path)
            finally:
                import os
                os.unlink(tmp_path)

            document_id = uuid.uuid4().hex
            ingestion_service = create_ingestion_service(db_session)
            await ingestion_service.ingest(
                document_id=document_id,
                extraction_result=extraction_result,
                session_id=session_id or "default",
                replace_existing=True,
            )

            await db_session.execute(
                text("UPDATE pdfs SET processing_status = 'completed' WHERE id = :pdf_id"),
                {"pdf_id": pdf_id},
            )
            await db_session.commit()
            logger.info(
                "AI ingestion completed for pdf %s (document_id=%s)",
                pdf_id,
                document_id,
            )
        except Exception as exc:
            await db_session.execute(
                text("UPDATE pdfs SET processing_status = 'failed' WHERE id = :pdf_id"),
                {"pdf_id": pdf_id},
            )
            await db_session.commit()
            logger.exception(
                "AI ingestion failed for pdf %s: %s",
                pdf_id,
                type(exc).__name__,
            )


from sqlalchemy import text  # noqa: E402


router = APIRouter(prefix="/api/pdfs", tags=["pdfs"])


@router.post("/upload", status_code=201)
async def upload_pdf(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    source_lang: str = Form(default="en"),
    learner_id: str = Form(default="default"),
    session_id: str | None = Form(default=None),
) -> dict:
    filename = file.filename or "document.pdf"
    if not filename.lower().endswith(".pdf") and file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    content = await _read_upload_capped(file)
    try:
        pdf = await ingest_pdf(
            filename=filename,
            content=content,
            learner_id=learner_id,
            title=title,
            source_lang=source_lang,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if pdf.get("id"):
        background_tasks.add_task(index_pdf_embeddings, pdf["id"])
        # Always trigger AI ingestion: create/use a session linked to this PDF
        effective_session_id = session_id
        if not effective_session_id:
            try:
                created_session = await create_session(
                    title=f"Study: {filename}",
                    pdf_id=pdf["id"],
                    learner_id=learner_id,
                )
                effective_session_id = created_session["id"]
            except Exception:
                # Session creation failure must not block the upload flow
                effective_session_id = None
        if effective_session_id:
            background_tasks.add_task(
                _ai_ingest_pdf_background,
                pdf["id"],
                pdf.get("file_path", ""),
                filename,
                effective_session_id,
            )
    return pdf


@router.get("")
async def get_all_pdfs(learner_id: str = Query(default="default")) -> dict:
    return {"pdfs": await list_pdfs(learner_id)}


@router.get("/{pdf_id}")
async def get_single_pdf(pdf_id: str) -> dict:
    pdf = await get_pdf_detail(pdf_id)
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found.")
    return pdf


@router.get("/{pdf_id}/file")
async def download_pdf_file(pdf_id: str) -> Response:
    found = await get_pdf_file_bytes(pdf_id)
    if not found:
        raise HTTPException(status_code=404, detail="PDF file not found.")
    data, filename = found
    safe_name = _safe_header_filename(filename)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
    )


@router.get("/{pdf_id}/pages/{page_num}")
async def read_pdf_page(pdf_id: str, page_num: int) -> dict:
    if page_num < 1:
        raise HTTPException(status_code=400, detail="page_num must be >= 1.")
    page = await get_pdf_page(pdf_id, page_num)
    if not page:
        raise HTTPException(status_code=404, detail="Page not found.")
    return page


@router.get("/{pdf_id}/search")
async def search_in_pdf(
    pdf_id: str,
    q: str = Query(..., min_length=1, max_length=200),
    limit: int = Query(default=5, ge=1, le=20),
) -> dict:
    if not await get_pdf_detail(pdf_id):
        raise HTTPException(status_code=404, detail="PDF not found.")
    results = await search_pdf_chunks(pdf_id, q, limit=limit)
    return {"pdf_id": pdf_id, "query": q, "results": results}


@router.post("/{pdf_id}/explain")
async def explain_pdf_text(pdf_id: str, payload: ExplainRequest) -> dict:
    try:
        result = await explain_selection(
            pdf_id=pdf_id,
            selected_text=payload.selected_text,
            page_num=payload.page_num,
            lang=payload.lang,
            reading_level=payload.reading_level,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI service error: {type(exc).__name__}") from exc

    if result is None:
        raise HTTPException(status_code=404, detail="PDF not found.")
    return result


@router.delete("/{pdf_id}")
async def remove_pdf(pdf_id: str) -> dict:
    deleted = await delete_pdf(pdf_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="PDF not found.")
    return {"deleted": True, "pdf_id": pdf_id}
