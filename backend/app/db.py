"""SQLite database initialization and connection helpers (with FTS5 RAG index)."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from app.config import settings

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

-- 1. Learner profile & accessibility preferences (Layer 3 memory)
CREATE TABLE IF NOT EXISTS learners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Learner',
    lang TEXT NOT NULL DEFAULT 'hi',                -- hi, en, hinglish, ta, te, bn, mr, etc.
    script TEXT NOT NULL DEFAULT 'devanagari',      -- devanagari, romanized, latin, native
    reading_level TEXT NOT NULL DEFAULT 'simple',   -- simple (grade 6) | standard
    tts_friendly INTEGER NOT NULL DEFAULT 1,
    short_sentences INTEGER NOT NULL DEFAULT 1,
    no_jargon INTEGER NOT NULL DEFAULT 1,
    goal TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Uploaded PDFs
CREATE TABLE IF NOT EXISTS pdfs (
    id TEXT PRIMARY KEY,
    learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    page_count INTEGER NOT NULL DEFAULT 0,
    source_lang TEXT NOT NULL DEFAULT 'en',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Extracted text per page
CREATE TABLE IF NOT EXISTS pdf_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pdf_id TEXT NOT NULL REFERENCES pdfs(id) ON DELETE CASCADE,
    page_num INTEGER NOT NULL,
    text TEXT NOT NULL,
    UNIQUE(pdf_id, page_num)
);

-- 4. RAG chunks (Layer 1 course memory)
CREATE TABLE IF NOT EXISTS chunks (
    id TEXT PRIMARY KEY,
    pdf_id TEXT NOT NULL REFERENCES pdfs(id) ON DELETE CASCADE,
    page_num INTEGER NOT NULL,
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL,
    embedding BLOB
);

CREATE INDEX IF NOT EXISTS idx_chunks_pdf_page ON chunks(pdf_id, page_num);

-- BM25 full-text search index for RAG
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
    chunk_id UNINDEXED,
    pdf_id UNINDEXED,
    page_num UNINDEXED,
    text,
    tokenize = 'unicode61'
);

-- 5. Structured lesson outline / curriculum steps per PDF
CREATE TABLE IF NOT EXISTS lesson_steps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pdf_id TEXT NOT NULL REFERENCES pdfs(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL,
    title TEXT NOT NULL,
    start_page INTEGER NOT NULL,
    end_page INTEGER NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    UNIQUE(pdf_id, step_order)
);

-- 6. Cached full-page simplify & translate output
CREATE TABLE IF NOT EXISTS page_transforms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pdf_id TEXT NOT NULL REFERENCES pdfs(id) ON DELETE CASCADE,
    page_num INTEGER NOT NULL,
    lang TEXT NOT NULL,
    reading_level TEXT NOT NULL,
    transformed_text TEXT NOT NULL,
    speak_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(pdf_id, page_num, lang, reading_level)
);

-- 7. Cached select-to-explain lookups
CREATE TABLE IF NOT EXISTS explain_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pdf_id TEXT NOT NULL REFERENCES pdfs(id) ON DELETE CASCADE,
    selected_text TEXT NOT NULL,
    lang TEXT NOT NULL,
    reading_level TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(pdf_id, selected_text, lang, reading_level)
);

-- 8. Multi-session chat (Layer 2 memory — isolated per session!)
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    pdf_id TEXT REFERENCES pdfs(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Study Session',
    current_step INTEGER NOT NULL DEFAULT 1,
    summary_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    speak_text TEXT NOT NULL DEFAULT '',
    citations_json TEXT NOT NULL DEFAULT '[]',
    move TEXT NOT NULL DEFAULT '',
    summarized INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);

-- 9. Adaptive mastery, misconceptions & pace (Layer 4 memory)
CREATE TABLE IF NOT EXISTS mastery (
    learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    score REAL NOT NULL DEFAULT 0.2,
    attempts INTEGER NOT NULL DEFAULT 0,
    hints_avg REAL NOT NULL DEFAULT 0.0,
    misconceptions_json TEXT NOT NULL DEFAULT '[]',
    last_seen TEXT,
    PRIMARY KEY (learner_id, topic_id)
);

-- Append-only learning events log (evaluation + replay)
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    session_id TEXT,
    topic_id TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL,
    is_correct INTEGER,
    hints_used INTEGER NOT NULL DEFAULT 0,
    misconception_id TEXT,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Spaced-repetition review cards (FSRS state)
CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    pdf_id TEXT REFERENCES pdfs(id) ON DELETE CASCADE,
    topic_id TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    fsrs_state_json TEXT NOT NULL DEFAULT '{}',
    due_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(learner_id, due_at);
CREATE INDEX IF NOT EXISTS idx_events_learner_session ON events(learner_id, session_id, id);
"""


def _ensure_dirs() -> None:
    Path(settings.DATABASE_PATH).parent.mkdir(parents=True, exist_ok=True)
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(settings.DATABASE_PATH), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 15000;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    _ensure_dirs()
    with db_session() as conn:
        conn.executescript(SCHEMA_SQL)
        # Seed a default demo learner so the frontend can start immediately without auth.
        conn.execute(
            """
            INSERT OR IGNORE INTO learners (id, name, lang, script, reading_level)
            VALUES ('default', 'Demo Learner', 'hi', 'devanagari', 'simple')
            """
        )
