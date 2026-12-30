"""Regression tests for previously fixed defects + AI provider behaviour.

Covers bugs discovered during earlier debugging passes so they can never
silently reappear, plus mocked Gemini provider/structured-generation
behaviour (no real API calls in this file):

1. Rolling-summary fold (the double ``.all()`` consumption bug that made
   every fold a silent no-op).
2. Historical summary backfill: idempotency, message immutability, and
   topic deduplication.
3. BKT persistence (the int-vs-boolean ``events.is_correct`` DataError
   that rolled back every mastery update).
4. Pace-assessment resilience: tutor confusion signals are still
   recorded when the LLM grader fails.
5. ``learning_signals`` DDL idempotency + record/aggregate round-trip
   (matches Alembic migration 0004).
6. ``messages.id`` remains a monotonic integer sequence (never UUID
   ordering for conversation chronology).
7. GeminiProvider: bounded retries for transient 503s, no retry for
   auth/rate-limit errors, timeout handling, empty-response handling.
8. ``generate_json``: model-fallback chain and invalid-JSON safety.

All DB tests run against the disposable local test database
(``shikshasetu_ai_phase1c_test``), never the real Supabase instance.
"""

from __future__ import annotations

import hashlib
import json
import sys
import unittest
import uuid
from pathlib import Path
from unittest.mock import AsyncMock

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

_TEST_DB_URL = "postgresql+asyncpg:///shikshasetu_ai_phase1c_test"


async def _create_test_session() -> AsyncSession:
    engine = create_async_engine(_TEST_DB_URL, echo=False)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    return async_session()


def _fake_session_factory(session: AsyncSession):
    """Return a get_session-compatible factory yielding the test session."""
    async def factory():
        yield session
    return factory


class _Resp:
    def __init__(self, text_value: str) -> None:
        self.text = text_value


class _Raise:
    def __init__(self, exc: Exception) -> None:
        self.exc = exc


class _FakeAsyncModels:
    def __init__(self, behaviors) -> None:
        self._behaviors = behaviors
        self.calls: list[str] = []

    async def generate_content(self, *, model, contents, config=None):
        self.calls.append(model)
        idx = min(len(self.calls) - 1, len(self._behaviors) - 1)
        behavior = self._behaviors[idx]
        if isinstance(behavior, _Raise):
            raise behavior.exc
        import asyncio as _asyncio

        if isinstance(behavior, float) and behavior > 0:
            await _asyncio.sleep(behavior)
        return behavior


class _FakeAio:
    def __init__(self, models) -> None:
        self.models = models


class _FakeAsyncClient:
    def __init__(self, behaviors) -> None:
        self.aio = _FakeAio(_FakeAsyncModels(behaviors))


# ---------------------------------------------------------------------------
# 1-2: memory fold + backfill regressions (disposable test DB)
# ---------------------------------------------------------------------------


