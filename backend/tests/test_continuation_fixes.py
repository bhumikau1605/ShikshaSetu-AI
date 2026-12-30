"""Focused regression tests for the continuation-pass fixes.

Covers:
1. Concept alias resolution (tutor-signal ids map to quiz concept ids
   for the same subject; unrelated concepts are never conflated).
2. Learner-context blocks in the tutor memory prompt (cross-session
   history + persisted quiz performance).
3. Topic/chunk lexical overlap guard for quiz generation (a quiz with
   an explicit topic must not be built from chunks that share no
   content token with the topic).
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.services.learning_signal_service import (  # noqa: E402
    canonicalize_concept_id,
    resolve_concept_id,
)
from app.services.memory_service import build_memory_prompt  # noqa: E402
from ai.quizzes.prompts import build_quiz_prompt  # noqa: E402
from ai.quizzes.service import _topic_matches_chunks  # noqa: E402
from ai.vector.schemas import RetrievedChunk  # noqa: E402


def _chunk(content: str) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_id="c1",
        document_id="d1",
        chunk_index=0,
        page_number=1,
        content=content,
        similarity=0.9,
        metadata={},
    )


class ConceptAliasTests(unittest.TestCase):
    def test_alias_hint_maps_to_known_canonical(self):
        out = resolve_concept_id(
            ["lever_classes", "inclined_plane"],
            message_text="I'm confused about levers",
            topic_hint="simple_machines_levers",
        )
        self.assertEqual(out, "lever_classes")

    def test_canonical_hint_maps_to_known_alias(self):
        out = resolve_concept_id(
            ["simple_machines_levers", "inclined_plane"],
            message_text="I'm confused about levers",
            topic_hint="lever_classes",
        )
        self.assertEqual(out, "simple_machines_levers")

    def test_unrelated_concept_not_merged(self):
        out = resolve_concept_id(
            ["wheel_and_axle", "inclined_plane"],
            message_text="I'm confused about pulleys",
            topic_hint="simple_machines_levers",
        )
        # No known concept matches the alias; the hint itself is used
        # (it is meaningful, non-placeholder).
        self.assertEqual(out, "simple_machines_levers")


class CanonicalizeConceptIdTests(unittest.TestCase):
    def test_alias_maps_to_canonical(self):
        self.assertEqual(canonicalize_concept_id("simple_machines_levers"), "lever_classes")

    def test_canonical_id_unchanged(self):
        self.assertEqual(canonicalize_concept_id("lever_classes"), "lever_classes")

    def test_none_passthrough(self):
        self.assertIsNone(canonicalize_concept_id(None))


class LearnerContextPromptTests(unittest.TestCase):
    def test_build_memory_prompt_includes_learner_context_blocks(self):
        memory = {"recent_messages": [], "summary": {}}
        learner_context = {
            "history": {
                "other_sessions": [{"title": "Other Session"}],
                "topics_from_other_sessions": ["Polar NRZ encoding"],
            },
            "quiz_student_wide": [
                {
                    "concept_id": "lever_classes",
                    "concept_title": "Lever Classes",
                    "attempts": 1,
                    "answers": 1,
                    "correct": 0,
                    "accuracy_percent": 0.0,
                    "weak": False,
                }
            ],
        }
        prompt = build_memory_prompt(
            "What did I ask about Polar NRZ?", memory, learner_context=learner_context
        )
        self.assertIn("LEARNER_HISTORY", prompt)
        self.assertIn("LEARNING_DATA", prompt)
        self.assertIn("Polar NRZ encoding", prompt)
        self.assertIn("Lever Classes", prompt)


class QuizPromptPreviousQuestionsTests(unittest.TestCase):
    def test_previous_questions_excluded_from_new_prompt(self):
        _, user_prompt = build_quiz_prompt(
            language="en",
            level="beginner",
            question_count=3,
            topic="levers",
            chunks=[],
            previous_questions=["What is the function of a first-class lever?"],
        )
        self.assertIn("PREVIOUS QUESTIONS", user_prompt)
        self.assertIn("What is the function of a first-class lever?", user_prompt)
        self.assertIn("NEW QUESTION REQUIREMENT", user_prompt)
        self.assertIn("do not repeat, rephrase, or paraphrase them", user_prompt)


class TopicChunkOverlapTests(unittest.TestCase):
    def test_no_overlap_fails(self):
        chunks = [_chunk("Computer Networks Unit 5 bipolar encoding")]
        self.assertFalse(_topic_matches_chunks("quantum entanglement phenomena", chunks))

    def test_overlap_passes(self):
        chunks = [_chunk("Quantum entanglement is a physical phenomenon")]
        self.assertTrue(_topic_matches_chunks("quantum entanglement phenomena", chunks))


if __name__ == "__main__":
    unittest.main()
