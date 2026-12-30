"""Gemini provider adapter using the official Google Gen AI SDK.

Implements the LLMProvider protocol against the Gemini Developer API.
The API key is read only from backend configuration and is never logged
or exposed.

Async client pattern (verified against google-genai 3.x documentation):

    client = genai.Client(api_key=...)
    async with client.aio as async_client:
        response = await async_client.models.generate_content(
            model=MODEL_ID,
            contents=[...],
            config=types.GenerateContentConfig(...),
        )
        text = response.text
"""

from __future__ import annotations

import asyncio
from typing import Any

from google import genai
from google.genai import types

from ai.config import AISettings, get_settings
from ai.exceptions import (
    AIConfigurationError,
    AIProviderAuthenticationError,
    AIProviderRateLimitError,
    AIProviderTimeoutError,
    AIProviderUnavailableError,
)
from ai.provider.protocol import LLMProvider


class GeminiProvider:
    """Gemini API provider adapter.

    Wraps the official Google Gen AI SDK async client. All configuration
    (API key, model ID) is supplied through constructor arguments so the
    provider remains independent of the application's settings layer.

    Retries only transient failures (timeouts, 5xx) with bounded attempts
    and exponential backoff. Authentication and rate-limit errors are
    raised as typed exceptions without retry.
    """

    def __init__(
        self,
        api_key: str | None = None,
        model_id: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int | None = None,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._api_key = api_key if api_key is not None else settings.GEMINI_API_KEY
        self._model_id = model_id if model_id is not None else settings.GEMINI_MODEL_ID
        self._timeout_seconds = (
            timeout_seconds if timeout_seconds is not None else settings.GEMINI_TIMEOUT_SECONDS
        )
        self._max_retries = max_retries if max_retries is not None else settings.GEMINI_MAX_RETRIES

        if not self._api_key or self._api_key == "replace_with_your_gemini_api_key":
            raise AIConfigurationError("GEMINI_API_KEY is not configured")

        if not self._model_id:
            raise AIConfigurationError("GEMINI_MODEL_ID is not configured")

        self._client: Any | None = None

    @property
    def model_id(self) -> str:
        return self._model_id

    async def _ensure_client(self) -> Any:
        if self._client is None:
            self._client = genai.Client(api_key=self._api_key)
        return self._client

    async def close(self) -> None:
        """Release the underlying async HTTP client resources."""
        if self._client is not None:
            try:
                await self._client.aio.aclose()
            except Exception:
                # Best-effort cleanup; never raise from close().
                pass
            self._client = None

    async def __aenter__(self) -> "GeminiProvider":
        return self

    async def __aexit__(self, *exc_info: Any) -> None:
        await self.close()

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.3,
        max_output_tokens: int = 1500,
    ) -> str:
        """Generate text using the Gemini API.

        Combines an overall request timeout with bounded application-level
        retries for transient failures (timeouts, 5xx). Authentication
        failures are never retried.
        """
        client = await self._ensure_client()
        async_client = client.aio

        contents = [
            {"role": "user", "parts": [{"text": system_prompt + "\n\n" + user_prompt}]}
        ]
        config = types.GenerateContentConfig(
            temperature=temperature,
            max_output_tokens=max_output_tokens,
        )

        last_error: Exception | None = None
        for attempt in range(self._max_retries + 1):
            try:
                response = await asyncio.wait_for(
                    async_client.models.generate_content(
                        model=self._model_id,
                        contents=contents,
                        config=config,
                    ),
                    timeout=self._timeout_seconds,
                )
                text = getattr(response, "text", None)
                if not text:
                    raise AIProviderUnavailableError(
                        "Gemini returned an empty response"
                    )
                return text
            except asyncio.TimeoutError as exc:
                last_error = exc
                if attempt < self._max_retries:
                    await asyncio.sleep(2 ** attempt)
                    continue
                raise AIProviderTimeoutError(
                    f"Gemini request timed out after {self._timeout_seconds}s"
                ) from exc
            except Exception as exc:
                message = str(exc).lower()
                if "api key" in message or "authentication" in message or "401" in message:
                    raise AIProviderAuthenticationError(
                        "Gemini authentication failed"
                    ) from exc
                if "rate limit" in message or "quota" in message or "429" in message:
                    raise AIProviderRateLimitError(
                        "Gemini rate limit or quota exceeded"
                    ) from exc
                if "unavailable" in message or "503" in message or "502" in message:
                    last_error = exc
                    if attempt < self._max_retries:
                        await asyncio.sleep(2 ** attempt)
                        continue
                    raise AIProviderUnavailableError(
                        f"Gemini service is unavailable: {exc}"
                    ) from exc
                raise
                raise

        raise AIProviderUnavailableError(
            f"Gemini request failed after {self._max_retries + 1} attempts: {last_error}"
        )
