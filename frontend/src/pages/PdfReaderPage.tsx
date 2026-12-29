import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  Bookmark, ChevronLeft, ChevronRight, Download, FileText, Highlighter, LoaderCircle, Maximize, Minimize, Minus, MoveHorizontal, MoveVertical,
  Plus, Search, SlidersHorizontal, StickyNote, Volume2, type LucideIcon,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Document } from 'react-pdf';
import { setPdfWorker } from '@/lib/pdf';
import 'react-pdf/dist/Page/TextLayer.css';
import { useNavigate, useParams } from 'react-router-dom';
import { AnnotationEditor } from '@/components/reader/AnnotationEditor';
import { ReaderDrawer } from '@/components/reader/ReaderDrawer';
import { ReaderPage } from '@/components/reader/ReaderPage';
import { SelectionToolbar, type SelectionAction } from '@/components/reader/SelectionToolbar';
import { VoiceOptions } from '@/components/study/VoiceOptions';
import { Popover } from '@/components/ui/menu';
import { toast } from '@/components/ui/toaster';
import { EmptyState } from '@/components/ui/empty-state';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { LANGUAGES } from '@/lib/languages';
import { pageParagraphs } from '@/lib/pdfText';
import { askCompanion, createDiagram, createFlashcards, createQuiz, readPassage, saveNote } from '@/lib/studyActions';
import { cn } from '@/lib/utils';
import { languageName, translationService } from '@/services/translation';
import { useActivityStore } from '@/stores/activityStore';
import { useAnnotationStore } from '@/stores/collections';
import { newId } from '@/stores/createCollection';
import { useSourceStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSpeechStore } from '@/stores/speechStore';
import { useStudyStore } from '@/stores/studyStore';
import type { Annotation, AnnotationColor, PageRect } from '@/types';


setPdfWorker();

/** Pages drawn on each side of the current one. The rest keep their space but stay empty. */
const DRAW_AROUND = 2;
const MAX_PAGES_READ_ALOUD = 40;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

type Zoom = number | 'width' | 'page';
interface Picked {
  text: string;
  page: number;
  rects: PageRect[];
  anchor: { left: number; top: number; bottom: number; width: number };
}

/** Joins the browser's many small boxes into one per line. */
function lineRects(range: Range, pageBox: DOMRect): PageRect[] {
  const lines: { left: number; right: number; top: number; bottom: number }[] = [];
  for (const rect of range.getClientRects()) {
    if (rect.width < 2 || rect.height < 4 || rect.top >= pageBox.bottom || rect.bottom <= pageBox.top) continue;
    if (rect.width > pageBox.width * 0.98 && rect.height > pageBox.height * 0.5) continue;
    const line = lines.find((item) => Math.min(item.bottom, rect.bottom) - Math.max(item.top, rect.top) > rect.height * 0.5);
    if (line) {
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.top = Math.min(line.top, rect.top);
      line.bottom = Math.max(line.bottom, rect.bottom);
    } else lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
  }
  return lines.map((line) => ({
    x: (line.left - pageBox.left) / pageBox.width,
    y: (line.top - pageBox.top) / pageBox.height,
    w: (line.right - line.left) / pageBox.width,
    h: (line.bottom - line.top) / pageBox.height,
  }));
}