class MemoryFoldRegressionTests(unittest.IsolatedAsyncioTestCase):
    """The rolling summary must actually fold when the threshold is hit."""

    async def asyncSetUp(self):
        self.db = await _create_test_session()
        self.sid = "sess_regr_fold_" + uuid.uuid4().hex[:8]
        await self.db.execute(
            text(
                "INSERT INTO sessions (id, learner_id, title) "
                "VALUES (:id, 'default', 'Fold Regression') ON CONFLICT (id) DO NOTHING"
            ),
            {"id": self.sid},
        )
        await self.db.commit()

        import app.services.memory_service as memory_service

        self.memory_service = memory_service
        self._orig_get_session = memory_service.get_session
        memory_service.get_session = _fake_session_factory(self.db)

    async def asyncTearDown(self):
        self.memory_service.get_session = self._orig_get_session
        await self.db.close()

    async def _insert_messages(self, count: int) -> None:
        for i in range(count):
            await self.db.execute(
                text(
                    "INSERT INTO messages (session_id, role, content, citations_json, move, summarized) "
                    "VALUES (:sid, :role, :content, '[]', '', 0)"
                ),
                {
                    "sid": self.sid,
                    "role": "user" if i % 2 == 0 else "assistant",
                    "content": f"Message {i} about topic{i % 3}",
                },
            )
        await self.db.commit()

    async def test_fold_happens_when_threshold_exceeded(self):
        """Regression: the old code consumed .all() twice, so to_fold was
        always empty and the LLM was never even called."""
        from app.services.memory_service import (
            KEEP_UNSUMMARIZED_COUNT,
            SUMMARY_TRIGGER_COUNT,
            SessionSummarySchema,
        )

        await self._insert_messages(SUMMARY_TRIGGER_COUNT + 2)  # 12 messages

        llm_mock = AsyncMock(
            return_value=SessionSummarySchema(
                topics_discussed=["topic0"], current_focus="topic1"
            )
        )
        self.memory_service.generate_json_async = llm_mock

        result = await self.memory_service.maybe_update_summary(self.sid)

        # With the bug: result was False and llm_mock was never called.
        self.assertTrue(result, "fold must run when threshold is exceeded")
        self.assertEqual(llm_mock.await_count, 1)
        await self.db.commit()

        rows = await self.db.execute(
            text("SELECT summarized FROM messages WHERE session_id = :sid ORDER BY id"),
            {"sid": self.sid},
        )
        flags = [r["summarized"] for r in rows.mappings().all()]
        self.assertEqual(
            flags.count(1),
            len(flags) - KEEP_UNSUMMARIZED_COUNT,
            "all but the recent window must be marked summarized",
        )

        srow = await self.db.execute(
            text("SELECT summary_json FROM sessions WHERE id = :sid"), {"sid": self.sid}
        )
        summary = json.loads(srow.mappings().first()["summary_json"])
        self.assertIn("topic0", summary["topics_discussed"])

    async def test_no_fold_below_threshold(self):
        from app.services.memory_service import SUMMARY_TRIGGER_COUNT

        await self._insert_messages(SUMMARY_TRIGGER_COUNT)  # exactly 10
        llm_mock = AsyncMock()
        self.memory_service.generate_json_async = llm_mock
        result = await self.memory_service.maybe_update_summary(self.sid)
        self.assertFalse(result)
        self.assertEqual(llm_mock.await_count, 0)


class BackfillRegressionTests(unittest.IsolatedAsyncioTestCase):
    """Backfill must be idempotent and never modify message content."""

    async def asyncSetUp(self):
        self.db = await _create_test_session()
        self.sid = "sess_regr_bf_" + uuid.uuid4().hex[:8]
        await self.db.execute(
            text(
                "INSERT INTO sessions (id, learner_id, title) "
                "VALUES (:id, 'default', 'Backfill Regression') ON CONFLICT (id) DO NOTHING"
            ),
            {"id": self.sid},
        )
        await self.db.commit()

        import app.services.memory_service as memory_service

        self.memory_service = memory_service
        self._orig_get_session = memory_service.get_session
        memory_service.get_session = _fake_session_factory(self.db)

    async def asyncTearDown(self):
        self.memory_service.get_session = self._orig_get_session
        await self.db.close()

    async def _insert_messages(self, count: int) -> None:
        for i in range(count):
            await self.db.execute(
                text(
                    "INSERT INTO messages (session_id, role, content, citations_json, move, summarized) "
                    "VALUES (:sid, :role, :content, '[]', '', 0)"
                ),
                {
                    "sid": self.sid,
                    "role": "user" if i % 2 == 0 else "assistant",
                    "content": f"Turn {i}: explain concept_{i % 4}",
                },
            )
        await self.db.commit()

    async def _content_sha(self) -> str:
        rows = await self.db.execute(
            text("SELECT id, role, content FROM messages WHERE session_id = :sid ORDER BY id"),
            {"sid": self.sid},
        )
        h = hashlib.sha256()
        for r in rows.mappings().all():
            h.update(f"{r['id']}|{r['role']}|{r['content']}".encode())
        return h.hexdigest()

    async def test_backfill_folds_idempotently_and_preserves_messages(self):
        from app.services.memory_service import (
            KEEP_UNSUMMARIZED_COUNT,
            SessionSummarySchema,
            backfill_session_summary,
        )

        await self._insert_messages(16)
        sha_before = await self._content_sha()

        llm_mock = AsyncMock(
            return_value=SessionSummarySchema(
                topics_discussed=["Polar NRZ encoding", "polar nrz encoding ", "OSI model"],
                concepts_struggled=["Polar NRZ encoding"],
            )
        )
        self.memory_service.generate_json_async = llm_mock

        first = await backfill_session_summary(self.sid)
        await self.db.commit()
        self.assertEqual(first["status"], "backfilled")
        self.assertEqual(first["folded_messages"], 16 - KEEP_UNSUMMARIZED_COUNT)
        # Topics are deduplicated case-insensitively (no duplicates on rerun).
        self.assertEqual(
            sorted(first["topics"]), sorted({"Polar NRZ encoding", "OSI model"})
        )

        # Message content is untouched.
        self.assertEqual(await self._content_sha(), sha_before)

        # Rerun: idempotent — no LLM call, nothing folded.
        second = await backfill_session_summary(self.sid)
        self.assertEqual(second["status"], "skipped")
        self.assertEqual(second["reason"], "already_summarized")
        self.assertEqual(llm_mock.await_count, 1)


