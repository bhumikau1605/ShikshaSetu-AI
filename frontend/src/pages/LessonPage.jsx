import { useCallback, useState } from 'react';
import { BookOpen, Sparkles, Loader2, X, Globe, Activity, FileText, Headphones } from 'lucide-react';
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

const PREFERENCES = [
  { code: 'text', label: 'Text', icon: FileText },
  { code: 'examples', label: 'Examples', icon: Activity },
  { code: 'audio', label: 'Audio', icon: Headphones },
];

export function LessonPage({ documentId, sessionId }) {
  const {
    lesson,
    setLesson,
    lessonConfig,
    setLessonConfig,
    clearLesson,
  } = useApp();

  const [language, setLanguage] = useState(lessonConfig.language || 'en');
  const [level, setLevel] = useState(lessonConfig.level || 'beginner');
  const [preference, setPreference] = useState(lessonConfig.preference || 'text');
  const [topic, setTopic] = useState(lessonConfig.topic || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const generateLesson = useCallback(async () => {
    if (!documentId) return;
    setError(null);
    setLoading(true);
    try {
      const data = await aiApi.generateLesson({
        document_id: documentId,
        language,
        level,
        learning_preference: preference,
        topic: topic || undefined,
      });
      setLesson(data);
      setLessonConfig({ language, level, preference, topic });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [documentId, language, level, preference, topic, setLesson, setLessonConfig]);

  const reset = () => {
    setError(null);
    setLesson(null);
    setTopic('');
    setLessonConfig({ language: 'en', level: 'beginner', preference: 'text', topic: '' });
    clearLesson();
  };

  const audioAvailable = preference === 'audio' && false; // Audio playback not yet implemented

  if (!documentId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800/50 text-slate-400 mb-4">
          <FileText className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold text-slate-100">Select a PDF first</h3>
        <p className="mt-2 text-sm text-slate-400">
          Open a PDF from the library to generate a personalised lesson.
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
            <h2 className="text-sm font-semibold text-slate-100">Personalised Lesson</h2>
            <p className="text-[11px] text-slate-400">AI-generated from your document</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Globe className="h-4 w-4 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">RAG-grounded</span>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
        {/* Controls area - compact, at top */}
        <div className="border-b border-slate-800 bg-slate-900/50 px-4 py-3 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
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
                Preference
              </label>
              <div className="flex gap-1">
                {PREFERENCES.map((pf) => {
                  const Icon = pf.icon;
                  const disabled = pf.code === 'audio' && audioAvailable === false;
                  return (
                    <button
                      key={pf.code}
                      type="button"
                      onClick={() => setPreference(pf.code)}
                      disabled={disabled}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                        preference === pf.code
                          ? 'bg-indigo-600 text-white'
                          : disabled
                          ? 'bg-slate-800 text-slate-500 opacity-50 cursor-not-allowed'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                      title={
                        disabled
                          ? 'Audio playback not yet implemented'
                          : undefined
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="ml-1">{pf.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4">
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
                onClick={generateLesson}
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
                    Generate Lesson
                  </>
                )}
              </button>
              {lesson && (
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

        {/* Lesson content - independent scrolling */}
        <main className="flex-1 min-h-0 overflow-y-auto bg-slate-950 p-6">
          {loading && !lesson ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400 mb-3" />
              <p className="text-sm text-slate-400">Generating your lesson...</p>
            </div>
          ) : lesson ? (
            <div className="prose prose-invert prose-sm max-w-none">
              <div className="flex items-center justify-between mb-6 shrink-0">
                <div>
                  <h1 className="text-xl font-bold text-slate-100">{lesson.title}</h1>
                  <p className="text-sm text-slate-400">
                    {language.toUpperCase()} • {level.charAt(0).toUpperCase() + level.slice(1)} • {preference}
                  </p>
                </div>
                <button type="button" onClick={reset} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mb-6 leading-relaxed text-slate-200">{lesson.introduction}</p>

              {lesson.sections.length > 0 && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Sections</h2>
                  {lesson.sections.map((section, idx) => (
                    <div key={idx} className="mb-6">
                      <h3 className="text-base font-semibold text-slate-100 mb-2">
                        {idx + 1}. {section.heading}
                      </h3>
                      <p className="mb-3 leading-relaxed text-slate-200">{section.explanation}</p>
                      {section.page_numbers.length > 0 && (
                        <p className="text-[10px] text-slate-500">
                          Source pages: {section.page_numbers.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </>
              )}

              {lesson.examples.length > 0 && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Examples</h2>
                  <ul className="list-disc ml-5 space-y-2 text-slate-200 leading-relaxed mb-6">
                    {lesson.examples.map((ex, idx) => (
                      <li key={idx}>{ex}</li>
                    ))}
                  </ul>
                </>
              )}

              {lesson.key_points.length > 0 && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Key Points</h2>
                  <ul className="list-disc ml-5 space-y-2 text-slate-200 leading-relaxed mb-6">
                    {lesson.key_points.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </>
              )}

              {lesson.glossary.length > 0 && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Glossary</h2>
                  <dl className="space-y-2 text-slate-200 mb-6">
                    {lesson.glossary.map((entry, idx) => (
                      <div key={idx} className="border-l-2 border-indigo-500 pl-3 py-1">
                        <dt className="font-semibold text-indigo-300">{entry.term}</dt>
                        <dd className="text-slate-300">{entry.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}

              {lesson.summary && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Summary</h2>
                  <p className="leading-relaxed text-slate-200 mb-6">{lesson.summary}</p>
                </>
              )}

              {lesson.source_references.length > 0 && (
                <>
                  <h2 className="text-lg font-semibold text-indigo-200 mt-8 mb-4">Source References</h2>
                  <div className="space-y-1 mb-8">
                    {lesson.source_references.map((ref, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-200"
                      >
                        <FileText className="h-3 w-3 shrink-0" />
                        <span>Chunk {ref.chunk_id.slice(0, 8)}… • Page {ref.page_number}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400 mb-4">
                <BookOpen className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-semibold text-slate-100">Generate your first lesson</h3>
              <p className="mt-2 max-w-md text-sm text-slate-400">
                Choose your language, difficulty, and preference, then click Generate Lesson.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
