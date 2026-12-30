"""Text chunking service.

Splits extracted page text into manageable segments while preserving
page numbers, document identity, and chunk ordering. Uses character-based
chunking (no heavyweight tokenizer dependency) with configurable chunk
size and overlap.

Chunk IDs are deterministic: ``sha256(document_id + page_number + chunk_index)``.
"""

from __future__ import annotations

import hashlib
import re
from typing import Iterator

from ai.chunking.schemas import Chunk, ChunkingResult
from ai.config import get_settings
from ai.document.schemas import ExtractionResult, PageContent

# Sentence-ending punctuation that can serve as a chunk boundary.
_SENTENCE_END = re.compile(r"[.!?।॥]\s+")
# Paragraph break.
_PARAGRAPH_BREAK = re.compile(r"\n\s*\n")


def _generate_chunk_id(document_id: str, page_number: int, chunk_index: int) -> str:
    """Generate a deterministic chunk ID from document, page, and index."""
    raw = f"{document_id}:{page_number}:{chunk_index}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def _split_into_sentences(text: str) -> list[str]:
    """Split text into sentence-like segments without losing content.

    Splits on sentence-ending punctuation followed by whitespace, but
    keeps the delimiter with the preceding segment so no text is lost.
    """
    if not text:
        return []

    parts = _SENTENCE_END.split(text)
    # Re-attach delimiters: split() removes them, so we reconstruct
    # by finding where each split occurred.
    segments: list[str] = []
    current = ""
    pos = 0
    for match in _SENTENCE_END.finditer(text):
        end = match.end()
        segment = text[pos:end]
        if segment.strip():
            segments.append(segment)
        pos = end
    # Remaining text after the last sentence ending.
    remainder = text[pos:]
    if remainder.strip():
        segments.append(remainder)

    if not segments and text.strip():
        segments = [text]

    return segments


def _chunk_page_text(
    text: str,
    chunk_size: int,
    chunk_overlap: int,
) -> list[tuple[str, int, int]]:
    """Chunk a single page's text into overlapping segments.

    Returns a list of (content, start_char, end_char) tuples.
    Attempts to break at sentence boundaries; falls back to character
    boundaries only when a single segment exceeds chunk_size.
    """
    if not text or not text.strip():
        return []

    text = text.strip()
    sentences = _split_into_sentences(text)

    chunks: list[tuple[str, int, int]] = []
    current_chars: list[str] = []
    current_start = 0
    current_len = 0

    def flush_current() -> None:
        nonlocal current_chars, current_start, current_len
        if current_chars:
            content = "".join(current_chars).strip()
            if content:
                chunks.append((content, current_start, current_start + len(content)))
            current_chars = []
            current_len = 0

    for sentence in sentences:
        sentence_len = len(sentence)

        # If a single sentence exceeds chunk_size, split it at character
        # boundaries with overlap.
        if sentence_len > chunk_size:
            flush_current()
            for i in range(0, sentence_len, chunk_size - chunk_overlap):
                piece = sentence[i : i + chunk_size]
                if not piece.strip():
                    continue
                start = current_start + i if current_chars else current_start
                chunks.append((piece.strip(), start, start + len(piece.strip())))
            current_start += sentence_len
            continue

        # If adding this sentence would exceed chunk_size, flush current.
        if current_len + sentence_len > chunk_size and current_chars:
            flush_current()
            # Apply overlap: keep the last chunk_overlap chars as the
            # start of the next chunk.
            overlap_text = "".join(current_chars)[-chunk_overlap:] if current_chars else ""
            # We already flushed; recompute current_start to reflect
            # the overlap boundary.
            current_start = current_start + current_len - len(overlap_text)
            current_chars = [overlap_text] if overlap_text else []
            current_len = len(overlap_text)

        if not current_chars:
            current_start = current_start  # already positioned

        current_chars.append(sentence)
        current_len += sentence_len

    flush_current()

    return chunks


def chunk_extraction_result(
    extraction_result: ExtractionResult,
    document_id: str,
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
) -> ChunkingResult:
    """Chunk an ExtractionResult into document-scoped text chunks.

    Args:
        extraction_result: Phase 2 extraction result.
        document_id: Stable document identifier.
        chunk_size: Maximum characters per chunk (default from settings).
        chunk_overlap: Overlap characters between consecutive chunks
            (default from settings).

    Returns:
        ChunkingResult with deterministic chunk IDs and page references.

    Raises:
        ValueError: If chunk_size or chunk_overlap are invalid.
    """
    settings = get_settings()
    if chunk_size is None:
        chunk_size = settings.CHUNK_SIZE
    if chunk_overlap is None:
        chunk_overlap = settings.CHUNK_OVERLAP

    if chunk_size < 1:
        raise ValueError(f"chunk_size must be >= 1, got {chunk_size}")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError(
            f"chunk_overlap must be >= 0 and < chunk_size, "
            f"got overlap={chunk_overlap}, size={chunk_size}"
        )

    all_chunks: list[Chunk] = []
    global_chunk_index = 0

    for page in extraction_result.pages:
        if not page.has_text or not page.text.strip():
            continue

        page_chunks = _chunk_page_text(
            page.text, chunk_size=chunk_size, chunk_overlap=chunk_overlap
        )

        for content, start_char, end_char in page_chunks:
            chunk_id = _generate_chunk_id(
                document_id, page.page_number, global_chunk_index
            )
            all_chunks.append(
                Chunk(
                    chunk_id=chunk_id,
                    document_id=document_id,
                    chunk_index=global_chunk_index,
                    page_number=page.page_number,
                    content=content,
                    start_char=start_char,
                    end_char=end_char,
                    metadata={
                        "filename": extraction_result.filename,
                    },
                )
            )
            global_chunk_index += 1

    return ChunkingResult(
        document_id=document_id,
        filename=extraction_result.filename,
        chunks=all_chunks,
        total_chunks=len(all_chunks),
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
