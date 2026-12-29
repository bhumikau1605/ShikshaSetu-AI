import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpenCheck, Ellipsis, Languages, Layers, Lightbulb, ListChecks, MessageCircleQuestion, MessageSquareText, NotebookPen, ScrollText,
  Sparkles, Underline, Volume2, Workflow, type LucideIcon,
} from 'lucide-react';
import { ANNOTATION_COLORS } from '@/components/reader/annotationStyles';
import { ActionMenu } from '@/components/ui/menu';
import { spring } from '@/lib/motion';
import type { AnnotationColor } from '@/types';

export type SelectionAction =
  | 'explain' | 'translate' | 'note' | 'listen' | 'simplify' | 'summarise' | 'example' | 'underline' | 'comment'
  | 'visualise' | 'flashcards' | 'quiz' | 'ask';

interface SelectionToolbarProps {
  /** Where the selection sits inside the reader, in pixels. */
  anchor: { left: number; top: number; bottom: number; width: number };
  areaWidth: number;
  /** Pinned to the bottom on small screens, clear of the phone's own copy menu. */
  docked: boolean;
  onAction: (action: SelectionAction) => void;
  onHighlight: (color: AnnotationColor) => void;
}

const MAIN: [SelectionAction, string, LucideIcon][] = [
  ['translate', 'Translate', Languages],
  ['explain', 'Explain', Sparkles],
  ['note', 'Note', NotebookPen],
  ['listen', 'Listen', Volume2],
];
const MORE: [SelectionAction, string, LucideIcon][] = [
  ['simplify', 'Simplify', Lightbulb],
  ['summarise', 'Summarise', ScrollText],
  ['example', 'Give an example', BookOpenCheck],
  ['ask', 'Ask a question', MessageCircleQuestion],
  ['visualise', 'Create a diagram', Workflow],
  ['flashcards', 'Create flashcards', Layers],
  ['quiz', 'Create a quiz', ListChecks],
  ['underline', 'Underline', Underline],
  ['comment', 'Add a comment', MessageSquareText],
];

export function SelectionToolbar({ anchor, areaWidth, docked, onAction, onHighlight }: SelectionToolbarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 430, h: 52 });
  useLayoutEffect(() => {
    if (ref.current) setSize({ w: ref.current.offsetWidth, h: ref.current.offsetHeight });
  }, []);

  const above = anchor.top > size.h + 20;
  const left = Math.max(8, Math.min(areaWidth - size.w - 8, anchor.left + anchor.width / 2 - size.w / 2));
  const top = above ? anchor.top - size.h - 12 : anchor.bottom + 12;
  const button = 'flex h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition hover:bg-white/15 active:scale-95';

  return (
    <motion.div
      ref={ref}
      role="toolbar"
      aria-label="Actions for the selected text"
      // Keeps the text selected while a button is pressed.
      onPointerDown={(event) => event.preventDefault()}
      initial={{ opacity: 0, scale: 0.85, y: docked ? 30 : above ? 14 : -14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...spring, stiffness: 520, damping: 28 }}
      style={docked ? undefined : { left, top, transformOrigin: above ? 'bottom' : 'top' }}
      className={
        docked
          ? 'fixed inset-x-2 bottom-3 z-40 flex flex-wrap items-center justify-center rounded-2xl bg-ink p-1 text-white shadow-panel'
          : 'absolute z-30 flex items-center rounded-2xl bg-ink p-1 text-white shadow-panel'
      }
    >
      {MAIN.map(([action, label, Icon]) => (
        <button key={action} type="button" onClick={() => onAction(action)} className={button}>
          <Icon className="h-4 w-4" /> {label}
        </button>
      ))}
      <span className="mx-1 h-6 w-px bg-white/20" />
      {ANNOTATION_COLORS.map((color) => (
        <button key={color.value} type="button" aria-label={`Highlight in ${color.label.toLowerCase()}`} title={`Highlight in ${color.label.toLowerCase()}`} onClick={() => onHighlight(color.value)} className="group flex h-11 w-9 items-center justify-center">
          <span className="h-5 w-5 rounded-full transition-transform group-hover:scale-125" style={{ background: color.fill }} />
        </button>
      ))}
      <ActionMenu
        side={docked ? 'top' : 'bottom'}
        trigger={<button type="button" aria-label="More actions" className={button}><Ellipsis className="h-5 w-5" /></button>}
        actions={MORE.map(([action, label, icon]) => ({ label, icon, onSelect: () => onAction(action) }))}
      />
    </motion.div>
  );
}
