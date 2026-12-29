import { useState } from 'react';
import { LoaderCircle, WandSparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { TOPICS } from '@/data/topics';
import { currentPassage } from '@/lib/studyActions';
import { useNoteStore, useSourceStore } from '@/stores/notebookStore';

interface GenerateBarProps {
  notebookId: string;
  /** What the button makes, such as "flashcards". */
  makes: string;
  create: (notebookId: string, text: string) => Promise<string | null>;
}

/** Makes study material from a topic, the open page, or the notes in a notebook. */
export function GenerateBar({ notebookId, makes, create }: GenerateBarProps) {
  const navigate = useNavigate();
  const sources = useSourceStore((state) => state.sources);
  const notes = useNoteStore((state) => state.notes).filter((note) => note.notebookId === notebookId);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const passage = currentPassage();
  const page = passage?.notebookId === notebookId ? passage : null;
  const suggestions = TOPICS.filter((item) => sources.some((source) => source.id === item.sourceId && source.notebookId === notebookId));

  const run = async (text: string) => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try {
      const to = await create(notebookId, text);
      setTopic('');
      if (to) navigate(to);
    } finally {
      setBusy(false);
    }
  };
  const chip = 'h-9 rounded-lg bg-white px-3 text-sm font-semibold transition hover:bg-lime active:scale-95 disabled:opacity-50';

  return (
    <section aria-label={`Make ${makes}`} className="rounded-2xl bg-cobalt-soft p-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(topic);
        }}
        className="flex flex-wrap gap-2"
      >
        <input aria-label={`Topic or text for ${makes}`} value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Type a topic, or paste some text" className="h-11 min-w-52 flex-1 rounded-xl bg-white px-4 outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
        <Button type="submit" size="lg" disabled={busy || !topic.trim()}>{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />} Make {makes}</Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {page && <button type="button" disabled={busy} className={chip} onClick={() => void run(page.text)}>From page {page.page}</button>}
        {notes.length > 0 && <button type="button" disabled={busy} className={chip} onClick={() => void run(notes.map((note) => note.content).join('\n\n'))}>From my notes</button>}
        {suggestions.map((item) => <button key={item.id} type="button" disabled={busy} className={chip} onClick={() => void run(item.title)}>{item.title}</button>)}
      </div>
    </section>
  );
}
