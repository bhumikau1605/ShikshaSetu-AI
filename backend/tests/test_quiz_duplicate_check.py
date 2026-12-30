"""Focused tests for the lightweight semantic duplicate check used
to keep repeated quiz generations free of substantially duplicate
questions (same document, new generation).
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from ai.quizzes.duplicate_check import (  # noqa: E402
    find_duplicate_questions,
    is_duplicate_question,
    normalize_question_text,
    question_similarity,
)


class NormalizeQuestionTextTests(unittest.TestCase):
    def test_removes_stopwords_and_punctuation(self):
        tokens = normalize_question_text(
            "What is the primary effect of using an inclined plane?"
        )
        self.assertIn("primary", tokens)
        self.assertIn("effect", tokens)
        self.assertIn("inclined", tokens)
        self.assertIn("plane", tokens)
        self.assertNotIn("the", tokens)
        self.assertNotIn("is", tokens)
        self.assertNotIn("of", tokens)

    def test_empty_text_yields_empty_set(self):
        self.assertEqual(normalize_question_text(""), set())
        self.assertEqual(normalize_question_text(None or ""), set())


class QuestionSimilarityTests(unittest.TestCase):
    def test_identical_texts_similarity_is_one(self):
        a = "What is the function of a movable pulley system?"
        self.assertEqual(question_similarity(a, a), 1.0)

    def test_unrelated_texts_similarity_is_zero(self):
        a = "What is the function of a movable pulley system?"
        b = "In a first-class lever, where is the fulcrum located?"
        self.assertEqual(question_similarity(a, b), 0.0)


class IsDuplicateQuestionTests(unittest.TestCase):
    def test_identical_question_is_duplicate(self):
        prev = ["What is the function of a movable pulley system?"]
        self.assertTrue(is_duplicate_question(prev[0], prev))

    def test_rerun_of_same_question_is_duplicate(self):
        prev = [
            "What is the primary effect of using an inclined plane to raise an object?",
        ]
        rerun = "What is the primary effect of using an inclined plane to raise an object?"
        self.assertTrue(is_duplicate_question(rerun, prev))

    def test_same_concept_different_angle_is_not_duplicate(self):
        prev = ["What is the function of a movable pulley system?"]
        other = "In a first-class lever, where is the fulcrum located?"
        self.assertFalse(is_duplicate_question(other, prev))

    def test_same_concept_different_angle_pair_is_not_duplicate(self):
        prev = ["What is the mechanical advantage of a wheel and axle?"]
        other = "How is the mechanical advantage of a wheel and axle calculated?"
        self.assertFalse(is_duplicate_question(other, prev))

    def test_similar_but_different_question_is_not_duplicate(self):
        prev = ["How does a movable pulley affect the effort required to move a load?"]
        other = "What is the function of a fixed pulley?"
        self.assertFalse(is_duplicate_question(other, prev))

    def test_no_previous_questions_never_duplicate(self):
        self.assertFalse(is_duplicate_question("Any question?", []))


class FindDuplicateQuestionsTests(unittest.TestCase):
    def test_returns_indices_of_duplicates(self):
        prev = [
            "What is the function of a movable pulley system?",
            "In a first-class lever, where is the fulcrum located?",
        ]
        questions = [
            "What is the function of a movable pulley system?",
            "In a first-class lever, where is the fulcrum located?",
            "How does a movable pulley affect the effort required to move a load?",
        ]
        self.assertEqual(find_duplicate_questions(questions, prev), [0, 1])


if __name__ == "__main__":
    unittest.main()
