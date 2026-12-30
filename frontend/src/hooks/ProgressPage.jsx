import { useCallback, useEffect, useState } from 'react';
import { Target, Loader2, Activity, X, TrendingUp, AlertCircle } from 'lucide-react';
import { aiApi } from '../services/aiApi';

export function ProgressPage({ learnerId = 'default' }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [topics, setTopics] = useState([]);

  const fetchProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await aiApi.getProgress(learnerId);
      setTopics(data.topics || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [learnerId]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  const paceStyle = {
    slow: { label: 'Slow', icon: '🐢', cls: 'border-rose-500/40 bg-rose-500/10 text-rose-300' },
    medium: { label: 'Medium', icon: '🚶', cls: 'border-amber-500/40 bg-amber-500/10 text-amber-300' },
    fast: { label: 'Fast', icon: '🚀', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
  };

  if (!learnerId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
        <h3 className="text-lg font-semibold text-slate-100">Progress Dashboard</h3>
        <p className="mt-2 text-sm text-slate-400">No learner selected.</p>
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
            <h2 className="truncate text-sm font-semibold text-slate-100">Progress Dashboard</h2>
            <p className="text-[11px] text-slate-400">Per-topic mastery and pace</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">Mastery tracking</span>
        </div>
      </header>

      <main className="flex-1 min-w-0 overflow-y-auto bg-slate-950 p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-400 mb-3" />
            <p className="text-sm text-slate-400">Loading progress...</p>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 mb-6">
            {error}
          </div>
        )}

        {!loading && !error && topics.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-700 bg-slate-800/50 p-8 text-center">
            <Activity className="h-12 w-12 text-slate-500 mb-3" />
            <h3 className="text-lg font-semibold text-slate-100 mb-2">No progress data yet</h3>
            <p className="text-sm text-slate-400 mb-4">
              Generate and submit quizzes to build topic-level mastery data.
            </p>
          </div>
        )}

        {!loading && !error && topics.length > 0 && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-100">Topic Mastery</h3>
              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300">
                {topics.length} topic(s) tracked
              </span>
            </div>

            <div className="space-y-3">
              {topics.map((topic) => {
                const style = paceStyle[topic.pace] || paceStyle.medium;
                const pct = Math.round((topic.score || 0) * 100);
                return (
                  <div key={topic.topic_id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-200">{topic.topic_id.replace(/_/g, ' ')}</h4>
                        <p className="text-[10px] text-slate-500">
                          {topic.attempts || 0} check{s === 1 ? '' : 's'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${style.cls}`}
                      >
                        <span>{style.icon}</span>
                        <span>{style.label}</span>
                        <span className="opacity-80">{pct}%</span>
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500"
                        style={{ width: `${pct}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
