"""Single Gemini LLM wrapper with structured Pydantic JSON validation."""

from __future__ import annotations

import json
import re
from typing import Iterator, Type, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.config import settings

T = TypeVar("T", bound=BaseModel)


class LLMNotConfiguredError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing."""


def _get_client() -> genai.Client:
    if not settings.GEMINI_API_KEY:
        raise LLMNotConfiguredError("GEMINI_API_KEY is not configured in backend/.env")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _strip_code_fences(raw: str) -> str:
    text = raw.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL)
    return match.group(1).strip() if match else text


def generate_text(
    prompt: str,
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    temperature: float = 0.3,
) -> str:
    client = _get_client()
    model = settings.GEMINI_HELPER_MODEL if use_helper else settings.GEMINI_TUTOR_MODEL
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
    )
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=config,
    )
    return (response.text or "").strip()


def generate_json(
    prompt: str,
    schema: Type[T],
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    temperature: float = 0.2,
) -> T:
    client = _get_client()
    model = settings.GEMINI_HELPER_MODEL if use_helper else settings.GEMINI_TUTOR_MODEL
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
        response_mime_type="application/json",
        response_schema=schema,
    )
    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=config,
    )
    raw = _strip_code_fences(response.text or "{}")
    return schema.model_validate(json.loads(raw))


def stream_text(
    prompt: str,
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    temperature: float = 0.3,
) -> Iterator[str]:
    client = _get_client()
    model = settings.GEMINI_HELPER_MODEL if use_helper else settings.GEMINI_TUTOR_MODEL
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
    )
    for chunk in client.models.generate_content_stream(
        model=model,
        contents=prompt,
        config=config,
    ):
        if chunk.text:
            yield chunk.text
