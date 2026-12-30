"""Memory package for the AI Backend."""

from ai.memory.repository import (
    LearningSummaryRepository,
    MessageRepository,
)
from ai.memory.schemas import (
    LearningSummary,
    LearningSummaryUpdate,
    Message,
    MessageCreate,
    MessageSummary,
)
from ai.memory.service import MemoryService, SUMMARY_UPDATE_INTERVAL

__version__ = "0.1.0"

__all__ = [
    "LearningSummaryRepository",
    "MessageRepository",
    "LearningSummary",
    "LearningSummaryUpdate",
    "Message",
    "MessageCreate",
    "MessageSummary",
    "MemoryService",
    "SUMMARY_UPDATE_INTERVAL",
]