# ---------------------------------------------------------------------------
# 3-4: BKT boolean regression + pace resilience
# ---------------------------------------------------------------------------


class BKTPersistenceRegressionTests(unittest.IsolatedAsyncioTestCase):
    """events.is_correct is BOOLEAN — int values previously raised a
    DataError that rolled back the whole mastery update."""

    async def asyncSetUp(self):
        self.db = await _create_test_session()
        self.learner = "bkt_test_" + uuid.uuid4().hex[:10]
        await self.db.execute(
            text(
                "INSERT INTO learners (id, name) VALUES (:id, 'BKT Test') "
                "ON CONFLICT (id) DO NOTHING"
            ),
            {"id": self.learner},
        )
        await self.db.commit()

        import app.services.pace_service as pace_service

        self.pace_service = pace_service
        self._orig_get_session = pace_service.get_session
        pace_service.get_session = _fake_session_factory(self.db)

    async def asyncTearDown(self):
        self.pace_service.get_session = self._orig_get_session
        await self.db.close()

    async def test_bkt_event_persists_boolean_values(self):
        from app.services.pace_service import apply_bkt_event

        first = await apply_bkt_event(
            learner_id=self.learner,
            session_id="sess_bkt_regression",
            topic_id="polar_nrz",
            signal="confused",
            misconception="mixes up NRZ levels",
        )
        self.assertIsInstance(first["score"], float)
        self.assertEqual(first["attempts"], 1)

        second = await apply_bkt_event(
            learner_id=self.learner,
            session_id="sess_bkt_regression",
            topic_id="polar_nrz",
            signal="correct",
        )
        await self.db.commit()

        # Correct answers must INCREASE mastery; confused must decrease it.
        self.assertGreater(second["score"], first["score"])

        rows = await self.db.execute(
            text(
                "SELECT is_correct FROM events WHERE learner_id = :lid ORDER BY id"
            ),
            {"lid": self.learner},
        )
        flags = [r["is_correct"] for r in rows.mappings().all()]
        self.assertEqual(len(flags), 2, "both events must persist")
        self.assertIsInstance(flags[0], bool)
        self.assertIs(flags[0], False, "confused -> is_correct False")
        self.assertIs(flags[1], True, "correct -> is_correct True")

        mastery = await self.db.execute(
            text("SELECT score, attempts FROM mastery WHERE learner_id = :lid AND topic_id = 'polar_nrz'"),
            {"lid": self.learner},
        )
        row = mastery.mappings().first()
        self.assertIsNotNone(row, "mastery row must persist")
        self.assertEqual(int(row["attempts"]), 2)

    async def test_pace_records_tutor_signal_when_grader_fails(self):
        """If the pace LLM grader errors, deterministic confusion signals
        must still be recorded (and nothing must propagate to the chat)."""
        import app.services.learning_signal_service as signal_service
        import app.services.pace_service as pace_service

        recorder = AsyncMock(return_value=True)
        original = signal_service.record_tutor_signal_from_turn
        signal_service.record_tutor_signal_from_turn = recorder

        async def boom(*args, **kwargs):
            raise RuntimeError("LLM grader unavailable")

        original_llm = pace_service.generate_json_async
        pace_service.generate_json_async = boom
        try:
            result = await pace_service.assess_and_update_pace(
                learner_id=self.learner,
                session_id="sess_pace_fail",
                user_message="I don't understand polar NRZ at all",
                assistant_reply="...",
            )
        finally:
            pace_service.generate_json_async = original_llm
            signal_service.record_tutor_signal_from_turn = original

        self.assertIsNone(result, "grader failure returns None, never raises")
        recorder.assert_awaited_once()
        self.assertEqual(
            recorder.await_args.kwargs.get("user_message"),
            "I don't understand polar NRZ at all",
        )


