"""Cached select-to-explain service powered by Gemini."""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, Field

from app.db import db_session
from app.services.llm import generate_json


class ExplainResultSchema(BaseModel):
    meaning: str = Field(description="Short, clear dictionary-style meaning (1 sentence).")
    simple_explanation: str = Field(description="Easy explanation in simple language (2-3 short sentences).")
    example: str = Field(description="One relatable everyday example.")
    translation: str = Field(description="Short translation of the selected text in the target language.")
    speak_text: str = Field(description="Clean natural sentence suitable for text-to-speech (no symbols/markdown).")


def explain_selection(
    *,
    pdf_id: str,
    selected_text: str,
    page_num: int | None = None,
    lang: str = "hinglish",
    reading_level: str = "simple",
) -> dict[str, Any] | None:
    clean_text = " ".join(selected_text.split()).strip()
    if not clean_text:
        raise ValueError("selected_text cannot be empty.")
    if len(clean_text) > 1000:
        clean_text = clean_text[:1000]

    with db_session() as conn:
        pdf_row = conn.execute("SELECT id, title FROM pdfs WHERE id = ?", (pdf_id,)).fetchone()
        if not pdf_row:
            return None

        cached = conn.execute(
            """
            SELECT result_json
            FROM explain_cache
            WHERE pdf_id = ? AND selected_text = ? AND lang = ? AND reading_level = ?
            """,
            (pdf_id, clean_text.lower(), lang, reading_level),
        ).fetchone()
        if cached:
            try:
                data = json.loads(cached["result_json"])
                return {**data, "selected_text": clean_text, "page_num": page_num, "cached": True}
            except json.JSONDecodeError:
                pass

        page_context = ""
        if page_num and page_num >= 1:
            pg = conn.execute(
                "SELECT text FROM pdf_pages WHERE pdf_id = ? AND page_num = ?",
                (pdf_id, page_num),
            ).fetchone()
            if pg and pg["text"]:
                page_context = pg["text"][:1500]

    prompt = (
        f"Explain the SELECTED_TEXT for a student using the PAGE_CONTEXT below.\n"
        f"Target language: {lang}\n"
        f"Reading level: {reading_level} (if 'simple', use easy Grade 6 style words)\n\n"
        f"SELECTED_TEXT:\n{clean_text}\n\n"
        f"PAGE_CONTEXT (from '{pdf_row['title']}'):\n{page_context or '(not provided)'}"
    )

    result = generate_json(
        prompt,
        ExplainResultSchema,
        system_instruction=(
            "You are ShikshaSetu AI, an accessible study tutor. "
            "Explain selected textbook words or sentences clearly, accurately, and concisely."
        ),
        use_helper=True,
        temperature=0.2,
    )
    payload = result.model_dump()

    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO explain_cache (pdf_id, selected_text, lang, reading_level, result_json)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(pdf_id, selected_text, lang, reading_level) DO UPDATE SET
                result_json = excluded.result_json
            """,
            (pdf_id, clean_text.lower(), lang, reading_level, json.dumps(payload, ensure_ascii=False)),
        )

    return {**payload, "selected_text": clean_text, "page_num": page_num, "cached": False}
