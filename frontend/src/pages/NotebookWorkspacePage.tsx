import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FilePlus2, LoaderCircle, MessageCircle, NotebookPen, Sparkles, Trash2, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SourceItem } from '@/components/notebooks/SourceItem';
import { UploadZone } from '@/components/notebooks/UploadZone';
import { mockApi } from '@/lib/mockData';
import { formatRelative } from '@/lib/utils';
import { useNotebookStore, useNoteStore, useSourceStore } from '@/stores/notebookStore';
import type { Difficulty, Message, Note } from '@/types';

type WorkspaceTab = 'overview' | 'notes';

export function NotebookWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const notebook = useNotebookStore((state) => state.notebooks.find((item) => item.id === id));
  const allSources = useSourceStore((state) => state.sources);
  const allNotes = useNoteStore((state) => state.notes);
  const sources = allSources.filter((source) => source.notebookId === id);
  const notes = allNotes.filter((note) => note.notebookId === id);
  const addNote = useNoteStore((state) => state.addNote);
  const updateNote = useNoteStore((state) => state.updateNote);
  const deleteNote = useNoteStore((state) => state.deleteNote);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [messages, setMessages] = useState<Message[]>([]);
  const [difficulty, setDifficulty] = useState<Difficulty>('intermediate');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [companionError, setCompanionError] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const activeRequestRef = useRef(0);

  useEffect(() => {
    activeRequestRef.current += 1;
    setMessages([]);
    setActiveTab('overview');
    setQuestion('');
    setAsking(false);
    setCompanionError(null);
  }, [id]);

  useEffect(() => {
    const state = location.state as { initialQuestion?: unknown } | null;
    if (typeof state?.initialQuestion === 'string') setQuestion(state.initialQuestion);
  }, [location.key, location.state]);

  if (!notebook) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Link to="/notebooks" className="inline-flex items-center gap-2 text-sm text-cobalt no-underline hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to notebooks
        </Link>
        <h1 className="mt-8 font-serif text-3xl text-ink">Notebook not found</h1>
        <p className="mt-2 text-sm text-ink-soft">It may have been removed from your library.</p>
      </div>
    );
  }

  const handleAsk = async (value: string) => {
    const prompt = value.trim();
    if (!prompt || asking) return;
    const createdAt = new Date().toISOString();
    const userMessage: Message = {
      id: `message-${Date.now()}`,
      role: 'user',
      content: prompt,
      createdAt,
    };
    setMessages((current) => [...current, userMessage]);
    setQuestion('');
    setAsking(true);
    setCompanionError(null);
    const requestId = ++activeRequestRef.current;
    try {
      const response = await mockApi.askAI(
        notebook.id,
        prompt,
        difficulty,
        sources.map((source) => source.id)
      );
      if (requestId === activeRequestRef.current) {
        setMessages((current) => [
          ...current,
          {
            id: `message-${Date.now()}-answer`,
            role: 'assistant',
            content: response.answer,
            citations: response.citations,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (error) {
      if (requestId === activeRequestRef.current) {
        setCompanionError(error instanceof Error ? error.message : 'The simulated response could not be created.');
      }
    } finally {
      if (requestId === activeRequestRef.current) setAsking(false);
    }
  };

  const handleNoteSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = noteTitle.trim();
    const content = noteContent.trim();
    if (!title || !content) return;
    const now = new Date().toISOString();
    if (editingNoteId) {
      updateNote(editingNoteId, { title, content, updatedAt: now });
    } else {
      addNote({
        id: `note-${Date.now()}`,
        notebookId: notebook.id,
        title,
        content,
        createdAt: now,
        updatedAt: now,
      });
    }
    setNoteTitle('');
    setNoteContent('');
    setEditingNoteId(null);
  };

  const beginEditingNote = (note: Note) => {
    setActiveTab('notes');
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
  };

  return (
    <div className="grid min-h-full grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_320px]">
      <aside className="border-b border-border bg-paper px-4 py-5 lg:border-b-0 lg:border-r">
        <Link to="/notebooks" className="mb-5 inline-flex items-center gap-2 text-xs text-slate-500 no-underline hover:text-cobalt">
          <ArrowLeft className="h-3.5 w-3.5" /> All notebooks
        </Link>
        <h2 className="mb-1 truncate font-serif text-lg text-ink">{notebook.title}</h2>
        <p className="mb-5 text-xs text-slate-500">{sources.length} sources · {notes.length} notes</p>

        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Sources</h3>
          <FilePlus2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
        </div>
        {sources.length > 0 ? (
          <div className="space-y-1">
            {sources.map((source) => <SourceItem key={source.id} source={source} />)}
          </div>
        ) : (
          <p className="rounded-lg bg-paper-soft p-3 text-xs leading-relaxed text-ink-soft">
            Add a PDF to ground your study sessions in your own material.
          </p>
        )}
        <div className="mt-4">
          <UploadZone notebookId={notebook.id} />
        </div>

        <Link
          to={`/notebooks/${notebook.id}/visual-lab`}
          className="mt-5 flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-ink no-underline transition hover:border-cobalt/30 hover:bg-paper-soft"
        >
          <WandSparkles className="h-4 w-4 text-cobalt" /> Open Visual Lab
        </Link>
      </aside>

      <main className="min-w-0 px-5 py-6 sm:px-8">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-cobalt">Notebook workspace</p>
            <h1 className="max-w-3xl font-serif text-3xl leading-tight text-ink sm:text-4xl">{notebook.title}</h1>
            {notebook.description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{notebook.description}</p>}
          </div>
          <Link
            to="/live-reading"
            className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs font-medium text-ink no-underline hover:bg-paper-soft"
          >
            <BookOpen className="h-4 w-4 text-cobalt" /> Live Reading
          </Link>
        </div>

        <div className="mb-6 flex items-center gap-1 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${activeTab === 'overview' ? 'border-cobalt text-cobalt' : 'border-transparent text-slate-500 hover:text-ink'}`}
          >
            Study overview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            aria-current={activeTab === 'notes' ? 'page' : undefined}
            className={`border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${activeTab === 'notes' ? 'border-cobalt text-cobalt' : 'border-transparent text-slate-500 hover:text-ink'}`}
          >
            Notes <span className="ml-1 text-xs text-slate-400">{notes.length}</span>
          </button>
        </div>

        {activeTab === 'overview' ? (
          <section aria-label="Study overview" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-white/70 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Material</p>
                <p className="mt-3 font-serif text-3xl text-ink">{sources.length}</p>
                <p className="mt-1 text-sm text-ink-soft">{sources.length === 1 ? 'source ready to study' : 'sources ready to study'}</p>
              </div>
              <div className="rounded-xl border border-border bg-cobalt-soft/70 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-cobalt">Your notes</p>
                <p className="mt-3 font-serif text-3xl text-ink">{notes.length}</p>
                <p className="mt-1 text-sm text-ink-soft">ideas captured in this notebook</p>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-white/70 p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-apricot-soft p-2 text-apricot"><Sparkles className="h-4 w-4" /></div>
                <div>
                  <h2 className="font-serif text-xl text-ink">A good place to begin</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
                    Ask the Companion to explain an idea, compare concepts, or help you review what is in this notebook.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Summarise the key ideas', 'What should I review first?', 'Make a connection between topics'].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleAsk(prompt)}
                    className="rounded-full border border-border bg-paper px-3 py-2 text-xs text-ink-soft transition hover:border-cobalt/40 hover:text-cobalt"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <NotebookPen className="h-4 w-4" />
              Mock workspace data stays in local state for this prototype.
            </div>
          </section>
        ) : (
          <section aria-label="Notebook notes" className="space-y-5">
            <form onSubmit={handleNoteSubmit} className="rounded-xl border border-border bg-white/70 p-5">
              <h2 className="mb-4 font-serif text-xl text-ink">{editingNoteId ? 'Edit note' : 'Capture a note'}</h2>
              <label className="mb-1.5 block text-xs font-medium text-ink-soft" htmlFor="note-title">Title</label>
              <input
                id="note-title"
                value={noteTitle}
                onChange={(event) => setNoteTitle(event.target.value)}
                placeholder="A useful idea to remember"
                className="mb-3 h-10 w-full rounded-md border border-border bg-paper px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              />
              <label className="mb-1.5 block text-xs font-medium text-ink-soft" htmlFor="note-content">Note</label>
              <textarea
                id="note-content"
                value={noteContent}
                onChange={(event) => setNoteContent(event.target.value)}
                placeholder="Write a short explanation, question, or connection..."
                rows={4}
                className="w-full resize-y rounded-md border border-border bg-paper px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              />
              <div className="mt-3 flex justify-end gap-2">
                {editingNoteId && (
                  <Button type="button" variant="ghost" onClick={() => { setEditingNoteId(null); setNoteTitle(''); setNoteContent(''); }}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" disabled={!noteTitle.trim() || !noteContent.trim()}>
                  {editingNoteId ? 'Save changes' : 'Save note'}
                </Button>
              </div>
            </form>

            {notes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-ink-soft">
                Your saved notes will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {notes.map((note) => (
                  <article key={note.id} className="rounded-xl border border-border bg-white/70 p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-serif text-lg text-ink">{note.title}</h3>
                        <p className="mt-1 text-xs text-slate-500">Edited {formatRelative(note.updatedAt)}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => beginEditingNote(note)} className="rounded-md px-2 py-1 text-xs text-cobalt hover:bg-cobalt-soft">
                          Edit
                        </button>
                        <button type="button" aria-label={`Delete ${note.title}`} onClick={() => deleteNote(note.id)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{note.content}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <aside className="flex min-h-[480px] min-w-0 flex-col border-t border-border bg-paper px-4 py-5 xl:min-h-0 xl:border-l xl:border-t-0">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-cobalt p-2 text-white"><MessageCircle className="h-4 w-4" /></div>
            <div>
              <h2 className="font-serif text-lg text-ink">AI Companion</h2>
              <p className="text-[11px] text-slate-500">Simulated · not a real AI service</p>
            </div>
          </div>
          <label className="sr-only" htmlFor="companion-difficulty">Explanation level</label>
          <select
            id="companion-difficulty"
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as Difficulty)}
            className="rounded-md border border-border bg-paper px-2 py-1.5 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
          >
            <option value="beginner">Simple</option>
            <option value="intermediate">Balanced</option>
            <option value="advanced">Detailed</option>
          </select>
        </div>

        <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto py-2">
          {messages.length === 0 && (
            <div className="rounded-xl border border-border bg-white/70 p-4">
              <p className="text-sm leading-relaxed text-ink-soft">
                I can help you explore <span className="font-medium text-ink">{notebook.title}</span>. Responses here are mock examples for the prototype.
              </p>
            </div>
          )}
          {messages.map((message) => (
            <div key={message.id} className={`rounded-xl p-3 text-sm leading-relaxed ${message.role === 'user' ? 'ml-5 bg-cobalt text-white' : 'mr-2 border border-border bg-white/80 text-ink-soft'}`}>
              <p className="whitespace-pre-wrap">{message.content}</p>
              {message.role === 'assistant' && message.citations && message.citations.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-2">
                  {message.citations.map((citation, index) => {
                    const source = sources.find((item) => item.id === citation.sourceId);
                    return source ? (
                      <Link
                        key={`${message.id}-${index}`}
                        to={`/notebooks/${notebook.id}/sources/${source.id}`}
                        className="rounded-full bg-cobalt-soft px-2 py-1 text-[10px] text-cobalt no-underline hover:underline"
                      >
                        {source.title} · p. {citation.page}
                      </Link>
                    ) : null;
                  })}
                </div>
              )}
            </div>
          ))}
          {asking && (
            <div className="mr-2 flex items-center gap-2 rounded-xl border border-border bg-white/80 p-3 text-xs text-slate-500">
              <LoaderCircle className="h-4 w-4 animate-spin text-cobalt" /> Preparing a simulated response…
            </div>
          )}
          {companionError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{companionError}</p>}
        </div>

        <form
          onSubmit={(event) => { event.preventDefault(); void handleAsk(question); }}
          className="mt-4 rounded-xl border border-border bg-white p-2"
        >
          <label htmlFor="companion-question" className="sr-only">Ask a question about this notebook</label>
          <textarea
            id="companion-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void handleAsk(question);
              }
            }}
            placeholder="Ask about your material…"
            rows={3}
            className="w-full resize-none border-0 bg-transparent px-2 py-1 text-sm text-ink placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center justify-between border-t border-border px-1 pt-2">
            <span className="text-[10px] text-slate-400">Enter to send · Shift+Enter for a new line</span>
            <Button type="submit" size="sm" disabled={!question.trim() || asking}>
              <Sparkles className="h-3.5 w-3.5" /> Ask
            </Button>
          </div>
        </form>
      </aside>
    </div>
  );
}
