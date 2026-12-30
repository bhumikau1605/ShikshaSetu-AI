#!/usr/bin/env python3
"""One-time backfill: rebuild rolling summaries for existing conversations.

Usage (from the backend directory):

    python3 scripts/backfill_summaries.py --dry-run
    python3 scripts/backfill_summaries.py
    python3 scripts/backfill_summaries.py --session <session_id>

What it does
------------
For every session that has message history but a missing or outdated
rolling summary (no ``topics_discussed``), it rebuilds the summary from
the stored messages in chronological order, chunk by chunk, accumulating
``topics_discussed``. The rebuilt summary is saved to the existing
``sessions.summary_json`` column.

Safety
------
- Never deletes, overwrites, or modifies message *content* — only the
  processing flag ``messages.summarized`` is set for messages that were
  folded into the summary (the same flag the live pipeline uses).
- Idempotent: rerunning skips sessions already summarized, resumes
  partially processed sessions, and deduplicates topics after each fold.
- Messages inside the verbatim recent window (last 4) stay unsummarized
  so the normal pipeline continues seamlessly.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys

# Make the backend package importable when run as a script.
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from sqlalchemy import text  # noqa: E402

from app.db import get_session  # noqa: E402
from app.services.memory_service import backfill_session_summary  # noqa: E402


async def _list_sessions(session_id: str | None) -> list[dict]:
    async for session in get_session():
        if session_id:
            result = await session.execute(
                text(
                    """
                    SELECT s.id, s.title,
                           (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS msg_count
                    FROM sessions s
                    WHERE s.id = :sid
                    """
                ),
                {"sid": session_id},
            )
        else:
            result = await session.execute(
                text(
                    """
                    SELECT s.id, s.title,
                           (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS msg_count
                    FROM sessions s
                    WHERE EXISTS (SELECT 1 FROM messages m WHERE m.session_id = s.id)
                    ORDER BY s.updated_at DESC
                    """
                )
            )
        return [dict(r) for r in result.mappings().all()]
    return []


async def main() -> None:
    parser = argparse.ArgumentParser(description="Backfill rolling conversation summaries.")
    parser.add_argument("--dry-run", action="store_true", help="Report without calling the LLM or writing.")
    parser.add_argument("--session", default=None, help="Backfill only this session id.")
    parser.add_argument("--chunk-size", type=int, default=12, help="Messages folded per LLM call (default 12).")
    args = parser.parse_args()

    sessions = await _list_sessions(args.session)
    if not sessions:
        print("No sessions with message history found.")
        return

    print(f"Found {len(sessions)} session(s) with message history.")
    totals = {"backfilled": 0, "skipped": 0, "partial": 0}
    for s in sessions:
        print(f"\n--- {s['id']} ({s['msg_count']} messages) — {s['title']!r}")
        try:
            result = await backfill_session_summary(
                s["id"], chunk_size=args.chunk_size, dry_run=args.dry_run
            )
        except Exception as exc:  # noqa: BLE001
            print(f"    ERROR: {type(exc).__name__}: {exc}")
            totals["partial"] += 1
            continue

        status = result.get("status", "unknown")
        if status == "backfilled":
            totals["backfilled"] += 1
            print(
                f"    backfilled: folded {result['folded_messages']} messages "
                f"in {result['chunks']} chunk(s)"
            )
        elif status == "would_backfill":
            totals["skipped"] += 1
            print(
                f"    would backfill: {result['pending_messages']} pending foldable messages"
            )
            continue
        elif status == "partial":
            totals["partial"] += 1
            print(
                f"    PARTIAL: folded {result.get('folded_messages', 0)} then "
                f"{result.get('reason', 'error')} — rerun to resume"
            )
            continue
        else:
            totals["skipped"] += 1
            print(f"    skipped: {result.get('reason', 'already summarized')}")
            continue

        print("    topics_discussed:", json.dumps(result.get("topics", []), ensure_ascii=False)[:300])

    print(
        f"\nDone. backfilled={totals['backfilled']} "
        f"skipped={totals['skipped']} partial={totals['partial']}"
    )


if __name__ == "__main__":
    asyncio.run(main())
