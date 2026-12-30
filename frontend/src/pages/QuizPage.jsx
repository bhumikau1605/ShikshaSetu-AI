import { useCallback, useEffect, useState } from 'react';
import { FileText, Sparkles, Loader2, X, CheckCircle, AlertCircle, Target, Globe, Activity } from 'lucide-react';
import { aiApi } from '../services/aiApi';
import { useApp } from '../context/AppContext';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
];

const LEVELS = [
  { code: 'beginner', label: 'Beginner' },
  { code: 'intermediate', label: 'Intermediate' },
  { code: 'advanced', label: 'Advanced' },
];

export function QuizPage({ documentId, sessionId }) {
  const {
    quiz,
    setQuiz,
    quizResult,
    setQuizResult,
    quizSelectedAnswers,
    setQuizSelectedAnswers,
    quizConfig,
    setQuizConfig,
    clearQuiz,
  } = useApp();

  const [language, setLanguage] = useState(quizConfig.language || 'en');
  const [level, setLevel] = useState(quizConfig.level || 'beginner');
  const [questionCount, setQuestionCount] = useState(quizConfig.questionCount || 5);
  const [topic, setTopic] = useState(quizConfig.topic || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync local UI state with context so it persists across navigation
  useEffect(() => {
    setQuizConfig({
      language,
      level,
      questionCount,
      topic,
    });
  }, [language, level, questionCount, topic, setQuizConfig]);

  const generateQuiz = useCallback(async () => {
    if (!documentId || !sessionId) return;
    setError(null);
    setLoading(true);
    setQuizResult(null);
    setQuizSelectedAnswers({});
    try {
      const data = await aiApi.generateQuiz({
        session_id: sessionId,
        document_id: documentId,
        language,
        level,
        question_count: questionCount,
        topic: topic || undefined,
      });
      setQuiz(data);
      setQuizConfig({
        language,
        level,
        questionCount,
        topic,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documentId, sessionId, language, level, questionCount, topic, setQuiz, setQuizSelectedAnswers, setQuizConfig]);

  const selectAnswer = (questionId, optionId) => {
    setQuizSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const submitQuiz = useCallback(async () => {
    if (!quiz) return;
    const answers = Object.entries(quizSelectedAnswers).map(([question_id, selected_option_id]) => ({
      question_id,
      selected_option_id,
    }));
    if (answers.length !== quiz.questions.length) {
      setError('Please answer all questions before submitting.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const data = await aiApi.submitQuiz(quiz.quiz_id, {
        quiz_id: quiz.quiz_id,
        session_id: sessionId,
        document_id: documentId,
        answers,
      });
      setQuizResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }, [quiz, quizSelectedAnswers, documentId, sessionId, setQuizResult]);

  const questionMap = {};
  if (quiz?.questions) {
    for (const q of quiz.questions) {
      questionMap[q.question_id] = q;
    }
  }
  const optionText = (questionId, optionId) => {
    const q = questionMap[questionId];
    return q?.options?.find((o) => o.option_id === optionId)?.text || optionId;
  };

  const ACRONYMS = ['nrz', 'osi', 'tcp', 'udp', 'ip', 'dns', 'http', 'lan', 'wan', 'mac', 'arp', 'cpu', 'gpu', 'ram', 'rom', 'sql', 'dna', 'rna', 'led', 'api', 'url'];
  const prettifyConcept = (cid) => {
    const raw = (cid || '').trim();
    if (!raw || /^(topic|concept|q|question|id)_?\d+$/i.test(raw) || /^concept_[0-9a-f]{8}$/i.test(raw)) {
      return 'Unclassified concept';
    }
    return raw
      .split(/[_\- ]+/)
      .filter(Boolean)
      .map((w) => {
        const lower = w.toLowerCase();
        return ACRONYMS.includes(lower) ? lower.toUpperCase() : lower.charAt(0).toUpperCase() + lower.slice(1);
      })
      .join(' ');
  };

  const reset = () => {
    setError(null);
    setQuiz(null);
    setQuizResult(null);
    setQuizSelectedAnswers({});
    setTopic('');
    setQuizConfig({ language: 'en', level: 'beginner', questionCount: 5, topic: '' });
    clearQuiz();
  };

  if (!documentId || !sessionId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800/50 text-slate-400 mb-4">
          <FileText className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold text-slate-100">Select a PDF first</h3>
        <p className="mt-2 text-sm text-slate-400">
          Open a PDF from the library to generate a quiz.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3 shrink-0">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden">
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100">Quiz</h2>
            <p className="text-[11px] text-slate-400">AI-generated questions & evaluation</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Target className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">Deterministic scoring</span>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {/* Controls area - compact, at top */}
        <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-3 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
                Language
              </label>
              <div className="flex gap-1">
                {LANGUAGES.map((lg) => (
                  <button
                    key={lg.code}
                    type="button"
                    onClick={() => setLanguage(lg.code)}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      language === lg.code
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {lg.code === 'hi' ? 'हिन्दी' : lg.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
                Difficulty
              </label>
              <div className="flex gap-1">
                {LEVELS.map((lv) => (
                  <button
                    key={lv.code}
                    type="button"
                    onClick={() => setLevel(lv.code)}
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      level === lv.code
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {lv.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
                Questions
              </label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
              >
                {[3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-1.5">
                Topic (optional)
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. photosynthesis"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={generateQuiz}
                className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Generate Quiz
                  </>
                )}
              </button>
              {(quiz || quizResult) && (
                <button
                  type="button"
                  onClick={reset}
                  className="rounded-lg px-3 py-2.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          {error && (
            <div className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
              <button type="button" onClick={() => setError(null)} className="ml-2 text-rose-400 underline">
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Quiz content - independent scrolling */}
        <main className="flex-1 min-h-0 overflow-y-auto bg-slate-950 p-6">
          {loading && !quiz ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400 mb-3" />
              <p className="text-sm text-slate-400">Generating your quiz...</p>
            </div>
          ) : quizResult ? (
            <div className="max-w-2xl">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-xl font-bold text-slate-100">Quiz Results</h1>
                  <p className="text-sm text-slate-400">Attempt submitted — scored by the backend</p>
                </div>
                <button type="button" onClick={reset} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-6 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-300">Score</span>
                  <span className="text-2xl font-bold text-indigo-300">
                    {quizResult.score} / {quizResult.total_questions}
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 mb-3 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500"
                    style={{ width: `${quizResult.percentage}%` }}
                  ></div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                    <CheckCircle className="h-3.5 w-3.5" />
                    {quizResult.score} correct
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {quizResult.total_questions - quizResult.score} incorrect
                  </span>
                  <span>{quizResult.percentage.toFixed(1)}% overall</span>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-indigo-200 mb-4">Question Review</h3>
              <div className="space-y-4">
                {(quizResult.question_results || []).map((qr) => (
                  <div key={qr.question_id} className="rounded-lg border p-4 bg-slate-900/50">
                    <div className="flex items-start justify-between mb-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          qr.is_correct
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {qr.is_correct ? 'Correct' : 'Incorrect'}
                      </span>
                      <span className="ml-auto text-[10px] text-slate-500">
                        Concept: {prettifyConcept(qr.concept_id)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 mb-3 leading-relaxed">
                      {questionMap[qr.question_id]?.question || qr.question_id}
                    </p>
                    <div className="mb-3">
                      <span className="text-[10px] font-medium text-slate-500 block">Your answer:</span>
                      <p className="text-sm text-slate-300">{optionText(qr.question_id, qr.selected_option_id)}</p>
                    </div>
                    <div className="mb-3">
                      <span className="text-[10px] font-medium text-slate-500 block">Correct answer:</span>
                      <p className="text-sm text-emerald-300">{optionText(qr.question_id, qr.correct_option_id)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-800/50 p-3">
                      <span className="text-[10px] font-medium text-slate-500 mb-1 block">Explanation:</span>
                      <p className="text-sm text-slate-200 leading-relaxed">{qr.explanation}</p>
                    </div>
                    {qr.source_references?.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <span className="text-[10px] font-medium text-slate-500 block">Sources:</span>
                        {qr.source_references.map((ref, idx) => (
                          <div key={idx} className="flex items-center gap-1 rounded bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-300">
                            <span>Page {ref.page_number}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {(quizResult.incorrect_concept_ids || []).length > 0 && (
                <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                  <h4 className="text-sm font-semibold text-amber-300 mb-2">Review these concepts</h4>
                  <p className="text-xs text-slate-400 mb-3">
                    The following concepts showed lower accuracy. Consider targeted relearning.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(quizResult.incorrect_concept_ids || []).map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-300 hover:bg-amber-500/20"
                      >
                        {prettifyConcept(cid)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : quiz ? (
            <div className="max-w-2xl">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-xl font-bold text-slate-100">Quiz</h1>
                  <p className="text-sm text-slate-400">
                    {quiz.questions.length} questions • {language.toUpperCase()} • {level.charAt(0).toUpperCase() + level.slice(1)}
                  </p>
                </div>
                <button type="button" onClick={reset} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-4 text-sm text-slate-400">
                Answer all {quiz.questions.length} questions, then submit.
              </div>

              <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
                {quiz.questions.map((q) => (
                  <div key={q.question_id} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <div className="flex items-start gap-2 mb-3">
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                        Q
                      </span>
                      <span className="ml-auto text-[10px] text-slate-500">
                        {q.difficulty}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 mb-4 leading-relaxed">{q.question}</p>
                    <div className="space-y-2">
                      {q.options.map((o) => {
                        const isSelected = quizSelectedAnswers[q.question_id] === o.option_id;
                        return (
                          <button
                            key={o.option_id}
                            type="button"
                            onClick={() => selectAnswer(q.question_id, o.option_id)}
                            className={`w-full flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-100'
                                : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <span className="text-sm">{o.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="mt-8">
                  <button
                    type="button"
                    disabled={Object.keys(quizSelectedAnswers).length !== quiz.questions.length}
                    onClick={submitQuiz}
                    className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Evaluating...
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4 mr-2" />
                        Submit & Get Results
                      </>
                    )}
                  </button>
                  {Object.keys(quizSelectedAnswers).length !== quiz.questions.length && (
                    <p className="mt-2 text-[10px] text-slate-500">
                      Answer all {quiz.questions.length} questions to submit.
                    </p>
                  )}
                </div>
              </form>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400 mb-4">
                <Target className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-semibold text-slate-100">Generate your first quiz</h3>
              <p className="mt-2 max-w-md text-sm text-slate-400">
                Choose your options and generate quiz questions from your document.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
