"""Single Gemini LLM wrapper with singleton client, fallback models, and Pydantic JSON validation.

Blocking Google GenAI client calls are offloaded to a thread pool via
``asyncio.to_thread`` so async FastAPI routes do not block the event loop.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Iterator, Type, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.config import settings

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

_client: genai.Client | None = None


class LLMNotConfiguredError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing."""


def _get_client() -> genai.Client:
    global _client
    if not settings.GEMINI_API_KEY:
        raise LLMNotConfiguredError("GEMINI_API_KEY is not configured in backend/.env")
    if _client is None:
        _client = genai.Client(api_key=settings.GEMINI_API_KEY)
    return _client


def _model_candidates(*, use_helper: bool, model_tier: str = "fast") -> list[str]:
    if model_tier == "smart":
        ordered = [settings.GEMINI_SMART_MODEL, settings.GEMINI_TUTOR_MODEL, settings.GEMINI_FALLBACK_MODEL]
    elif use_helper:
        ordered = [settings.GEMINI_HELPER_MODEL, settings.GEMINI_FALLBACK_MODEL]
    else:
        ordered = [settings.GEMINI_TUTOR_MODEL, settings.GEMINI_FALLBACK_MODEL]

    candidates: list[str] = []
    for m in ordered:
        if m and m not in candidates:
            candidates.append(m)
    return candidates


def _strip_code_fences(raw: str) -> str:
    text = raw.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL)
    return match.group(1).strip() if match else text


def generate_text(
    prompt: str,
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    model_tier: str = "fast",
    temperature: float = 0.3,
) -> str:
    client = _get_client()
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
    )
    last_exc: Exception | None = None
    for model in _model_candidates(use_helper=use_helper, model_tier=model_tier):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=config,
            )
            if model != _model_candidates(use_helper=use_helper, model_tier=model_tier)[0]:
                logger.info("Gemini fallback succeeded with model=%s (tier=%s)", model, model_tier)
            else:
                logger.info("Gemini responded with model=%s (tier=%s)", model, model_tier)
            return (response.text or "").strip()
        except Exception as exc:
            last_exc = exc
            logger.warning("Gemini model %s failed (%s): %s", model, type(exc).__name__, exc)
    assert last_exc is not None
    raise last_exc


def generate_json(
    prompt: str,
    schema: Type[T],
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    model_tier: str = "fast",
    temperature: float = 0.2,
) -> T:
    client = _get_client()
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=temperature,
        response_mime_type="application/json",
        response_schema=schema,
    )
    last_exc: Exception | None = None
    for model in _model_candidates(use_helper=use_helper, model_tier=model_tier):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=config,
            )
            logger.info("Gemini JSON responded with model=%s (tier=%s)", model, model_tier)
            raw = _strip_code_fences(response.text or "{}")
            return schema.model_validate(json.loads(raw))
        except Exception as exc:
            last_exc = exc
            logger.warning("Gemini JSON model %s failed (%s): %s", model, type(exc).__name__, exc)
    assert last_exc is not None
    raise last_exc


def stream_text(
    prompt: str,
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    model_tier: str = "fast",
    temperature: float = 0.3,
) -> Iterator[str]:
    client = _get_client()
    model = _model_candidates(use_helper=use_helper, model_tier=model_tier)[0]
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


# ---------------------------------------------------------------------------
# Async wrappers (offload blocking GenAI client calls to a thread pool)
# ---------------------------------------------------------------------------


async def generate_text_async(
    prompt: str,
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    model_tier: str = "fast",
    temperature: float = 0.3,
) -> str:
    """Async wrapper around ``generate_text`` that runs the blocking GenAI
    client call in a thread pool so the asyncio event loop is not blocked."""
    return await asyncio.to_thread(
        generate_text,
        prompt,
        system_instruction=system_instruction,
        use_helper=use_helper,
        model_tier=model_tier,
        temperature=temperature,
    )


async def generate_json_async(
    prompt: str,
    schema: Type[T],
    *,
    system_instruction: str | None = None,
    use_helper: bool = False,
    model_tier: str = "fast",
    temperature: float = 0.2,
) -> T:
    """Async wrapper around ``generate_json`` that runs the blocking GenAI
    client call in a thread pool so the asyncio event loop is not blocked."""
    return await asyncio.to_thread(
        generate_json,
        prompt,
        schema,
        system_instruction=system_instruction,
        use_helper=use_helper,
        model_tier=model_tier,
        temperature=temperature,
    )


__all__ = [
    "LLMNotConfiguredError",
    "generate_text",
    "generate_json",
    "stream_text",
    "generate_text_async",
    "generate_json_async",
]
