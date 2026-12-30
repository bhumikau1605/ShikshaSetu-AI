import { useCallback, useState } from 'react';
import { FileText, Sparkles, Loader2, X, CheckCircle, AlertCircle, Target, Globe, Activity } from 'lucide-react';
import { aiApi } from '../services/aiApi';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
];

const LEVELS = [
  { code: 'beginner', label: 'Beginner' },
  { code: 'intermediate', label: 'Intermediate' },
  { code: 'advanced', label: 'Advanced' },
];

export function QuizPage({ documentId }) {
  const [language, setLanguage] = useState('en');
  const [level, setLevel] = useState('beginner');
  const [questionCount, setQuestionCount] = useState(5);
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Quiz state
  const [quiz, setQuiz] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [selectedAnswers, setSelectedAnswers] = useState({});

  const generateQuiz = useCallback(async () => {
    if (!documentId) return;
    setError(null);
    setLoading(true);
    setResult(null);
    setSelectedAnswers({});
    try {
      const data = await aiApi.generateQuiz({
        session_id: 'default',
        document_id: documentId,
        language,
        level,
        question_count: questionCount,
        topic: topic || undefined,
      });
      setQuiz(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documentId, language, level, questionCount, topic]);

  const selectAnswer = (questionId, optionId) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const submitQuiz = useCallback(async () => {
    if (!quiz) return;
    const answers = Object.entries(selectedAnswers).map(([question_id, selected_option_id]) => ({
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
        session_id: 'default',
        document_id: documentId,
        answers,
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }, [quiz, selectedAnswers, documentId]);

  const reset = () => {
    setError(null);
    setQuiz(null);
    setResult(null);
    setSelectedAnswers({});
    setTopic('');
  };

  if (!documentId) {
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
    <div className="flex min-h-0 flex-1 overflow-hidden bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden">
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">Quiz</h2>
            <p className="text-[11px] text-slate-400">AI-generated questions & evaluation</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">Deterministic scoring</span>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Controls panel */}
        <aside className="flex-none w-80 border-r border-slate-800 bg-slate-900 flex-col overflow-hidden">
          <div className="p-4 overflow-y-auto">
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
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
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
                  Difficulty level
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
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
                  Number of questions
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

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-2">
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

              <button
                type="button"
                disabled={loading}
                onClick={generateQuiz}
                className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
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

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                  <button type="button" onClick={() => setError(null)} className="ml-2 text-rose-400 underline">
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Quiz content panel */}
        <main className="flex-1 min-w-0 overflow-y-auto bg-slate-950">
          {loading && !quiz ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400 mb-3" />
              <p className="text-sm text-slate-400">Generating your quiz...</p>
            </div>
          ) : result ? (
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-xl font-bold text-slate-100">Quiz Results</h1>
                  <p className="text-sm text-slate-400">
                    Attempt submitted — scored by the backend
                  </p>
                </div>
                <button type="button" onClick={reset} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mb-6 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-slate-300">Score</span>
                  <span className="text-2xl font-bold text-indigo-300">
                    {result.score} / {result.total_questions}
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2 mb-3 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500"
                    style={{ width: `${result.percentage}%` }}
                  ></div>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <CheckCircle className="h-4 w-4 text-emerald-400" />
                  <span>{result.percentage.toFixed(1)}% correct</span>
                  <span className="text-slate-500">•</span>
                  <span>{result.incorrect_concept_ids.length} concept(s) need review</span>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-indigo-200 mb-4">Question Review</h3>
              <div className="space-y-4">
                {result.question_results.map((qr) => (
                  <div key={qr.question_id} className="rounded-lg border p-4 bg-slate-900/50">
                    <div className="flex items-start gap-2 mb-2">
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
                        Concept: {qr.concept_id}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 mb-3">{qr.question_id}</p>
                    <div className="mb-3">
                      <span className="text-[10px] font-medium text-slate-500">Your answer:</span>
                      <p className="text-sm text-slate-300">{qr.selected_option_id}</p>
                    </div>
                    <div className="mb-3">
                      <span className="text-[10px] font-medium text-slate-500">Correct answer:</span>
                      <p className="text-sm text-emerald-300">{qr.correct_option_id}</p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-800/50 p-3">
                      <span className="text-[10px] font-medium text-slate-500 mb-1 block">Explanation:</span>
                      <p className="text-sm text-slate-200 leading-relaxed">{qr.explanation}</p>
                    </div>
                    {qr.source_references?.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <span className="text-[10px] font-medium text-slate-500">Sources:</span>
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

              {result.incorrect_concept_ids.length > 0 && (
                <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                  <h4 className="text-sm font-semibold text-amber-300 mb-2">Review these concepts</h4>
                  <p className="text-xs text-slate-400 mb-3">
                    The following concepts showed lower accuracy. Consider targeted relearning.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {result.incorrect_concept_ids.map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[10px] font-medium text-amber-300 hover:bg-amber-500/20"
                      >
                        {cid}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : quiz ? (
            <div className="p-6">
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
                        const isSelected = selectedAnswers[q.question_id] === o.option_id;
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
                    disabled={Object.keys(selectedAnswers).length !== quiz.questions.length}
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
                  {Object.keys(selectedAnswers).length !== quiz.questions.length && (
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
