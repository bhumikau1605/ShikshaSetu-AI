import { useState } from 'react';
import { motion } from 'framer-motion';
import { Layers, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { DeckEditor } from '@/components/cards/DeckEditor';
import { StudySession } from '@/components/cards/StudySession';
import { GenerateBar } from '@/components/study/GenerateBar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { deleteDeck } from '@/lib/library';
import { spring } from '@/lib/motion';
import { isDue, isMastered } from '@/lib/revision';
import { createFlashcards } from '@/lib/studyActions';
import { useCardStore, useDeckStore } from '@/stores/collections';
import { newId } from '@/stores/createCollection';
import { useNotebookStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';
import type { Card } from '@/types';

/** Every deck, or the decks of one notebook when it opens inside a workspace. */
export function FlashcardsPage() {
  const { id: notebookId } = useParams();
  const [params, setParams] = useSearchParams();
  const decks = useDeckStore((state) => state.items).filter((deck) => !notebookId || deck.notebookId === notebookId);
  const addDeck = useDeckStore((state) => state.add);
  const cards = useCardStore((state) => state.items);
  const notebooks = useNotebookStore((state) => state.notebooks);
  const confirm = useUIStore((state) => state.confirm);
  const [editing, setEditing] = useState<string | null>(null);
  const [session, setSession] = useState<{ title: string; notebookId: string; cards: Card[] } | null>(null);

  const cardsIn = (deckId: string) => cards.filter((card) => card.deckId === deckId);
  const due = decks.flatMap((deck) => cardsIn(deck.id)).filter(isDue);
  const linked = decks.find((deck) => deck.id === params.get('deck'));
  const editingDeck = decks.find((deck) => deck.id === editing);

  if (session) return <StudySession {...session} onClose={() => setSession(null)} />;
  if (linked && cardsIn(linked.id).length > 0) {
    return <StudySession title={linked.title} notebookId={linked.notebookId} cards={cardsIn(linked.id)} onClose={() => setParams({}, { replace: true })} />;
  }

  const create = () => {
    const target = notebookId ?? notebooks[0]?.id;
    if (!target) return;
    const id = newId('deck');
    addDeck({ id, notebookId: target, title: 'New deck', tags: [], createdAt: new Date().toISOString() });
    setEditing(id);
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-7 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={notebookId ? 'text-4xl' : 'text-[clamp(40px,5vw,64px)] leading-none'}>Flashcards</h1>
          <p className="mt-2 text-ink-soft">{due.length ? `${due.length} ${due.length === 1 ? 'card is' : 'cards are'} due for revision.` : 'Nothing is due right now.'}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="lg" onClick={create}><Plus className="h-4 w-4" /> New deck</Button>
          {due.length > 0 && <Button size="lg" onClick={() => setSession({ title: 'Due today', notebookId: decks.find((deck) => deck.id === due[0].deckId)!.notebookId, cards: due })}><Play className="h-4 w-4 fill-current" /> Revise {due.length}</Button>}
        </div>
      </div>
      {notebookId && <div className="mb-8"><GenerateBar notebookId={notebookId} makes="flashcards" create={createFlashcards} /></div>}

      {decks.length === 0 ? (
        <EmptyState icon={Layers} title="No decks yet">{notebookId ? 'Make cards from a topic above, or select text while you read.' : 'Open a notebook to make cards from what you are reading.'}</EmptyState>
      ) : (
        <ul>
          {decks.map((deck, i) => {
            const own = cardsIn(deck.id);
            const waiting = own.filter(isDue).length;
            const mastered = own.filter(isMastered).length;
            return (
              <motion.li key={deck.id} layout initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i * 0.05, 0.3) }} className="group flex items-center gap-5 border-b border-border py-5">
                <button type="button" disabled={!own.length} aria-label={`Study ${deck.title}`} onClick={() => setSession({ title: deck.title, notebookId: deck.notebookId, cards: own })} className="relative h-[74px] w-[92px] shrink-0 disabled:opacity-40">
                  <span className="absolute inset-0 rounded-xl bg-apricot transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-6" />
                  <span className="absolute inset-0 rounded-xl bg-lime transition-transform duration-300 group-hover:-translate-x-1 group-hover:-rotate-3" />
                  <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-cobalt font-serif text-3xl text-white">{own.length}</span>
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-2xl">{deck.title}</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {waiting ? `${waiting} due` : 'Up to date'}, {mastered} mastered
                    {!notebookId && `, ${notebooks.find((item) => item.id === deck.notebookId)?.title ?? 'Notebook'}`}
                    {deck.isSample && ', sample'}
                    {deck.tags.filter((tag) => tag !== 'sample').map((tag) => `, ${tag}`)}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Edit ${deck.title}`} title="Edit cards" onClick={() => setEditing(deck.id)}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Delete ${deck.title}`} title="Delete" onClick={() => confirm({ title: `Delete “${deck.title}”?`, description: `Its ${own.length} cards and their revision history will be removed.`, action: 'Delete deck', onConfirm: () => deleteDeck(deck.id) })}><Trash2 className="h-4 w-4" /></Button>
              </motion.li>
            );
          })}
        </ul>
      )}
      {editingDeck && <DeckEditor deck={editingDeck} onClose={() => setEditing(null)} />}
    </div>
  );
}
