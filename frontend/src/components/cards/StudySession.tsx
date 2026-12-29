import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { spring } from '@/lib/motion';
import { reviewed, waitLabel } from '@/lib/revision';
import { readPassage } from '@/lib/studyActions';
import { cn } from '@/lib/utils';
import { useActivityStore } from '@/stores/activityStore';
import { useCardStore } from '@/stores/collections';
import type { Card } from '@/types';

const SWIPE = 110;

interface FlashcardProps {
  card: Card;
  flipped: boolean;
  onFlip: () => void;
  onRate: (known: boolean) => void;
}

function Flashcard({ card, flipped, onFlip, onRate }: FlashcardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-14, 14]);
  const knownOpacity = useTransform(x, [20, SWIPE], [0, 1]);
  const missedOpacity = useTransform(x, [-SWIPE, -20], [1, 0]);
  const dragged = useRef(false);
  const face = 'absolute inset-0 flex items-center justify-center overflow-y-auto rounded-3xl p-8 text-center shadow-[0_30px_50px_-30px_rgba(23,25,31,0.5)] [backface-visibility:hidden]';

  return (
    <motion.div
      drag={flipped ? 'x' : false}
      dragSnapToOrigin
      dragElastic={0.6}
      dragConstraints={{ left: 0, right: 0 }}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) > SWIPE) onRate(info.offset.x > 0);
        setTimeout(() => (dragged.current = false));
      }}
      style={{ x, rotate }}
      className="h-full touch-pan-y [perspective:1600px]"
    >
      <motion.button
        type="button"
        aria-label={flipped ? `Answer: ${card.back}. Flip back` : `Question: ${card.front}. Show the answer`}
        onClick={() => !dragged.current && onFlip()}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
        className="relative block h-full w-full [transform-style:preserve-3d]"
      >
        <span className={cn(face, 'bg-white font-serif text-[clamp(24px,3.4vw,34px)] leading-snug')}>{card.front}</span>
        <span className={cn(face, 'bg-ink font-serif text-[clamp(21px,2.8vw,28px)] leading-snug text-white [transform:rotateY(180deg)]')}>{card.back}</span>
      </motion.button>
      <motion.span style={{ opacity: knownOpacity }} className="pointer-events-none absolute left-5 top-5 rounded-lg bg-lime px-3 py-1.5 font-semibold text-ink">I knew it</motion.span>
      <motion.span style={{ opacity: missedOpacity }} className="pointer-events-none absolute right-5 top-5 rounded-lg bg-[#f0a878] px-3 py-1.5 font-semibold text-ink">Needs revision</motion.span>
    </motion.div>
  );
}

interface StudySessionProps {
  title: string;
  notebookId: string;
  cards: Card[];
  onClose: () => void;
}

