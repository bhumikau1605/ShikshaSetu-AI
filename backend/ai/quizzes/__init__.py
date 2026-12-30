"""Quiz package for the AI Backend."""

from ai.quizzes.evaluator import QuizEvaluator
from ai.quizzes.repository import QuizRepository
from ai.quizzes.schemas import (
    QuizAnswerSubmit,
    QuizEvaluationResult,
    QuizInternal,
    QuizOptionInternal,
    QuizOptionPublic,
    QuizPublic,
    QuizQuestionInternal,
    QuizQuestionPublic,
    QuizQuestionResult,
    QuizSubmission,
)
from ai.quizzes.service import QuizService

__version__ = "0.1.0"

__all__ = [
    "QuizService",
    "QuizEvaluator",
    "QuizRepository",
    "QuizInternal",
    "QuizPublic",
    "QuizQuestionInternal",
    "QuizQuestionPublic",
    "QuizOptionInternal",
    "QuizOptionPublic",
    "QuizEvaluationResult",
    "QuizQuestionResult",
    "QuizSubmission",
    "QuizAnswerSubmit",
]