export function PdfReaderPage() {
  const { id: notebookId = '', sourceId = '' } = useParams();
  const navigate = useNavigate();
  const source = useSourceStore((state) => state.sources.find((item) => item.id === sourceId && item.notebookId === notebookId));
  const updateSource = useSourceStore((state) => state.updateSource);
  const record = useActivityStore((state) => state.record);
  const allAnnotations = useAnnotationStore((state) => state.items);
  const addAnnotation = useAnnotationStore((state) => state.add);
  const removeAnnotation = useAnnotationStore((state) => state.remove);
  const jump = useStudyStore((state) => state.jump);
  const speech = useSpeechStore();
  const { readingLanguage, readingSpeed, update: updateSettings } = useSettingsStore();
  const isSmall = !useMediaQuery('(min-width: 768px)');

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pointerDown = useRef(false);
  const restored = useRef(false);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageSize, setPageSize] = useState({ w: 595, h: 842 });
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState<Zoom>('width');
  const [page, setPage] = useState(source?.lastPage ?? 1);
  const [pageInput, setPageInput] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [drawer, setDrawer] = useState<'search' | 'annotations' | null>(null);
  const [placingNote, setPlacingNote] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [found, setFound] = useState<{ page: number; rect: PageRect } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const annotations = useMemo(() => allAnnotations.filter((item) => item.sourceId === sourceId), [allAnnotations, sourceId]);
  const annotationsByPage = useMemo(() => {
    const pages = new Map<number, Annotation[]>();
    for (const item of annotations) pages.set(item.page, [...(pages.get(item.page) ?? []), item]);
    return pages;
  }, [annotations]);

  const count = pdf?.numPages ?? 0;
  const padding = isSmall ? 16 : 48;
  const fitWidth = Math.min(1, Math.max(0.2, (area.w - padding) / (pageSize.w * 1.5))) * 1.5;
  const scale = zoom === 'width' ? fitWidth : zoom === 'page' ? Math.max(0.2, (area.h - 40) / pageSize.h) : zoom;
  const width = Math.round(pageSize.w * scale);
  const height = Math.round((pageSize.h / pageSize.w) * width);

  const goTo = useCallback((target: number, behavior: ScrollBehavior = 'smooth', rect?: PageRect) => {
    const container = scrollRef.current;
    const element = container?.querySelector<HTMLElement>(`[data-page="${target}"]`);
    if (!container || !element) return;
    const offset = rect ? element.offsetHeight * rect.y - container.clientHeight * 0.3 : -16;
    container.scrollTo({ top: element.offsetTop + offset, behavior });
    setPage(target);
  }, []);

  // Measure the space available for the page.
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => setArea({ w: container.clientWidth, h: container.clientHeight }));
    observer.observe(container);
    return () => observer.disconnect();
  }, [source?.fileUrl]);

  // Return to where the student stopped, once the pages have their final size.
  useEffect(() => {
    if (!pdf || !area.w || restored.current) return;
    restored.current = true;
    const pending = useStudyStore.getState().jump;
    const fresh = pending && pending.sourceId === sourceId && Date.now() - pending.at < 4000;
    const start = fresh ? pending.page : (source?.lastPage ?? 1);
    const target = Math.min(start, pdf.numPages);
    if (target < 2) return;
    // The pages can appear a moment after the document loads, so wait for the one we need.
    let tries = 0;
    const arrive = () => {
      if (scrollRef.current?.querySelector(`[data-page="${target}"]`)) goTo(target, 'auto');
      else if ((tries += 1) < 120) requestAnimationFrame(arrive);
    };
    requestAnimationFrame(arrive);
  }, [area.w, goTo, pdf, source?.lastPage, sourceId]);

  useEffect(() => {
    if (jump && jump.sourceId === sourceId && restored.current) goTo(jump.page);
  }, [goTo, jump, sourceId]);

  // Keep the same page in view when the zoom changes.
  const scaleBefore = useRef(scale);
  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (container && restored.current && scaleBefore.current !== scale) container.scrollTop *= scale / scaleBefore.current;
    scaleBefore.current = scale;
    setPicked(null);
  }, [scale]);

  const onScroll = () => {
    const container = scrollRef.current;
    if (!container) return;
    const middle = container.scrollTop + container.clientHeight * 0.4;
    const current = Math.max(1, Math.min(count, Math.floor((middle - 16) / (height + 24)) + 1));
    if (current !== page) setPage(current);
  };

  // A page counts as read after it has been open for a moment, not while scrolling past.
  useEffect(() => {
    if (!pdf) return;
    let active = true;
    useStudyStore.getState().setOpenPage(null);
    pageParagraphs(pdf, Math.min(page, pdf.numPages))
      .then((paragraphs) => {
        const text = paragraphs.map((item) => item.text).join('\n\n');
        if (active && text) useStudyStore.getState().setOpenPage({ text, notebookId, sourceId, page });
      })
      .catch(() => undefined);
    const timer = setTimeout(() => {
      record({ type: 'page_viewed', notebookId, sourceId, page });
      updateSource(sourceId, { lastPage: page });
    }, 3000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [notebookId, page, pdf, record, sourceId, updateSource]);

  // Read the selection once it settles.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      const selection = window.getSelection();
      const container = scrollRef.current;
      const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? '';
      const node = selection?.anchorNode;
      if (!selection?.rangeCount || !container || !node || !container.contains(node)) return;
      if (text.length < 2) return setPicked(null);
      const range = selection.getRangeAt(0);
      const start = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
      const pageElement = start?.closest<HTMLElement>('[data-page]');
      if (!pageElement) return;
      const pageBox = pageElement.getBoundingClientRect();
      const rects = lineRects(range, pageBox);
      if (!rects.length) return;
      const base = container.getBoundingClientRect();
      const left = Math.min(...rects.map((rect) => rect.x));
      const right = Math.max(...rects.map((rect) => rect.x + rect.w));
      const last = rects[rects.length - 1];
      const number = Number(pageElement.dataset.page);
      setPicked({
        text,
        page: number,
        rects,
        anchor: {
          left: pageBox.left - base.left + left * pageBox.width,
          width: (right - left) * pageBox.width,
          top: pageBox.top - base.top + container.scrollTop + rects[0].y * pageBox.height,
          bottom: pageBox.top - base.top + container.scrollTop + (last.y + last.h) * pageBox.height,
        },
      });
      useStudyStore.getState().setSelection({ text, notebookId, sourceId, page: number });
    };
    const settle = () => {
      clearTimeout(timer);
      timer = setTimeout(() => !pointerDown.current && read(), 180);
    };
    const onDown = () => (pointerDown.current = true);
    const onUp = () => {
      pointerDown.current = false;
      settle();
    };
    const onChange = () => {
      if (window.getSelection()?.isCollapsed) setPicked(null);
      settle();
    };
    document.addEventListener('selectionchange', onChange);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onChange);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
    };
  }, [notebookId, sourceId]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(
    () => () => {
      useStudyStore.getState().setSelection(null);
      useSpeechStore.getState().stop();
    },
    [sourceId]
  );

  // Follow the paragraph being read aloud.
  const spokenKey = speech.status === 'idle' ? '' : (speech.passages[speech.index]?.key ?? '');
  const [spoken, setSpoken] = useState<{ page: number; rect: PageRect } | null>(null);
  useEffect(() => {
    const [keySource, keyPage, keyIndex] = spokenKey.split('|');
    if (!pdf || keySource !== sourceId) return setSpoken(null);
    pageParagraphs(pdf, Number(keyPage))
      .then((paragraphs) => {
        const paragraph = paragraphs[Number(keyIndex)];
        if (!paragraph) return;
        setSpoken({ page: paragraph.page, rect: paragraph.rect });
        goTo(paragraph.page, 'smooth', paragraph.rect);
      })
      .catch(() => undefined);
  }, [goTo, pdf, sourceId, spokenKey]);

  const readAloud = useCallback(async () => {
    if (!pdf || !source) return;
    const language = useSettingsStore.getState().readingLanguage;
    if (language !== 'en' && (await translationService.status(language)) !== 'ready') {
      useSettingsStore.getState().update({ translationLanguage: language });
      useStudyStore.getState().openPanel('translate');
      toast({ title: `Turn on ${languageName(language)} first`, description: 'It is needed to read this document in another language.' });
      return;
    }
    const pages = Array.from({ length: Math.min(MAX_PAGES_READ_ALOUD, pdf.numPages - page + 1) }, (_, i) => page + i);
    const passages = (await Promise.all(pages.map((number) => pageParagraphs(pdf, number)))).flatMap((paragraphs, i) =>
      paragraphs.map((paragraph, index) => ({
        key: `${sourceId}|${pages[i]}|${index}`,
        text: paragraph.text,
        // Each paragraph is translated when its turn comes, so listening starts straight away.
        load: language === 'en' ? undefined : async () => {
          const result = await translationService.translate(paragraph.text, language);
          if (result.status !== 'translated' || result.partial) throw new Error(`Turn on ${languageName(language)} in the Translate panel first.`);
          return result.text;
        },
      }))
    );
    useSpeechStore.getState().play(passages, { title: source.title.replace(/\.pdf$/i, ''), language });
    if (useSpeechStore.getState().status !== 'idle') record({ type: 'listened', notebookId, sourceId, page });
  }, [notebookId, page, pdf, record, source, sourceId]);

  // Lets the "Read this page" voice command reach the open document.
  useEffect(() => {
    const listener = () => void readAloud();
    window.addEventListener('shikshasetu:read-page', listener);
    return () => window.removeEventListener('shikshasetu:read-page', listener);
  }, [readAloud]);

  if (!source) {
    return <EmptyState icon={FileText} title="This source is gone">It may have been removed from the notebook.</EmptyState>;
  }
  if (!source.fileUrl) {
    return <EmptyState icon={FileText} title="The file is missing">This document was not saved in this browser. Upload it again to keep reading.</EmptyState>;
  }

  const clearPicked = () => {
    window.getSelection()?.removeAllRanges();
    setPicked(null);
  };
  const annotate = (kind: Annotation['kind'], color: AnnotationColor) => {
    if (!picked) return;
    const item: Annotation = {
      id: newId('ann'), notebookId, sourceId, page: picked.page, kind, color, rects: picked.rects, text: picked.text, createdAt: new Date().toISOString(),
    };
    addAnnotation(item);
    clearPicked();
    if (kind === 'comment') setEditing(item.id);
  };
  const follow = (link: Promise<string | null>) => void link.then((to) => to && navigate(to));

  const onAction = (action: SelectionAction) => {
    if (!picked) return;
    const passage = { text: picked.text, notebookId, sourceId, page: picked.page };
    useStudyStore.getState().setSelection(passage);
    const { openPanel } = useStudyStore.getState();
    switch (action) {
      case 'translate': openPanel('translate'); break;
      case 'ask': openPanel('companion'); break;
      case 'note': saveNote(notebookId, picked.text, { origin: 'selection', sourceId, page: picked.page }); break;
      case 'listen': readPassage(picked.text, 'Selected text'); break;
      case 'underline': return annotate('underline', 'apricot');
      case 'comment': return annotate('comment', 'lime');
      case 'flashcards': follow(createFlashcards(notebookId, picked.text)); break;
      case 'quiz': follow(createQuiz(notebookId, picked.text)); break;
      case 'visualise': follow(createDiagram(notebookId, picked.text)); break;
      default: void askCompanion(notebookId, action, '', passage);
    }
    clearPicked();
  };

  const onPageClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const pageElement = target.closest<HTMLElement>('[data-page]');
    if (!pageElement || target.closest('button') || (!placingNote && !window.getSelection()?.isCollapsed)) return;
    const pageBox = pageElement.getBoundingClientRect();
    const x = (event.clientX - pageBox.left) / pageBox.width;
    const y = (event.clientY - pageBox.top) / pageBox.height;
    const number = Number(pageElement.dataset.page);
    if (placingNote) {
      const id = newId('ann');
      addAnnotation({ id, notebookId, sourceId, page: number, kind: 'sticky', color: 'apricot', rects: [{ x, y, w: 0, h: 0 }], text: '', createdAt: new Date().toISOString() });
      setPlacingNote(false);
      setEditing(id);
      return;
    }
    const hit = annotationsByPage.get(number)?.find((item) => item.rects.some((rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h));
    if (hit) setEditing(hit.id);
  };

  const bookmark = annotationsByPage.get(page)?.find((item) => item.kind === 'bookmark');
  const toggleBookmark = () =>
    bookmark
      ? removeAnnotation(bookmark.id)
      : addAnnotation({ id: newId('ann'), notebookId, sourceId, page, kind: 'bookmark', color: 'blue', rects: [], text: '', createdAt: new Date().toISOString() });
  const stepZoom = (by: number) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((scale + by) * 10) / 10)));
  const editingAnnotation = annotations.find((item) => item.id === editing);

  const tool = (label: string, Icon: LucideIcon, onClick: () => void, active = false, extra = '') => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition hover:bg-paper-soft active:scale-90', active && 'bg-cobalt-soft text-cobalt', extra)}
    >
      <Icon className={cn('h-[18px] w-[18px]', active && label.includes('ookmark') && 'fill-current')} />
    </button>
  );

  return (
    <div ref={rootRef} className="flex h-full flex-col bg-paper">
      <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-white px-2 py-1">
        {tool('Previous page', ChevronLeft, () => goTo(Math.max(1, page - 1)))}
        <form
          className="flex shrink-0 items-center gap-1 text-sm text-slate-500"
          onSubmit={(event) => {
            event.preventDefault();
            const number = Number(pageInput);
            if (number >= 1 && number <= count) goTo(number);
            setPageInput('');
          }}
        >
          <input aria-label="Page number" inputMode="numeric" value={pageInput || String(page)} onFocus={(event) => event.target.select()} onChange={(event) => setPageInput(event.target.value.replace(/\D/g, ''))} onBlur={() => setPageInput('')} className="h-8 w-10 rounded-md bg-paper text-center font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
          of {count || '…'}
        </form>
        {tool('Next page', ChevronRight, () => goTo(Math.min(count, page + 1)))}
        <span className="mx-1 h-6 w-px shrink-0 bg-border" />
        {tool('Zoom out', Minus, () => stepZoom(-0.2))}
        <span className="w-11 shrink-0 text-center text-sm text-slate-500">{Math.round(scale * 100)}%</span>
        {tool('Zoom in', Plus, () => stepZoom(0.2))}
        {tool('Fit width', MoveHorizontal, () => setZoom('width'), zoom === 'width')}
        {tool('Fit page', MoveVertical, () => setZoom('page'), zoom === 'page')}
        <span className="mx-1 h-6 w-px shrink-0 bg-border" />
        {tool('Search in document', Search, () => setDrawer(drawer === 'search' ? null : 'search'), drawer === 'search')}
        {tool(bookmark ? 'Remove bookmark' : 'Bookmark this page', Bookmark, toggleBookmark, Boolean(bookmark))}
        {tool('Place a sticky note', StickyNote, () => setPlacingNote(!placingNote), placingNote)}
        {tool('Show annotations', Highlighter, () => setDrawer(drawer === 'annotations' ? null : 'annotations'), drawer === 'annotations')}
        <span className="flex-1" />
        <button type="button" onClick={() => void readAloud()} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition hover:bg-paper-soft active:scale-95">
          <Volume2 className="h-[18px] w-[18px] text-cobalt" /> Read aloud
        </button>
        <Popover trigger={<button type="button" aria-label="Voice and speed" title="Voice and speed" className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition hover:bg-paper-soft"><SlidersHorizontal className="h-4 w-4" />{readingLanguage !== 'en' && <span lang={readingLanguage}>{LANGUAGES.find((item) => item.code === readingLanguage)?.nativeName}</span>} {readingSpeed}×</button>}>
          <VoiceOptions language={readingLanguage} onLanguage={(next) => updateSettings({ readingLanguage: next })} />
        </Popover>
        <a href={source.fileUrl} download={source.title} aria-label="Download the original PDF" title="Download" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition hover:bg-paper-soft"><Download className="h-[18px] w-[18px]" /></a>
        {document.fullscreenEnabled &&
          tool(fullscreen ? 'Leave full screen' : 'Full screen', fullscreen ? Minimize : Maximize, () => void (fullscreen ? document.exitFullscreen() : rootRef.current?.requestFullscreen()), fullscreen)}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={scrollRef} onScroll={onScroll} onClick={onPageClick} className={cn('relative h-full overflow-auto bg-paper-soft pt-4', placingNote && 'cursor-crosshair [&_*]:cursor-crosshair')}>
          <Document
            key={source.id}
            file={source.fileUrl}
            // react-pdf suspends by default. Without its own boundary that would block page updates.
            suspense={false}
            onLoadSuccess={(loaded) => {
              const next = loaded as unknown as PDFDocumentProxy;
              next.getPage(1).then((first) => {
                const view = first.getViewport({ scale: 1 });
                setPageSize({ w: view.width, h: view.height });
                setPdf(next);
              }).catch(() => undefined);
              if (source.pageCount !== next.numPages) updateSource(source.id, { pageCount: next.numPages });
            }}
            loading={<p role="status" className="flex items-center justify-center gap-2 py-24 text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Opening the document</p>}
            error={<EmptyState icon={FileText} title="This PDF did not open">The file may be damaged or protected by a password.</EmptyState>}
          >
            {pdf && area.w > 0 &&
              Array.from({ length: count }, (_, i) => i + 1).map((number) => (
                <ReaderPage
                  key={number}
                  number={number}
                  width={width}
                  height={height}
                  visible={Math.abs(number - page) <= DRAW_AROUND}
                  annotations={annotationsByPage.get(number) ?? NO_ANNOTATIONS}
                  spoken={spoken?.page === number ? spoken.rect : undefined}
                  found={found?.page === number ? found.rect : undefined}
                  activeId={editing ?? undefined}
                  onOpen={openAnnotation}
                />
              ))}
          </Document>
          {picked && <SelectionToolbar key={picked.text} anchor={picked.anchor} areaWidth={area.w} docked={isSmall} onAction={onAction} onHighlight={(color) => annotate('highlight', color)} />}
        </div>
        {placingNote && <p role="status" className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">Tap the page where the note belongs</p>}
        <AnimatePresence>
          {drawer && (
            <ReaderDrawer
              view={drawer}
              pdf={pdf}
              annotations={annotations}
              onClose={() => {
                setDrawer(null);
                setFound(null);
              }}
              onGo={(target, rect) => {
                goTo(target, 'smooth', rect);
                setFound(drawer === 'search' && rect ? { page: target, rect } : null);
              }}
            />
          )}
        </AnimatePresence>
      </div>
      {editingAnnotation && <AnnotationEditor key={editingAnnotation.id} annotation={editingAnnotation} onClose={() => setEditing(null)} />}
    </div>
  );

  function openAnnotation(annotation: Annotation) {
    setEditing(annotation.id);
  }
}

const NO_ANNOTATIONS: Annotation[] = [];
