import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
  X,
  Globe,
  Activity,
  FileText,
} from 'lucide-react';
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

export function AdaptivePage({ documentId, sessionId }) {
  const {
    adaptiveData,
    setAdaptiveData,
    conceptAnalyses,
    setConceptAnalyses,
    relearnMaterial,
    setRelearnMaterial,
    targetedQuiz,
    setTargetedQuiz,
    targetedResult,
    setTargetedResult,
    targetedSelected,
    setTargetedSelected,
    improvement,
    setImprovement,
    clearAdaptive,
  } = useApp();

  const [language, setLanguage] = useState('en');
  const [level, setLevel] = useState('beginner');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Weak concepts (from context)
  const [weakConcepts, setWeakConcepts] = useState(adaptiveData?.weak_concepts || []);
  const [analysesLoading, setAnalysesLoading] = useState(false);

  // Relearning
  const [relearnConceptId, setRelearnConceptId] = useState(null);
  const [relearnLoading, setRelearnLoading] = useState(false);

  // Targeted quiz
  const [targetedSelectedLocal, setTargetedSelectedLocal] = useState(targetedSelected || {});
  const [targetedLoading, setTargetedLoading] = useState(false);

  // Improvement
  const [improvementConceptId, setImprovementConceptId] = useState(null);

  const fetchWeakConcepts = useCallback(async () => {
    if (!documentId || !sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await aiApi.getWeakConcepts(sessionId, documentId);
      const concepts = data.weak_concepts || [];
      setWeakConcepts(concepts);
      setAdaptiveData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documentId, sessionId, setAdaptiveData]);

  const fetchConceptAnalyses = useCallback(async () => {
    if (!documentId || !sessionId) return;
    setAnalysesLoading(true);
    try {
      const data = await aiApi.analyzeConcepts(sessionId, documentId);
      setConceptAnalyses(data.analyses || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalysesLoading(false);
    }
  }, [documentId, sessionId, setConceptAnalyses]);

  useEffect(() => {
    fetchWeakConcepts();
    fetchConceptAnalyses();
  }, [documentId, sessionId, fetchWeakConcepts, fetchConceptAnalyses]);

  const generateRelearning = useCallback(async (conceptId) => {
    setRelearnConceptId(conceptId);
    setRelearnMaterial(null);
    setRelearnLoading(true);
    try {
      const data = await aiApi.generateRelearning({
        session_id: sessionId,
        document_id: documentId,
        concept_id: conceptId,
        language,
        level,
      });
      setRelearnMaterial(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setRelearnLoading(false);
    }
  }, [documentId, sessionId, language, level, setRelearnMaterial]);

  const generateTargetedQuiz = useCallback(async (conceptIds) => {
    setTargetedQuiz(null);
    setTargetedResult(null);
    setTargetedSelectedLocal({});
    setTargetedLoading(true);
    try {
      const data = await aiApi.generateTargetedQuiz({
        session_id: sessionId,
        document_id: documentId,
        concept_ids: conceptIds,
        language,
        level,
        question_count: 3,
      });
      setTargetedQuiz(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setTargetedLoading(false);
    }
  }, [documentId, sessionId, language, level, setTargetedQuiz]);

  const submitTargetedQuiz = useCallback(async () => {
    if (!targetedQuiz) return;
    const answers = Object.entries(targetedSelectedLocal).map(([question_id, selected_option_id]) => ({
      question_id,
      selected_option_id,
    }));
    if (answers.length !== targetedQuiz.questions.length) {
      setError('Please answer all questions before submitting.');
      return;
    }
    try {
      const data = await aiApi.submitQuiz(targetedQuiz.quiz_id, {
        quiz_id: targetedQuiz.quiz_id,
        session_id: sessionId,
        document_id: documentId,
        answers,
      });
      setTargetedResult(data);
      setTargetedSelectedLocal({});
      setTargetedSelected({});
      fetchConceptAnalyses();
    } catch (err) {
      setError(err.message);
    }
  }, [targetedQuiz, targetedSelectedLocal, documentId, sessionId, setTargetedResult, setTargetedSelected, fetchConceptAnalyses]);

  const trackImprovement = useCallback(async (conceptId) => {
    setImprovementConceptId(conceptId);
    setImprovement(null);
    try {
      const data = await aiApi.trackImprovement(sessionId, documentId, conceptId);
      setImprovement(data);
    } catch (err) {
      setError(err.message);
    }
  }, [documentId, sessionId, setImprovement]);

  const reset = () => {
    setError(null);
    setRelearnMaterial(null);
    setTargetedQuiz(null);
    setTargetedResult(null);
    setTargetedSelectedLocal({});
    setImprovement(null);
    clearAdaptive();
  };

  const hasData = weakConcepts.length > 0 || conceptAnalyses.length > 0 || relearnMaterial || targetedQuiz || targetedResult || improvement;

  if (!documentId || !sessionId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800/50 text-slate-400 mb-4">
          <Activity className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold text-slate-100">Select a PDF first</h3>
        <p className="mt-2 text-sm text-slate-400">
          Open a PDF from the library to view adaptive learning insights.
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
            <h2 className="text-sm font-semibold text-slate-100">Adaptive Learning</h2>
            <p className="text-[11px] text-slate-400">Weak concepts • Relearning • Targeted quizzes • Improvement</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Activity className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">Adaptive</span>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {/* Controls area - compact */}
        <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-3 shrink-0">
          <div className="flex items-center gap-3">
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

        {/* Main content - independent scrolling */}
        <main className="flex-1 min-h-0 overflow-y-auto bg-slate-950 p-6">
          {!hasData && !loading && !analysesLoading && (
            <div className="rounded-lg border border-dashed border-slate-700 bg-slate-800/50 p-8 text-center">
              <Activity className="h-12 w-12 text-slate-500 mb-3" />
              <h3 className="text-lg font-semibold text-slate-100 mb-2">No adaptive data yet</h3>
              <p className="text-sm text-slate-400 mb-4">
                Generate and submit quizzes to build concept-level performance data.
              </p>
              <p className="text-xs text-slate-500 mb-6">
                Weak concepts are detected after at least 3 distinct quiz attempts with accuracy below 60%.
              </p>
              <button
                type="button"
                onClick={() => {}}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled
              >
                Generate a quiz first
              </button>
            </div>
          )}

          {hasData && (
            <div className="space-y-8">
              {/* Weak Concepts */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-slate-100">Weak Concepts</h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      loading ? 'bg-slate-800 text-slate-400 animate-pulse' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    Analyzing
                  </span>
                </div>

                {weakConcepts.length === 0 && !loading && (
                  <div className="rounded-lg border border-dashed border-slate-700 bg-slate-800/50 p-6 text-center">
                    <p className="text-xs text-slate-500 mb-2">No weak concepts detected yet.</p>
                    <p className="text-[10px] text-slate-500">
                      Weak concepts appear after 3+ quiz attempts with accuracy below 60%, or after repeated confusion in tutor chat.
                    </p>
                  </div>
                )}

                {weakConcepts.length > 0 && (
                  <div className="space-y-3">
                    {weakConcepts.map((wc) => (
                      <div
                        key={wc.concept_id}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <h4 className="text-sm font-semibold text-amber-200">{wc.concept_title || wc.concept_id}</h4>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              wc.priority === 1
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            Priority {wc.priority}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-2">
                          {(wc.total_attempts || 0) > 0 ? (
                            <>
                              <span>Accuracy: {Math.round(wc.recent_accuracy || 0)}%</span>
                              <span>•</span>
                              <span>Attempts: {wc.total_attempts}</span>
                            </>
                          ) : (
                            <span>Based on tutor chat confusion signals</span>
                          )}
                          {wc.tutor_signals > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                              Tutor signals: {wc.tutor_signals}
                            </span>
                          )}
                          {wc.confidence && (
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                wc.confidence === 'high'
                                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                  : wc.confidence === 'medium'
                                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                  : 'border-slate-600 bg-slate-700 text-slate-300'
                              }`}
                            >
                              Confidence: {wc.confidence}
                            </span>
                          )}
                        </div>
                        {(wc.evidence || []).length > 0 && (
                          <ul className="mb-3 space-y-0.5 text-[10px] text-slate-400">
                            {wc.evidence.map((ev, i) => (
                              <li key={i}>• {ev}</li>
                            ))}
                          </ul>
                        )}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => generateRelearning(wc.concept_id)}
                            disabled={relearnLoading}
                            className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-[11px] font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                          >
                            Relearn
                          </button>
                          <button
                            type="button"
                            onClick={() => generateTargetedQuiz([wc.concept_id])}
                            disabled={targetedLoading || !wc.concept_id}
                            className="rounded-lg bg-indigo-600 px-3 py-2 text-[11px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                          >
                            Targeted Quiz
                          </button>
                        </div>
                        {wc.total_attempts >= 3 && (
                          <button
                            type="button"
                            onClick={() => trackImprovement(wc.concept_id)}
                            className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-[10px] text-slate-300 hover:bg-slate-700"
                          >
                            Track Improvement
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Concept Performance */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-slate-100">Concept Performance</h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      analysesLoading ? 'bg-slate-800 text-slate-400 animate-pulse' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {analysesLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    Analyzing
                  </span>
                </div>

                {conceptAnalyses.length === 0 && !analysesLoading && (
                  <div className="rounded-lg border border-dashed border-slate-700 bg-slate-800/50 p-6 text-center">
                    <p className="text-xs text-slate-500 mb-2">No quiz attempts recorded yet.</p>
                    <p className="text-[10px] text-slate-500">
                      Generate and submit quizzes to see concept-level performance.
                    </p>
                  </div>
                )}

                {conceptAnalyses.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800">
                          <th className="pb-2 text-[10px] font-medium text-slate-500 uppercase">Concept</th>
                          <th className="pb-2 text-[10px] font-medium text-slate-500 uppercase text-right">Attempts</th>
                          <th className="pb-2 text-[10px] font-medium text-slate-500 uppercase text-right">Accuracy</th>
                          <th className="pb-2 text-[10px] font-medium text-slate-500 uppercase text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {conceptAnalyses.map((a) => (
                          <tr key={a.concept_id}>
                            <td className="py-3 text-slate-200">{a.concept_title || a.concept_id}</td>
                            <td className="py-3 text-right text-slate-300">{a.total_attempts}</td>
                            <td className="py-3 text-right text-slate-300">
                              {Math.round(a.accuracy || 0)}%
                            </td>
                            <td className="py-3 text-right">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                  a.status === 'needs_revision'
                                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                    : a.status === 'satisfactory'
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-slate-600 bg-slate-700 text-slate-300'
                                }`}
                                title={
                                  a.status === 'insufficient_data'
                                    ? `Weak/strong classification unlocks after 3 distinct quiz attempts on this concept (you have ${a.total_attempts}).`
                                    : a.status === 'needs_revision'
                                    ? 'Recent accuracy is below 60% — relearning recommended.'
                                    : 'Recent accuracy is 60% or above.'
                                }
                              >
                                {a.status === 'needs_revision'
                                  ? 'Needs revision'
                                  : a.status === 'satisfactory'
                                  ? 'Satisfactory'
                                  : `Need ${Math.max(0, 3 - a.total_attempts)} more attempt${3 - a.total_attempts === 1 ? '' : 's'}`}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Relearning Material */}
              {relearnMaterial && (
                <section className="mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-slate-100">Targeted Relearning</h3>
                    <button
                      type="button"
                      onClick={() => setRelearnMaterial(null)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5">
                    <h4 className="text-sm font-semibold text-amber-300 mb-2">{relearnMaterial.concept_title}</h4>
                    <p className="text-sm text-slate-200 leading-relaxed mb-3">{relearnMaterial.explanation}</p>
                    {relearnMaterial.analogy && (
                      <div className="mb-3">
                        <span className="text-[10px] font-medium text-amber-500 mb-1 block">Analogy:</span>
                        <p className="text-sm text-slate-300 leading-relaxed">{relearnMaterial.analogy}</p>
                      </div>
                    )}
                    {relearnMaterial.worked_example && (
                      <div className="mb-3">
                        <span className="text-[10px] font-medium text-amber-500 mb-1 block">Worked Example:</span>
                        <p className="text-sm text-slate-300 leading-relaxed">{relearnMaterial.worked_example}</p>
                      </div>
                    )}
                    {relearnMaterial.key_points.length > 0 && (
                      <div className="mb-3">
                        <span className="text-[10px] font-medium text-amber-500 mb-1 block">Key Points:</span>
                        <ul className="list-disc ml-4 space-y-1 text-sm text-slate-300">
                          {relearnMaterial.key_points.map((pt, idx) => (
                            <li key={idx}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {relearnMaterial.understanding_check && (
                      <div className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-3 mt-3">
                        <span className="text-[10px] font-medium text-indigo-400 mb-1 block">Understanding Check:</span>
                        <p className="text-sm text-slate-200 leading-relaxed">{relearnMaterial.understanding_check}</p>
                      </div>
                    )}
                    {relearnMaterial.source_references.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <span className="text-[10px] font-medium text-amber-500">Sources:</span>
                        {relearnMaterial.source_references.map((ref, idx) => (
                          <div key={idx} className="flex items-center gap-1 rounded bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-300">
                            <span>Page {ref.page_number}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Targeted Quiz */}
              {targetedLoading && !targetedQuiz && (
                <div className="mb-8 flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                  <span className="ml-2 text-xs text-slate-400">Generating targeted quiz...</span>
                </div>
              )}

              {targetedQuiz && !targetedResult && (
                <section className="mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-slate-100">Targeted Quiz</h3>
                    <button type="button" onClick={() => setTargetedQuiz(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-5">
                    <p className="text-sm text-slate-300 mb-4">
                      Answer all questions to see if your understanding has improved.
                    </p>
                    <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
                      {targetedQuiz.questions.map((q) => (
                        <div key={q.question_id} className="rounded-lg border border-slate-800 bg-slate-900 p-4">
                          <p className="text-sm text-slate-200 mb-3 leading-relaxed">{q.question}</p>
                          <div className="space-y-2">
                            {q.options.map((o) => (
                              <button
                                key={o.option_id}
                                type="button"
                                onClick={() =>
                                  setTargetedSelectedLocal((prev) => ({ ...prev, [q.question_id]: o.option_id }))
                                }
                                className={`w-full flex items-start gap-2 rounded-lg border px-3 py-2 text-left transition ${
                                  targetedSelectedLocal[q.question_id] === o.option_id
                                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-100'
                                    : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600'
                                }`}
                              >
                                <span className="text-sm">{o.text}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        disabled={
                          Object.keys(targetedSelectedLocal).length !== targetedQuiz.questions.length || targetedLoading
                        }
                        onClick={submitTargetedQuiz}
                        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {targetedLoading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            Evaluating...
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-4 w-4 mr-2" />
                            Submit Targeted Quiz
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                </section>
              )}

              {targetedResult && (
                <section className="mb-8">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-slate-100">Targeted Quiz Results</h3>
                    <button type="button" onClick={() => setTargetedResult(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-slate-300">Score</span>
                      <span className="text-2xl font-bold text-emerald-300">
                        {targetedResult.score} / {targetedResult.total_questions}
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2 mb-3 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${targetedResult.percentage}%` }}
                      ></div>
                    </div>
                    <p className="text-sm text-slate-400">{targetedResult.percentage.toFixed(1)}% correct</p>
                  </div>
                </section>
              )}

              {/* Improvement Tracking */}
              {improvement && (
                <section>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-slate-100">Improvement Tracking</h3>
                    <button type="button" onClick={() => setImprovement(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Status</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            improvement.status === 'improved'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : improvement.status === 'declined'
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                              : improvement.status === 'unchanged'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                              : 'border-slate-600 bg-slate-700 text-slate-300'
                          }`}
                        >
                          {improvement.status === 'improved'
                            ? 'Improved'
                            : improvement.status === 'declined'
                            ? 'Declined'
                            : improvement.status === 'unchanged'
                            ? 'Unchanged'
                            : 'Not enough attempts yet'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Attempts before relearning</span>
                        <span className="text-sm text-slate-300">{improvement.attempts_before}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-slate-400">Attempts after relearning</span>
                        <span className="text-sm text-slate-300">{improvement.attempts_after}</span>
                      </div>
                      {improvement.previous_accuracy !== null && improvement.latest_accuracy !== null && (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-slate-400">Previous accuracy</span>
                          <span className="text-sm text-slate-300">{Math.round(improvement.previous_accuracy)}%</span>
                        </div>
                      )}
                      {improvement.latest_accuracy !== null && (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-slate-400">Latest accuracy</span>
                          <span className="text-sm text-slate-300">{Math.round(improvement.latest_accuracy)}%</span>
                        </div>
                      )}
                      {improvement.improvement_note && (
                        <p className="mt-2 text-[10px] text-slate-500 leading-relaxed">{improvement.improvement_note}</p>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
