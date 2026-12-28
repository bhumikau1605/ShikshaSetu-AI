"""PDF library, reader, search, and cascade delete endpoints."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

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
from app.services.study_service import explain_selection


class ExplainRequest(BaseModel):
    selected_text: str = Field(..., min_length=1, max_length=1000)
    page_num: int | None = Field(default=None, ge=1)
    lang: str = Field(default="hinglish", min_length=2, max_length=32)
    reading_level: str = Field(default="simple", min_length=2, max_length=32)

router = APIRouter(prefix="/api/pdfs", tags=["pdfs"])


@router.post("/upload", status_code=201)
async def upload_pdf(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    source_lang: str = Form(default="en"),
    learner_id: str = Form(default="default"),
) -> dict:
    filename = file.filename or "document.pdf"
    if not filename.lower().endswith(".pdf") and file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")
    content = await file.read()
    try:
        pdf = ingest_pdf(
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
    return pdf


@router.get("")
def get_all_pdfs(learner_id: str = Query(default="default")) -> dict:
    return {"pdfs": list_pdfs(learner_id)}


@router.get("/{pdf_id}")
def get_single_pdf(pdf_id: str) -> dict:
    pdf = get_pdf_detail(pdf_id)
    if not pdf:
        raise HTTPException(status_code=404, detail="PDF not found.")
    return pdf


@router.get("/{pdf_id}/file")
def download_pdf_file(pdf_id: str) -> Response:
    found = get_pdf_file_bytes(pdf_id)
    if not found:
        raise HTTPException(status_code=404, detail="PDF file not found.")
    data, filename = found
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )


@router.get("/{pdf_id}/pages/{page_num}")
def read_pdf_page(pdf_id: str, page_num: int) -> dict:
    if page_num < 1:
        raise HTTPException(status_code=400, detail="page_num must be >= 1.")
    page = get_pdf_page(pdf_id, page_num)
    if not page:
        raise HTTPException(status_code=404, detail="Page not found.")
    return page


@router.get("/{pdf_id}/search")
def search_in_pdf(
    pdf_id: str,
    q: str = Query(..., min_length=1, max_length=200),
    limit: int = Query(default=5, ge=1, le=20),
) -> dict:
    if not get_pdf_detail(pdf_id):
        raise HTTPException(status_code=404, detail="PDF not found.")
    results = search_pdf_chunks(pdf_id, q, limit=limit)
    return {"pdf_id": pdf_id, "query": q, "results": results}


@router.post("/{pdf_id}/explain")
def explain_pdf_text(pdf_id: str, payload: ExplainRequest) -> dict:
    try:
        result = explain_selection(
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
def remove_pdf(pdf_id: str) -> dict:
    deleted = delete_pdf(pdf_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="PDF not found.")
    return {"deleted": True, "pdf_id": pdf_id}
