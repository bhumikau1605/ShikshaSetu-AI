import { useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileUp,
  Loader2,
  Menu,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pdfApi } from '../../services/pdfApi';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export function PdfViewer({
  pdf,
  targetPage,
  uploading,
  error,
  onClearError,
  onOpenSidebar,
  onUpload,
  onRequestDelete,
  onExplainSelection,
}) {
  const dropInputRef = useRef(null);
  const containerRef = useRef(null);
  const pageRefs = useRef({});

  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [selectionPopup, setSelectionPopup] = useState(null);

  const fileUrl = pdf ? pdfApi.getPdfFileUrl(pdf.id) : null;

  const scrollToPage = (target) => {
    const clamped = numPages ? Math.max(1, Math.min(numPages, target)) : Math.max(1, target);
    setPageNumber(clamped);
    const el = pageRefs.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  useEffect(() => {
    setPageNumber(1);
    setNumPages(null);
    setSelectionPopup(null);
    pageRefs.current = {};
  }, [pdf?.id]);

  useEffect(() => {
    if (targetPage && targetPage >= 1 && (!numPages || targetPage <= numPages)) {
      scrollToPage(targetPage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetPage, numPages]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !numPages) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const num = Number(visible[0].target.getAttribute('data-page-number'));
          if (num) setPageNumber(num);
        }
      },
      { root, threshold: [0.25, 0.5, 0.75] }
    );
    Object.values(pageRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [numPages, scale]);

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) await onUpload(file);
  };

  const handleMouseUp = () => {
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString().trim() : '';
    if (!selectedText || selectedText.length < 2) {
      setSelectionPopup(null);
      return;
    }
    try {
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || rect.width === 0) {
        setSelectionPopup(null);
        return;
      }
      const anchorNode = sel.anchorNode;
      const anchorEl = anchorNode?.nodeType === 1 ? anchorNode : anchorNode?.parentElement;
      const pageWrapper = anchorEl?.closest?.('[data-page-number]');
      const detectedPage = Number(pageWrapper?.getAttribute('data-page-number')) || pageNumber;

      setSelectionPopup({
        text: selectedText,
        pageNum: detectedPage,
        top: Math.max(8, rect.top - box.top + containerRef.current.scrollTop - 42),
        left: Math.min(Math.max(8, rect.left - box.left + rect.width / 2 - 70), Math.max(8, box.width - 150)),
      });
    } catch {
      setSelectionPopup(null);
    }
  };

  const triggerExplain = () => {
    if (!selectionPopup?.text) return;
    onExplainSelection?.(selectionPopup.text, selectionPopup.pageNum || pageNumber);
    setSelectionPopup(null);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-slate-950">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Open PDF sidebar"
            onClick={onOpenSidebar}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">
              {pdf ? pdf.title : 'PDF Reader'}
            </h2>
            {pdf && (
              <p className="text-[11px] text-slate-400">
                Select any text on the page to explain it in the AI bar
              </p>
            )}
          </div>
        </div>

        {pdf && (
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-1 text-xs">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pageNumber <= 1}
                onClick={() => scrollToPage(pageNumber - 1)}
                className="rounded p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[46px] text-center text-slate-200">
                {pageNumber} / {numPages || pdf.page_count}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={Boolean(numPages && pageNumber >= numPages)}
                onClick={() => scrollToPage(pageNumber + 1)}
                className="rounded p-0.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1 py-1 sm:flex">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
                className="rounded p-0.5 text-slate-300 hover:bg-slate-800"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-[11px] text-slate-300">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
                className="rounded p-0.5 text-slate-300 hover:bg-slate-800"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 sm:flex"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
            <button
              type="button"
              onClick={() => onRequestDelete(pdf)}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      {error && (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={onClearError}
            className="rounded p-0.5 hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {pdf ? (
        <div
          ref={containerRef}
          onMouseUp={handleMouseUp}
          onScroll={() => setSelectionPopup(null)}
          className="relative flex-1 overflow-auto bg-slate-900/50 p-4"
        >
          {selectionPopup && (
            <button
              type="button"
              style={{ top: selectionPopup.top, left: selectionPopup.left }}
              onMouseDown={(e) => {
                e.preventDefault();
                triggerExplain();
              }}
              className="absolute z-20 flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xl ring-2 ring-indigo-300/40 transition hover:bg-indigo-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Explain in Chat
            </button>
          )}

          <div className="mx-auto flex w-fit flex-col items-center gap-5">
            <Document
              file={fileUrl}
              onLoadSuccess={({ numPages: total }) => setNumPages(total)}
              loading={
                <div className="flex items-center gap-2 rounded-lg bg-slate-900 px-8 py-16 text-sm text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                  Loading PDF...
                </div>
              }
              error={
                <div className="rounded-lg bg-slate-900 px-8 py-16 text-sm text-rose-300">
                  Could not render PDF. Try clicking Open.
                </div>
              }
            >
              {Array.from({ length: numPages || 0 }, (_, idx) => {
                const pNum = idx + 1;
                return (
                  <div
                    key={pNum}
                    data-page-number={pNum}
                    ref={(el) => {
                      if (el) pageRefs.current[pNum] = el;
                    }}
                    className="mb-5 overflow-hidden rounded-lg bg-white shadow-2xl last:mb-0"
                  >
                    <Page
                      pageNumber={pNum}
                      scale={scale}
                      renderTextLayer={true}
                      renderAnnotationLayer={true}
                    />
                  </div>
                );
              })}
            </Document>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="flex flex-1 items-center justify-center p-6"
        >
          <div className="w-full max-w-md rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center">
            <input
              ref={dropInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onUpload(file);
              }}
              className="hidden"
            />
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400">
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <FileUp className="h-6 w-6" />
              )}
            </div>
            <h3 className="text-base font-semibold text-slate-100">Upload a PDF to read</h3>
            <p className="mt-1.5 text-sm text-slate-400">
              Drag and drop a PDF here, or choose one from your computer (max 20 MB).
            </p>
            <button
              type="button"
              disabled={uploading}
              onClick={() => dropInputRef.current?.click()}
              className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {uploading ? 'Uploading...' : 'Choose PDF File'}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