# ---------------------------------------------------------------------------
# 5-6: learning_signals DDL + chronological ordering guard
# ---------------------------------------------------------------------------


class LearningSignalsTableTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.db = await _create_test_session()
        import app.services.learning_signal_service as signal_service

        self.signal_service = signal_service
        self._orig_get_session = signal_service.get_session
        signal_service.get_session = _fake_session_factory(self.db)

    async def asyncTearDown(self):
        self.signal_service.get_session = self._orig_get_session
        await self.db.close()

    async def test_ddl_idempotent_and_round_trip(self):
        from app.services.learning_signal_service import (
            ensure_learning_signals_table,
            get_tutor_signal_summary,
            record_learning_signal,
        )

        # Running the DDL twice must not raise (matches migration 0004).
        await ensure_learning_signals_table(self.db)
        await ensure_learning_signals_table(self.db)
        await self.db.commit()

        sid = "sess_ls_" + uuid.uuid4().hex[:8]
        doc = "doc_ls_" + uuid.uuid4().hex[:8]
        await record_learning_signal(
            learner_id="default", session_id=sid, document_id=doc,
            concept_id="polar_nrz", signal_type="explicit_confusion",
            strength=1.0, evidence="I don't understand polar NRZ",
        )
        await record_learning_signal(
            learner_id="default", session_id=sid, document_id=doc,
            concept_id="polar_nrz", signal_type="requested_clarification",
            strength=0.8, evidence="explain again",
        )
        await self.db.commit()

        summary = await get_tutor_signal_summary(sid, doc)
        self.assertIn("polar_nrz", summary)
        self.assertEqual(summary["polar_nrz"]["count"], 2)
        self.assertAlmostEqual(summary["polar_nrz"]["score"], 1.8, places=3)

        # Session isolation: a different session sees nothing.
        other = await get_tutor_signal_summary("sess_ls_other", doc)
        self.assertEqual(other, {})


class ChronologyGuardTests(unittest.IsolatedAsyncioTestCase):
    async def test_messages_id_is_mononic_integer_not_uuid(self):
        """Conversation ordering must rely on a monotonic sequence, never
        on UUID ordering."""
        db = await _create_test_session()
        try:
            result = await db.execute(
                text(
                    "SELECT data_type FROM information_schema.columns "
                    "WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'id'"
                )
            )
            row = result.mappings().first()
            self.assertIsNotNone(row, "messages.id column must exist")
            self.assertEqual(
                row["data_type"], "integer",
                "messages.id must stay an integer sequence (not UUID)",
            )
        finally:
            await db.close()


# ---------------------------------------------------------------------------
# 7: GeminiProvider retry behaviour (fully mocked — no network)
# ---------------------------------------------------------------------------


