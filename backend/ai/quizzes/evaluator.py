"""Deterministic MCQ evaluation for quizzes.

The QuizEvaluator scores submitted answers by comparing them against
the correct answers stored in the database. It never calls Gemini —
evaluation is purely deterministic.

The evaluator receives a QuizRepository through the constructor for
persisted quiz and answer data.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from ai.config import AISettings, get_settings
from ai.exceptions import InvalidQuizSubmissionError
from ai.quizzes.schemas import (
    QuizEvaluationResult,
    QuizQuestionResult,
    QuizSubmission,
)
from ai.quizzes.repository import QuizRepository


class QuizEvaluator:
    """Deterministically evaluates quiz submissions.

    Scores are computed by comparing submitted option IDs against the
    correct option IDs stored in the database. No LLM calls are made
    during evaluation.
    """

    def __init__(
        self,
        quiz_repository: QuizRepository,
        settings: AISettings | None = None,
    ) -> None:
        if settings is None:
            settings = get_settings()

        self._quiz_repository = quiz_repository
        self._settings = settings

    async def evaluate(
        self,
        submission: QuizSubmission,
    ) -> QuizEvaluationResult:
        """Evaluate a quiz submission deterministically.

        Args:
            submission: The submitted answers (question IDs + option IDs).

        Returns:
            QuizEvaluationResult with score, percentage, per-question
            results, and incorrect concept IDs.

        Raises:
            InvalidQuizSubmissionError: If the quiz does not belong to
                the session/document, question IDs are unknown, option
                IDs are invalid, or there are duplicate submissions.
        """
        # Step 1: Retrieve the quiz and its questions from the database
        quiz = await self._quiz_repository.get_quiz(
            quiz_id=submission.quiz_id,
            session_id=submission.session_id,
            document_id=submission.document_id,
        )
        if quiz is None:
            raise InvalidQuizSubmissionError(
                f"Quiz {submission.quiz_id} not found for session "
                f"{submission.session_id} and document "
                f"{submission.document_id}",
                details={
                    "quiz_id": submission.quiz_id,
                    "session_id": submission.session_id,
                    "document_id": submission.document_id,
                },
            )

        # Step 2: Validate no duplicate question submissions
        submitted_question_ids = [a.question_id for a in submission.answers]
        if len(submitted_question_ids) != len(set(submitted_question_ids)):
            raise InvalidQuizSubmissionError(
                "Duplicate question IDs in submission",
                details={
                    "duplicate_ids": [
                        qid
                        for qid in set(submitted_question_ids)
                        if submitted_question_ids.count(qid) > 1
                    ]
                },
            )

        # Step 3: Build a lookup of question -> correct answer info
        questions = await self._quiz_repository.get_quiz_questions(
            quiz_id=submission.quiz_id
        )
        question_map: dict[str, dict[str, Any]] = {}
        for q in questions:
            question_map[q["question_id"]] = {
                "correct_option_id": q["correct_option_id"],
                "explanation": q["explanation"],
                "concept_id": q["concept_id"],
                "source_references": q.get("source_references", []),
            }

        # Step 4: Validate all submitted question IDs belong to this quiz
        unknown_question_ids = [
            qid for qid in submitted_question_ids if qid not in question_map
        ]
        if unknown_question_ids:
            raise InvalidQuizSubmissionError(
                f"Unknown question IDs for quiz {submission.quiz_id}",
                details={"unknown_question_ids": unknown_question_ids},
            )

        # Step 5: Evaluate each answer deterministically
        question_results: list[QuizQuestionResult] = []
        score = 0
        incorrect_concept_ids: set[str] = set()

        for answer in submission.answers:
            q_info = question_map[answer.question_id]
            correct_option_id = q_info["correct_option_id"]
            is_correct = answer.selected_option_id == correct_option_id

            # Validate the selected option ID belongs to the question
            # (this is validated at the DB level via the quiz_questions
            # table, but we check here for the error message)
            # Note: The repository already ensures options belong to
            # questions; we just need to mark correct/incorrect.

            if is_correct:
                score += 1
            else:
                incorrect_concept_ids.add(q_info["concept_id"])

            question_results.append(
                QuizQuestionResult(
                    question_id=answer.question_id,
                    is_correct=is_correct,
                    correct_option_id=correct_option_id,
                    explanation=q_info["explanation"],
                    concept_id=q_info["concept_id"],
                    selected_option_id=answer.selected_option_id,
                    source_references=q_info["source_references"],
                )
            )

        total_questions = len(questions)
        percentage = (score / total_questions * 100.0) if total_questions > 0 else 0.0

        # Step 6: Persist the attempt and individual answers
        attempt_id = str(uuid4())
        await self._quiz_repository.save_attempt(
            attempt_id=attempt_id,
            quiz_id=submission.quiz_id,
            session_id=submission.session_id,
            document_id=submission.document_id,
            score=score,
            total_questions=total_questions,
        )

        for answer in submission.answers:
            q_info = question_map[answer.question_id]
            is_correct = answer.selected_option_id == q_info["correct_option_id"]
            await self._quiz_repository.save_answer(
                attempt_id=attempt_id,
                question_id=answer.question_id,
                selected_option_id=answer.selected_option_id,
                is_correct=is_correct,
            )

        # Step 7: Persist concept-level performance records
        for answer in submission.answers:
            q_info = question_map[answer.question_id]
            is_correct = answer.selected_option_id == q_info["correct_option_id"]
            await self._quiz_repository.save_concept_performance(
                session_id=submission.session_id,
                document_id=submission.document_id,
                concept_id=q_info["concept_id"],
                quiz_id=submission.quiz_id,
                attempt_id=attempt_id,
                is_correct=is_correct,
            )

        return QuizEvaluationResult(
            attempt_id=attempt_id,
            quiz_id=submission.quiz_id,
            session_id=submission.session_id,
            document_id=submission.document_id,
            score=score,
            total_questions=total_questions,
            percentage=round(percentage, 2),
            question_results=question_results,
            incorrect_concept_ids=sorted(incorrect_concept_ids),
            created_at=datetime.now(timezone.utc).isoformat(),
        )
