import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, Highlighter, MessageSquareText, Search, StickyNote, Trash2, Underline, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { fillFor } from '@/components/reader/annotationStyles';
import { spring } from '@/lib/motion';
import { searchPdf } from '@/lib/pdfText';
import { useAnnotationStore } from '@/stores/collections';
import type { Annotation, PageRect } from '@/types';

interface ReaderDrawerProps {
  view: 'search' | 'annotations';
  pdf: PDFDocumentProxy | null;
  annotations: Annotation[];
  onGo: (page: number, rect?: PageRect) => void;
  onClose: () => void;
}

const ICONS = { highlight: Highlighter, underline: Underline, comment: MessageSquareText, sticky: StickyNote, bookmark: Bookmark };

function SearchResults({ pdf, onGo }: Pick<ReaderDrawerProps, 'pdf' | 'onGo'>) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchPdf>> | null>(null);

  useEffect(() => {
    if (!pdf || query.trim().length < 2) {
      setResults(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchPdf(pdf, query).then((next) => active && setResults(next)).catch(() => active && setResults([]));
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pdf, query]);

  return (
    <>
      <label className="m-4 flex h-11 items-center gap-2 rounded-xl bg-paper px-3 focus-within:ring-2 focus-within:ring-cobalt">
        <Search className="h-4 w-4 text-slate-400" />
        <input autoFocus aria-label="Search in this document" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find in this document" className="w-full bg-transparent outline-none" />
      </label>
      <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {results?.length === 0 && <p className="px-3 text-sm text-slate-500">No match. Scanned pages have no text to search.</p>}
        {results?.map((result, i) => (
          <button key={i} type="button" onClick={() => onGo(result.page, result.rect)} className="block w-full rounded-lg px-3 py-2.5 text-left transition hover:bg-cobalt-soft">
            <span className="block text-sm font-semibold">Page {result.page}</span>
            <span className="text-sm text-ink-soft">{result.preview}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function ReaderDrawer({ view, pdf, annotations, onGo, onClose }: ReaderDrawerProps) {
  const remove = useAnnotationStore((state) => state.remove);
  const sorted = [...annotations].sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0));
  return (
    <motion.aside
      initial={{ x: 320 }}
      animate={{ x: 0 }}
      exit={{ x: 340 }}
      transition={spring}
      aria-label={view === 'search' ? 'Search' : 'Annotations'}
      className="absolute inset-y-0 right-0 z-30 flex w-[min(300px,100%)] flex-col bg-white shadow-panel"
    >
      <div className="flex items-center justify-between pl-5 pr-3 pt-3">
        <h2 className="text-xl">{view === 'search' ? 'Search' : 'Annotations'}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-lg transition hover:bg-paper-soft"><X className="h-4 w-4" /></button>
      </div>
      {view === 'search' ? (
        <SearchResults pdf={pdf} onGo={onGo} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {sorted.length === 0 && <p className="px-2 text-sm text-slate-500">Select text to highlight it, or place a sticky note. Everything you add is listed here.</p>}
          {sorted.map((item) => {
            const Icon = ICONS[item.kind];
            return (
              <div key={item.id} className="group flex items-start gap-1 rounded-lg transition hover:bg-paper">
                <button type="button" onClick={() => onGo(item.page, item.rects[0])} className="flex min-w-0 flex-1 gap-3 p-2.5 text-left">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ background: fillFor(item.color) }}><Icon className="h-3.5 w-3.5" /></span>
                  <span className="min-w-0">
                    <span className="block text-xs text-slate-500">Page {item.page}</span>
                    <span className="line-clamp-3 text-sm">{item.comment || item.text || 'Bookmark'}</span>
                  </span>
                </button>
                <button type="button" aria-label="Delete annotation" onClick={() => remove(item.id)} className="m-1.5 rounded-md p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
              </div>
            );
          })}
        </div>
      )}
    </motion.aside>
  );
}