class GeminiProviderRetryTests(unittest.IsolatedAsyncioTestCase):
    def _provider(self, behaviors, max_retries=1, timeout=30.0):
        from ai.provider.gemini import GeminiProvider

        provider = GeminiProvider(
            api_key="test-key", model_id="test-model",
            timeout_seconds=timeout, max_retries=max_retries,
        )
        provider._client = _FakeAsyncClient(behaviors)
        return provider

    async def test_transient_503_is_retried_then_succeeds(self):
        provider = self._provider(
            [_Raise(RuntimeError("503 UNAVAILABLE")), _Resp("ok")], max_retries=1
        )
        out = await provider.generate(system_prompt="s", user_prompt="u")
        self.assertEqual(out, "ok")
        self.assertEqual(len(provider._client.aio.models.calls), 2)

    async def test_authentication_error_is_not_retried(self):
        from ai.exceptions import AIProviderAuthenticationError

        provider = self._provider(
            [_Raise(RuntimeError("API key is invalid. 401"))], max_retries=3
        )
        with self.assertRaises(AIProviderAuthenticationError):
            await provider.generate(system_prompt="s", user_prompt="u")
        self.assertEqual(len(provider._client.aio.models.calls), 1)

    async def test_rate_limit_error_is_not_retried(self):
        from ai.exceptions import AIProviderRateLimitError

        provider = self._provider(
            [_Raise(RuntimeError("429 quota exceeded"))], max_retries=3
        )
        with self.assertRaises(AIProviderRateLimitError):
            await provider.generate(system_prompt="s", user_prompt="u")
        self.assertEqual(len(provider._client.aio.models.calls), 1)

    async def test_timeout_raises_typed_error(self):
        from ai.exceptions import AIProviderTimeoutError

        provider = self._provider([0.5], max_retries=0, timeout=0.05)
        with self.assertRaises(AIProviderTimeoutError):
            await provider.generate(system_prompt="s", user_prompt="u")

    async def test_empty_response_raises_typed_error(self):
        from ai.exceptions import AIProviderUnavailableError

        provider = self._provider([_Resp("")], max_retries=0)
        with self.assertRaises(AIProviderUnavailableError):
            await provider.generate(system_prompt="s", user_prompt="u")

    async def test_transient_failure_exhausts_retries(self):
        from ai.exceptions import AIProviderUnavailableError

        provider = self._provider(
            [_Raise(RuntimeError("502 Bad Gateway"))], max_retries=1
        )
        with self.assertRaises(AIProviderUnavailableError):
            await provider.generate(system_prompt="s", user_prompt="u")
        self.assertEqual(len(provider._client.aio.models.calls), 2)


# ---------------------------------------------------------------------------
# 8: structured generation fallback + invalid JSON safety (mocked)
# ---------------------------------------------------------------------------


class StructuredGenerationTests(unittest.IsolatedAsyncioTestCase):
    def _patch_client(self, behaviors):
        import app.services.llm as llm

        class _SyncModels:
            def __init__(self) -> None:
                self.calls = 0

            def generate_content(self, *, model, contents, config=None):
                self.calls += 1
                idx = min(self.calls - 1, len(behaviors) - 1)
                behavior = behaviors[idx]
                if isinstance(behavior, _Raise):
                    raise behavior.exc
                return _Resp(behavior)

        class _SyncClient:
            def __init__(self) -> None:
                self.models = _SyncModels()

        fake = _SyncClient()
        original = llm._get_client
        llm._get_client = lambda: fake
        self.addCleanup(lambda: setattr(llm, "_get_client", original))
        return fake

    async def test_invalid_json_falls_back_to_next_model(self):
        from app.services.llm import generate_json_async
        from app.services.memory_service import SessionSummarySchema

        client = self._patch_client(["not-json {{{", '{"topics_discussed": ["x"]}'])
        out = await generate_json_async(
            "test prompt", SessionSummarySchema, use_helper=True
        )
        self.assertEqual(out.topics_discussed, ["x"])
        self.assertEqual(client.models.calls, 2, "must fall back after invalid JSON")

    async def test_all_models_failing_raises_last_error(self):
        import json as _json

        from app.services.llm import generate_json_async
        from app.services.memory_service import SessionSummarySchema

        client = self._patch_client(["not-json", "still not-json"])
        with self.assertRaises(_json.JSONDecodeError):
            await generate_json_async(
                "test prompt", SessionSummarySchema, use_helper=True
            )
        self.assertGreaterEqual(client.models.calls, 2)

    async def test_model_failure_falls_back_and_succeeds(self):
        from app.services.llm import generate_json_async
        from app.services.memory_service import SessionSummarySchema

        client = self._patch_client(
            [_Raise(RuntimeError("503 UNAVAILABLE")), '{"current_focus": "y"}']
        )
        out = await generate_json_async(
            "test prompt", SessionSummarySchema, use_helper=True
        )
        self.assertEqual(out.current_focus, "y")
        self.assertEqual(client.models.calls, 2)


if __name__ == "__main__":
    unittest.main()