/** One card at a time: recall, flip, then say honestly whether you knew it. */
export function StudySession({ title, notebookId, cards, onClose }: StudySessionProps) {
  const updateCard = useCardStore((state) => state.update);
  const record = useActivityStore((state) => state.record);
  const [order, setOrder] = useState(() => cards.map((card) => card.id));
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [direction, setDirection] = useState(1);

  const all = useCardStore((state) => state.items);
  const byId = useMemo(() => new Map(all.map((card) => [card.id, card])), [all]);
  const card = byId.get(order[index]);
  const done = index >= order.length;
  const missed = order.filter((id) => results[id] === false);
  const known = order.filter((id) => results[id]).length;

  const move = (step: number) => {
    setDirection(step);
    setFlipped(false);
    setIndex((value) => Math.max(0, Math.min(order.length, value + step)));
  };
  const rate = (isKnown: boolean) => {
    if (!card) return;
    updateCard(card.id, reviewed(card, isKnown));
    record({ type: 'card_reviewed', notebookId, correct: isKnown ? 1 : 0, total: 1 });
    setResults((current) => ({ ...current, [card.id]: isKnown }));
    setDirection(isKnown ? 1 : -1);
    setFlipped(false);
    setIndex((value) => value + 1);
  };
  const restart = (ids: string[]) => {
    setOrder(ids);
    setResults({});
    setIndex(0);
    setFlipped(false);
  };

  const keys = useRef({ rate, move, flip: () => setFlipped((value) => !value), flipped, done });
  keys.current = { rate, move, flip: () => setFlipped((value) => !value), flipped, done };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(target.tagName) || target.isContentEditable || keys.current.done) return;
      if (event.key === ' ' || event.key === 'Enter') {
        if (target.tagName === 'BUTTON') return;
        event.preventDefault();
        keys.current.flip();
      } else if (event.key === 'ArrowLeft') keys.current.move(-1);
      else if (event.key === 'ArrowRight') keys.current.move(1);
      else if (keys.current.flipped && event.key === '1') keys.current.rate(false);
      else if (keys.current.flipped && event.key === '2') keys.current.rate(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (done) {
    const share = order.length ? known / order.length : 0;
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-5 py-14 text-center">
        <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} className="relative h-44 w-44">
          <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
            <circle cx="55" cy="55" r="48" fill="none" stroke="#f0a878" strokeWidth="9" />
            <motion.circle cx="55" cy="55" r="48" fill="none" stroke="#a5bd3c" strokeWidth="10" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 1, delay: 0.25, ease: [0.2, 0.8, 0.2, 1] }} />
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center"><span className="font-serif text-5xl">{known}</span><span className="text-sm text-slate-500">of {order.length} known</span></span>
        </motion.div>
        <h2 className="mt-7 text-4xl">{missed.length === 0 ? 'You knew them all' : share >= 0.6 ? 'Good recall' : 'Worth another round'}</h2>
        <p className="mt-2 text-ink-soft">{missed.length ? 'The cards you missed stay due today. The rest come back later.' : 'These cards now wait longer before they come back.'}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          {missed.length > 0 && <Button onClick={() => restart(missed)}><RotateCcw className="h-4 w-4" /> Review {missed.length} missed</Button>}
          <Button variant="outline" onClick={() => restart(order)}>Study all again</Button>
          <Button variant="ghost" onClick={onClose}>Finish</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full min-h-[560px] max-w-3xl flex-col px-5 py-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" onClick={onClose}><ArrowLeft className="h-4 w-4" /> Decks</Button>
        <p className="min-w-0 flex-1 truncate text-center font-serif text-xl">{title}</p>
        <Button variant="ghost" size="icon" aria-label="Read card aloud" title="Listen" onClick={() => card && readPassage(flipped ? card.back : card.front, 'Flashcard')}><Volume2 className="h-[18px] w-[18px]" /></Button>
        <Button variant="ghost" size="icon" aria-label="Shuffle the cards" title="Shuffle" onClick={() => restart([...order].sort(() => Math.random() - 0.5))}><Shuffle className="h-[18px] w-[18px]" /></Button>
      </div>
      <div className="mt-4 flex gap-1.5" role="progressbar" aria-label="Cards done" aria-valuemin={0} aria-valuemax={order.length} aria-valuenow={index}>
        {order.map((id, i) => (
          <span key={id} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', results[id] === true ? 'bg-[#a5bd3c]' : results[id] === false ? 'bg-[#f0a878]' : i === index ? 'bg-cobalt' : 'bg-slate-200')} />
        ))}
      </div>

      <div className="relative my-6 max-h-[440px] min-h-[300px] flex-1">
        <AnimatePresence mode="popLayout" custom={direction} initial={false}>
          {card && (
            <motion.div
              key={`${card.id}-${index}`}
              custom={direction}
              variants={{
                enter: { opacity: 0, scale: 0.92, y: 26 },
                centre: { opacity: 1, scale: 1, y: 0, x: 0, rotate: 0 },
                leave: (way: number) => ({ opacity: 0, x: way * 420, rotate: way * 14, transition: { duration: 0.28 } }),
              }}
              initial="enter"
              animate="centre"
              exit="leave"
              transition={spring}
              className="absolute inset-0"
            >
              <Flashcard card={card} flipped={flipped} onFlip={() => setFlipped((value) => !value)} onRate={rate} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous card" disabled={index === 0} onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></Button>
        {flipped && card ? (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="flex gap-2">
            <button type="button" onClick={() => rate(false)} className="h-14 rounded-xl bg-[#f0a878] px-5 font-semibold transition hover:brightness-95 active:scale-95">Needs revision</button>
            <button type="button" onClick={() => rate(true)} title={`Comes back ${waitLabel(Math.min(card.step + 1, 5))}`} className="h-14 rounded-xl bg-lime px-7 font-semibold transition hover:brightness-95 active:scale-95">I knew it</button>
          </motion.div>
        ) : (
          <button type="button" onClick={() => setFlipped(true)} className="h-14 rounded-xl bg-cobalt px-8 font-semibold text-white transition hover:bg-cobalt-deep active:scale-95">Show the answer</button>
        )}
        <Button variant="ghost" size="icon" aria-label="Skip card" onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></Button>
      </div>
      <p className="mt-3 hidden text-center text-sm text-slate-500 sm:block">{flipped ? 'Swipe the card, or press 1 or 2' : 'Say the answer to yourself first, then press Space'}</p>
    </div>
  );
}
