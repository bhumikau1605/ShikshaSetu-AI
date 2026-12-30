"""AI provider interface protocol.

Defines the LLMProvider protocol so the rest of the AI module does not
depend on any specific SDK or provider implementation.
"""

from typing import Protocol, runtime_checkable


@runtime_checkable
class LLMProvider(Protocol):
    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.3,
        max_output_tokens: int = 1500,
    ) -> str:
        """Generate text from the configured LLM provider.

        Args:
            system_prompt: Fixed system instructions.
            user_prompt: The user-facing prompt content.
            temperature: Sampling temperature (0.0 to 1.0).
            max_output_tokens: Maximum tokens in the response.

        Returns:
            The generated text content.
        """
        ...
