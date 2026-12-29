import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useCardStore, useDeckStore } from '@/stores/collections';
import { newId } from '@/stores/createCollection';
import type { Deck } from '@/types';

export function DeckEditor({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const allCards = useCardStore((state) => state.items);
  const { add, update, remove } = useCardStore.getState();
  const updateDeck = useDeckStore((state) => state.update);
  const cards = allCards.filter((card) => card.deckId === deck.id);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');

  const addCard = (event: FormEvent) => {
    event.preventDefault();
    if (!front.trim() || !back.trim()) return;
    const now = new Date().toISOString();
    add({ id: newId('card'), deckId: deck.id, front: front.trim(), back: back.trim(), step: 0, dueAt: now, history: [], createdAt: now });
    setFront('');
    setBack('');
  };
  const field = 'min-h-11 w-full resize-y rounded-lg bg-paper px-3 py-2.5 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-cobalt';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>Edit deck</DialogTitle>
          <DialogDescription>Changes save as you type.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Deck name" defaultValue={deck.title} onChange={(event) => event.target.value.trim() && updateDeck(deck.id, { title: event.target.value.trim() })} />
          <Input label="Tags, separated by commas" defaultValue={deck.tags.join(', ')} onChange={(event) => updateDeck(deck.id, { tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean) })} />
        </div>
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          <AnimatePresence initial={false}>
            {cards.map((card) => (
              <motion.div key={card.id} layout exit={{ opacity: 0, x: 60 }} className="flex items-start gap-2 border-b border-border py-3">
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  <textarea aria-label="Front" rows={2} defaultValue={card.front} onChange={(event) => event.target.value.trim() && update(card.id, { front: event.target.value })} className={field} />
                  <textarea aria-label="Back" rows={2} defaultValue={card.back} onChange={(event) => event.target.value.trim() && update(card.id, { back: event.target.value })} className={field} />
                </div>
                <Button variant="ghost" size="icon" aria-label={`Delete card: ${card.front}`} onClick={() => remove(card.id)}><Trash2 className="h-4 w-4" /></Button>
              </motion.div>
            ))}
          </AnimatePresence>
          {cards.length === 0 && <p className="py-4 text-slate-500">No cards yet. Add the first one below.</p>}
        </div>
        <form onSubmit={addCard} className="grid gap-2 rounded-xl bg-cobalt-soft p-3 sm:grid-cols-[1fr_1fr_auto]">
          <input aria-label="New card question" value={front} onChange={(event) => setFront(event.target.value)} placeholder="Question" className="h-11 rounded-lg bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
          <input aria-label="New card answer" value={back} onChange={(event) => setBack(event.target.value)} placeholder="Answer" className="h-11 rounded-lg bg-white px-3 outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
          <Button type="submit" className="h-11" disabled={!front.trim() || !back.trim()}><Plus className="h-4 w-4" /> Add</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
