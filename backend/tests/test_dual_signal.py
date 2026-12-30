"""Unit tests for dual-signal adaptive learning (quiz + tutor signals).

Pure-function tests — no database or LLM required.
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from ai.adaptive.dual_signal import combine_weak_concepts  # noqa: E402
from app.services.learning_signal_service import (  # noqa: E402
    detect_explicit_confusion,
    resolve_concept_id,
)


class ConfusionDetectionTests(unittest.TestCase):
    """Deterministic phrase detection — ordinary questions never match."""

    def test_english_explicit_confusion(self):
        for text in (
            "I don't understand Polar NRZ",
            "I am confused about Manchester encoding",
            "I didn't get it",
            "This is not clear to me",
        ):
            sig = detect_explicit_confusion(text)
            self.assertIsNotNone(sig, text)
            self.assertEqual(sig["signal_type"], "explicit_confusion", text)
            self.assertGreaterEqual(sig["strength"], 0.9)

    def test_hinglish_confusion(self):
        for text in (
            "Mujhe samajh nahi aaya",
            "ye concept clear nahi hua",
            "main confuse ho gaya",
        ):
            sig = detect_explicit_confusion(text)
            self.assertIsNotNone(sig, text)
            self.assertEqual(sig["signal_type"], "explicit_confusion", text)

    def test_clarification_request(self):
        for text in (
            "Can you explain it again?",
            "please explain in simple words",
            "phir se samjhao",
            "still confused",
        ):
            sig = detect_explicit_confusion(text)
            self.assertIsNotNone(sig, text)
            self.assertIn(sig["signal_type"], ("requested_clarification", "explicit_confusion"))

    def test_ordinary_questions_are_not_confusion(self):
        for text in (
            "What is Polar NRZ?",
            "Explain Manchester encoding",
            "How does TCP work?",
            "What is the difference between GET and POST?",
            "What is a MAC address?",
            "hi",
        ):
            self.assertIsNone(detect_explicit_confusion(text), text)


class ConceptResolutionTests(unittest.TestCase):
    def test_exact_hint_match(self):
        out = resolve_concept_id(
            ["manchester_encoding", "polar_nrz_comparison"],
            message_text="I don't understand this at all",
            topic_hint="Manchester_Encoding",
        )
        self.assertEqual(out, "manchester_encoding")

    def test_token_containment_in_message(self):
        out = resolve_concept_id(
            ["manchester_encoding", "polar_nrz_comparison"],
            message_text="I don't understand polar NRZ comparison at all",
            topic_hint="general",
        )
        self.assertEqual(out, "polar_nrz_comparison")

    def test_fallback_to_meaningful_hint(self):
        out = resolve_concept_id(
            ["manchester_encoding"],
            message_text="I'm confused",
            topic_hint="subnet_masks",
        )
        self.assertEqual(out, "subnet_masks")

    def test_placeholder_hint_is_rejected(self):
        out = resolve_concept_id(
            ["manchester_encoding"],
            message_text="I'm confused",
            topic_hint="topic_0",
        )
        self.assertIsNone(out)

    def test_no_concept_returns_none(self):
        out = resolve_concept_id(
            [],
            message_text="I'm confused",
            topic_hint="general",
        )
        self.assertIsNone(out)


class DualSignalMergeTests(unittest.TestCase):
    def _analysis(self, attempts=0, recent=0.0):
        return {"total_attempts": attempts, "recent_accuracy": recent}

    def test_quiz_only_weak_kept(self):
        out = combine_weak_concepts(
            quiz_weak=[{"concept_id": "a", "status": "needs_revision",
                        "recent_accuracy": 40.0, "total_attempts": 3}],
            tutor_signals={},
            analyses={"a": self._analysis(3, 40.0)},
        )
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["confidence"], "medium")
        self.assertEqual(out[0]["priority"], 1)

    def test_single_weak_tutor_signal_without_quiz_is_not_weak(self):
        out = combine_weak_concepts(
            quiz_weak=[],
            tutor_signals={"a": {"count": 1, "score": 1.0, "types": ["explicit_confusion"]}},
            analyses={},
        )
        self.assertEqual(out, [])

    def test_repeated_tutor_signals_make_weak_without_quiz(self):
        out = combine_weak_concepts(
            quiz_weak=[],
            tutor_signals={"a": {"count": 2, "score": 2.0, "types": ["explicit_confusion"]}},
            analyses={},
        )
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["tutor_signals"], 2)
        self.assertEqual(out[0]["confidence"], "medium")
        self.assertTrue(any("Tutor chat" in e for e in out[0]["evidence"]))

    def test_combined_signal_with_low_quiz_accuracy_is_weak(self):
        out = combine_weak_concepts(
            quiz_weak=[],
            tutor_signals={"a": {"count": 1, "score": 1.0, "types": ["explicit_confusion"]}},
            analyses={"a": self._analysis(1, 40.0)},
        )
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["confidence"], "low")
        self.assertTrue(any("Quiz:" in e for e in out[0]["evidence"]))

    def test_combined_with_high_quiz_accuracy_needs_repeated_signals(self):
        out = combine_weak_concepts(
            quiz_weak=[],
            tutor_signals={"a": {"count": 1, "score": 1.0, "types": ["explicit_confusion"]}},
            analyses={"a": self._analysis(2, 100.0)},
        )
        self.assertEqual(out, [])

    def test_high_confidence_when_both_signals(self):
        out = combine_weak_concepts(
            quiz_weak=[{"concept_id": "a", "status": "needs_revision",
                        "recent_accuracy": 20.0, "total_attempts": 4}],
            tutor_signals={"a": {"count": 1, "score": 1.0, "types": ["explicit_confusion"]}},
            analyses={"a": self._analysis(4, 20.0)},
        )
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["confidence"], "high")
        self.assertEqual(len(out[0]["evidence"]), 2)


if __name__ == "__main__":
    unittest.main()
