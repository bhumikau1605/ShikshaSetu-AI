"""Focused tests for the intent-aware performance-analysis directive
on the tutor's system instruction (session_service)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.services.session_service import (  # noqa: E402
    PERFORMANCE_ANALYSIS_DIRECTIVE,
    is_performance_analysis_query,
)


class IsPerformanceAnalysisQueryTests(unittest.TestCase):
    def test_weak_topics_question(self):
        self.assertTrue(
            is_performance_analysis_query("What are my weak topics?")
        )

    def test_strong_topics_question(self):
        self.assertTrue(
            is_performance_analysis_query("Which topics am I strong in?")
        )

    def test_performance_summary_question(self):
        self.assertTrue(
            is_performance_analysis_query("How did I perform in my quizzes?")
        )

    def test_next_practice_question(self):
        self.assertTrue(
            is_performance_analysis_query("What should I practise next?")
        )

    def test_show_quiz_performance_question(self):
        self.assertTrue(
            is_performance_analysis_query("Show me my quiz performance.")
        )

    def test_normal_question_is_not_matched(self):
        self.assertFalse(is_performance_analysis_query("What is a lever?"))

    def test_unrelated_narrative_is_not_matched(self):
        self.assertFalse(
            is_performance_analysis_query("Tell me a story about rotis.")
        )

    def test_empty_and_none(self):
        self.assertFalse(is_performance_analysis_query(""))
        self.assertFalse(is_performance_analysis_query(None))


class PerformanceDirectiveTests(unittest.TestCase):
    def test_directive_mentions_data_only_requirements(self):
        directive = PERFORMANCE_ANALYSIS_DIRECTIVE
        for required in (
            "STRICTLY from the LEARNING_DATA block",
            "actual attempt counts and accuracy",
            "the list of strong concepts",
            "insufficient quiz data",
            "Do not add analogies",
            "do not explain how the quiz-analysis algorithm works",
        ):
            self.assertIn(required, directive)


if __name__ == "__main__":
    unittest.main()
