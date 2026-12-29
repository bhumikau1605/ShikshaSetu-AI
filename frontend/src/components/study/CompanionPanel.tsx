import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, BookOpen, Copy, NotebookPen, Trash2, Volume2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BasisTag } from '@/components/ui/basis-tag';
import { Markdown } from '@/components/ui/markdown';
import { Segmented } from '@/components/ui/segmented';
import { settle, spring } from '@/lib/motion';
import { askCompanion, copyText, createDiagram, createFlashcards, createQuiz, readPassage, saveNote } from '@/lib/studyActions';
import type { StudyAction } from '@/services/ai';
import { useMessageStore } from '@/stores/collections';
import { useSourceStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useStudyStore } from '@/stores/studyStore';
import type { Difficulty, Message } from '@/types';

export const LEVELS: { value: Difficulty; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const plain = (markdown: string) => markdown.replace(/```[\s\S]*?```/g, '').replace(/[*_`#>]/g, '').replace(/^- /gm, '');

function Answer({ message, notebookId, onAsk }: { message: Message; notebookId: string; onAsk: (question: string) => void }) {
  const navigate = useNavigate();
  const sources = useSourceStore((state) => state.sources);
  const updateMessage = useMessageStore((state) => state.update);
  const updateSettings = useSettingsStore((state) => state.update);
  const jumpTo = useStudyStore((state) => state.jumpTo);
  const text = (message.levels && message.level && message.levels[message.level]) || message.content;
  const iconButton = 'flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-paper-soft hover:text-ink active:scale-90';

  return (
    <div>
      {message.levels && (
        <Segmented
          label="Explanation level"
          value={message.level ?? 'intermediate'}
          options={LEVELS}
          onChange={(level) => {
            updateMessage(message.id, { level });
            updateSettings({ explanationLevel: level });
          }}
          className="mb-4"
        />
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={message.level ?? 'only'} initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={settle} className="text-[15px] leading-relaxed text-ink-soft">
          <Markdown>{text}</Markdown>
        </motion.div>
      </AnimatePresence>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {message.citations?.map((citation) => {
          const source = sources.find((item) => item.id === citation.sourceId);
          return source ? (
            <button
              key={`${citation.sourceId}-${citation.page}`}
              type="button"
              onClick={() => {
                jumpTo(citation.sourceId, citation.page);
                navigate(`/notebooks/${notebookId}/sources/${citation.sourceId}`);
              }}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-cobalt-soft px-2.5 text-[13px] font-semibold text-cobalt-deep transition hover:bg-cobalt hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5" /> Page {citation.page}
            </button>
          ) : null;
        })}
        {message.basis && <BasisTag basis={message.basis} />}
      </div>
      {message.basis !== 'none' && (
        <div className="-ml-2 mt-1 flex">
          <button type="button" aria-label="Save answer as a note" title="Save as note" className={iconButton} onClick={() => saveNote(notebookId, plain(text), { origin: 'companion', sourceId: message.citations?.[0]?.sourceId, page: message.citations?.[0]?.page })}>
            <NotebookPen className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Read answer aloud" title="Listen" className={iconButton} onClick={() => readPassage(plain(text), 'Companion answer')}><Volume2 className="h-4 w-4" /></button>
          <button type="button" aria-label="Copy answer" title="Copy" className={iconButton} onClick={() => void copyText(plain(text))}><Copy className="h-4 w-4" /></button>
        </div>
      )}
      {!!message.followUps?.length && (
        <div className="mt-2 border-t border-border">
          {message.followUps.map((question) => (
            <button key={question} type="button" onClick={() => onAsk(question)} className="block w-full border-b border-border py-2.5 text-left text-sm font-medium text-cobalt transition-[padding] hover:pl-1.5">
              {question}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ACTIONS: { action: StudyAction; label: string }[] = [
  { action: 'explain', label: 'Explain' },
  { action: 'simplify', label: 'Simplify' },
  { action: 'summarise', label: 'Summarise' },
  { action: 'example', label: 'Example' },
];

export function CompanionPanel({ notebookId }: { notebookId: string }) {
  const navigate = useNavigate();
  const all = useMessageStore((state) => state.items);
  const removeMessages = useMessageStore((state) => state.remove);
  const selection = useStudyStore((state) => state.selection);
  const openPage = useStudyStore((state) => state.openPage);
  const setSelection = useStudyStore((state) => state.setSelection);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const messages = all.filter((message) => message.notebookId === notebookId);
  const passage = [selection, openPage].find((item) => item?.notebookId === notebookId) ?? null;
  const isSelection = passage !== null && passage === selection;

  useEffect(() => {
    // Bring the latest question to the top, so a long answer is read from its start.
    const list = listRef.current;
    const question = [...(list?.querySelectorAll<HTMLElement>('[data-question]') ?? [])].pop();
    if (list && question) list.scrollTo({ top: question.offsetTop - list.offsetTop - 20, behavior: 'smooth' });
  }, [messages.length, busy]);

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };
  const ask = (value: string) => {
    if (!value.trim()) return;
    setQuestion('');
    void run(() => askCompanion(notebookId, 'ask', value));
  };
  const make = (create: (id: string, text: string) => Promise<string | null>) =>
    void run(async () => {
      const to = passage && (await create(notebookId, passage.text));
      if (to) navigate(to);
    });
  const chip = 'h-9 rounded-lg bg-white px-3 text-[13px] font-semibold text-ink shadow-[0_0_0_1px_var(--color-border)] transition hover:bg-lime active:scale-95 disabled:opacity-50';

  return (
    <div className="flex h-full flex-col">
      <div ref={listRef} aria-live="polite" className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
        {messages.length === 0 && !busy && (
          <div>
            <p className="font-serif text-2xl leading-snug">What would you like to understand?</p>
            <p className="mt-2 text-sm text-slate-500">Select a passage and choose an action below, or ask a question. Answers here are prepared samples until a real AI service is connected.</p>
          </div>
        )}
        {messages.map((message) => (
          <motion.div key={message.id} data-question={message.role === 'user' ? '' : undefined} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
            {message.role === 'user' ? (
              <p className="border-l-[3px] border-cobalt pl-3 font-serif text-lg leading-snug">{message.content}</p>
            ) : (
              <Answer message={message} notebookId={notebookId} onAsk={ask} />
            )}
          </motion.div>
        ))}
        {busy && (
          <div role="status" aria-label="Working" className="flex gap-1.5 py-1">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} animate={{ y: [0, -7, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.12 }} className="h-2.5 w-2.5 rounded-full bg-cobalt" />
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border bg-paper p-4">
        {passage && (
          <div className="mb-3">
            <div className="mb-2 flex items-start gap-2 text-[13px] text-slate-500">
              <p className="line-clamp-2 min-w-0 flex-1">{isSelection ? `“${passage.text}”` : `Using page ${passage.page}, the page you have open`}</p>
              {isSelection && <button type="button" aria-label="Clear selected text" onClick={() => setSelection(null)} className="rounded p-1 hover:bg-paper-soft"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ACTIONS.map(({ action, label }) => (
                <button key={action} type="button" disabled={busy} className={chip} onClick={() => void run(() => askCompanion(notebookId, action))}>{label}</button>
              ))}
              <button type="button" disabled={busy} className={chip} onClick={() => make(createFlashcards)}>Flashcards</button>
              <button type="button" disabled={busy} className={chip} onClick={() => make(createQuiz)}>Quiz</button>
              <button type="button" disabled={busy} className={chip} onClick={() => make(createDiagram)}>Diagram</button>
            </div>
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
          className="flex items-end gap-2 rounded-xl bg-white p-1.5 shadow-[0_0_0_1px_var(--color-border)] focus-within:shadow-[0_0_0_2px_var(--color-cobalt)]"
        >
          <textarea
            aria-label="Ask about this notebook"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                ask(question);
              }
            }}
            rows={question.length > 40 ? 3 : 1}
            placeholder="Ask a question"
            className="min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-[15px] outline-none"
          />
          {messages.length > 0 && !question && (
            <button type="button" aria-label="Clear this conversation" title="Clear conversation" onClick={() => removeMessages(...messages.map((message) => message.id))} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-paper-soft hover:text-red-700">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button type="submit" aria-label="Ask" disabled={busy || !question.trim()} className="flex h-10 w-10 items-center justify-center rounded-lg bg-cobalt text-white transition hover:bg-cobalt-deep active:scale-90 disabled:opacity-40">
            <ArrowUp className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
