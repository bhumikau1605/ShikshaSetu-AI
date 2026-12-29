import { memo } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, MessageSquareText, StickyNote } from 'lucide-react';
import { Page } from 'react-pdf';
import { fillFor } from '@/components/reader/annotationStyles';
import type { Annotation, PageRect } from '@/types';

interface ReaderPageProps {
  number: number;
  width: number;
  height: number;
  visible: boolean;
  annotations: Annotation[];
  /** Paragraph being read aloud. */
  spoken?: PageRect;
  /** Search result to point at. */
  found?: PageRect;
  activeId?: string;
  onOpen: (annotation: Annotation) => void;
}

const box = (rect: PageRect, pad = 0) => ({
  left: `calc(${rect.x * 100}% - ${pad}px)`,
  top: `calc(${rect.y * 100}% - ${pad}px)`,
  width: `calc(${rect.w * 100}% + ${pad * 2}px)`,
  height: `calc(${rect.h * 100}% + ${pad * 2}px)`,
});

export const ReaderPage = memo(function ReaderPage({ number, width, height, visible, annotations, spoken, found, activeId, onOpen }: ReaderPageProps) {
  const isMarked = annotations.some((item) => item.kind === 'bookmark');
  return (
    <div data-page={number} className="relative mx-auto mb-6 bg-white shadow-lift" style={{ width, height }}>
      {visible ? (
        <Page
          pageNumber={number}
          width={width}
          renderTextLayer
          renderAnnotationLayer={false}
          loading={<div style={{ width, height }} />}
          error={<p className="p-8 text-sm text-red-700">This page could not be drawn.</p>}
        />
      ) : (
        <p className="flex h-full items-center justify-center text-slate-400">Page {number}</p>
      )}

      {/* The whole layer multiplies, so marked text stays fully dark. */}
      <div className="pointer-events-none absolute inset-0 z-[3] mix-blend-multiply">
        {spoken && (
          <motion.div layoutId="spoken" transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }} className="absolute rounded-lg bg-[#d5deff]" style={box(spoken, 8)} />
        )}
        {found && (
          <motion.div initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} className="absolute rounded-lg ring-[3px] ring-[#e98a52]" style={box(found, 6)} />
        )}
        {annotations.map((item) =>
          item.kind === 'highlight' || item.kind === 'comment' || item.kind === 'underline' ? (
            item.rects.map((rect, i) => (
              <motion.div
                key={`${item.id}-${i}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.28, delay: i * 0.12, ease: 'easeOut' }}
                className="absolute origin-left"
                style={
                  item.kind === 'underline'
                    ? { ...box(rect), borderBottom: `3px solid ${fillFor(item.color)}` }
                    : { ...box(rect, 1), background: fillFor(item.color), borderRadius: 3, opacity: activeId === item.id ? 1 : 0.8 }
                }
              />
            ))
          ) : null
        )}
      </div>

      <div className="pointer-events-none absolute inset-0 z-[4]">
        {annotations.map((item) => {
          const rect = item.rects[0];
          if (!rect || (item.kind !== 'sticky' && item.kind !== 'comment')) return null;
          const Icon = item.kind === 'sticky' ? StickyNote : MessageSquareText;
          return (
            <motion.button
              key={item.id}
              type="button"
              aria-label={`Open ${item.kind === 'sticky' ? 'sticky note' : 'comment'}: ${item.comment || 'empty'}`}
              title={item.comment}
              initial={{ scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              whileHover={{ scale: 1.15 }}
              onClick={() => onOpen(item)}
              className="pointer-events-auto absolute flex h-8 w-8 items-center justify-center rounded-lg shadow-lift"
              style={{
                background: fillFor(item.color),
                top: `calc(${rect.y * 100}% - 4px)`,
                left: item.kind === 'sticky' ? `${rect.x * 100}%` : `min(calc(${(rect.x + rect.w) * 100}% + 6px), calc(100% - 36px))`,
              }}
            >
              <Icon className="h-4 w-4" />
            </motion.button>
          );
        })}
        {isMarked && (
          <motion.span initial={{ y: -40 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} className="absolute -top-1 right-6 text-cobalt">
            <Bookmark className="h-9 w-9 fill-current" />
          </motion.span>
        )}
      </div>
    </div>
  );
});
