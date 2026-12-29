import { useEffect, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useNotebookStore, useSourceStore } from '@/stores/notebookStore';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export function PdfReaderPage() {
  const { id, sourceId } = useParams<{ id: string; sourceId: string }>();
  const navigate = useNavigate();
  const notebook = useNotebookStore((state) => state.notebooks.find((item) => item.id === id));
  const source = useSourceStore((state) => state.sources.find((item) => item.id === sourceId && item.notebookId === id));
  const [pageCount, setPageCount] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [selectedText, setSelectedText] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    setPageCount(0);
    setPageNumber(1);
    setSelectedText('');
    setPdfError(null);
  }, [sourceId]);

  const captureSelection = () => {
    const text = window.getSelection()?.toString().trim() ?? '';
    setSelectedText(text.length > 1 ? text : '');
  };

  const askAboutSelection = () => {
    if (!selectedText || !notebook) return;
    navigate(`/notebooks/${notebook.id}`, {
      state: { initialQuestion: `Explain this passage from ${source?.title}: “${selectedText}”` },
    });
  };

  if (!notebook || !source) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Link to="/notebooks" className="inline-flex items-center gap-2 text-sm text-cobalt no-underline hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to notebooks
        </Link>
        <h1 className="mt-8 font-serif text-3xl text-ink">Source not found</h1>
        <p className="mt-2 text-sm text-ink-soft">This source may have been removed from the notebook.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-paper px-5 py-4 sm:px-8">
        <div className="min-w-0">
          <Link to={`/notebooks/${notebook.id}`} className="mb-2 inline-flex items-center gap-1.5 text-xs text-slate-500 no-underline hover:text-cobalt">
            <ArrowLeft className="h-3.5 w-3.5" /> {notebook.title}
          </Link>
          <h1 className="truncate font-serif text-xl text-ink sm:text-2xl">{source.title}</h1>
        </div>
        {source.fileUrl && (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-border bg-white px-2 py-1 text-xs">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((page) => Math.max(1, page - 1))}
                className="rounded-full p-1 text-ink hover:bg-paper-soft disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-14 text-center text-ink-soft">{pageNumber} / {pageCount || '—'}</span>
              <button
                type="button"
                aria-label="Next page"
                disabled={pageCount > 0 && pageNumber >= pageCount}
                onClick={() => setPageNumber((page) => Math.min(pageCount || page, page + 1))}
                className="rounded-full p-1 text-ink hover:bg-paper-soft disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1 rounded-full border border-border bg-white px-1 py-1">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= 0.7}
                onClick={() => setZoom((value) => Math.max(0.7, Number((value - 0.1).toFixed(1))))}
                className="rounded-full p-1 text-ink hover:bg-paper-soft disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-[11px] text-ink-soft">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= 1.4}
                onClick={() => setZoom((value) => Math.min(1.4, Number((value + 0.1).toFixed(1))))}
                className="rounded-full p-1 text-ink hover:bg-paper-soft disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="flex-1 bg-paper-soft/70 px-4 py-6 sm:px-8" onMouseUp={captureSelection}>
        {!source.fileUrl ? (
          <div className="mx-auto mt-8 max-w-xl rounded-2xl border border-dashed border-border bg-paper p-8 text-center">
            <h2 className="font-serif text-2xl text-ink">No local PDF attached</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              This example source contains sample metadata only. Upload a PDF in this notebook to read it in the browser.
            </p>
            <Link to={`/notebooks/${notebook.id}`} className="mt-5 inline-flex rounded-full bg-cobalt px-4 py-2 text-sm font-medium text-white no-underline hover:bg-cobalt/90">
              Return to notebook
            </Link>
          </div>
        ) : (
          <div className="mx-auto flex max-w-5xl flex-col items-center">
            <div className="w-full overflow-x-auto rounded-xl">
              <Document
                file={source.fileUrl}
                onLoadSuccess={({ numPages }) => {
                  setPageCount(numPages);
                  setPdfError(null);
                }}
                onLoadError={(error) => setPdfError(error.message)}
                loading={<div className="rounded-xl border border-border bg-paper p-10 text-center text-sm text-ink-soft">Loading PDF…</div>}
                error={<div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-700">This file could not be rendered as a PDF.</div>}
              >
                <div className="mx-auto w-fit rounded-xl bg-white shadow-sm ring-1 ring-black/5">
                  <Page
                    pageNumber={pageNumber}
                    width={Math.round(740 * zoom)}
                    renderTextLayer
                    renderAnnotationLayer
                    loading={<div className="p-10 text-sm text-ink-soft">Rendering page…</div>}
                  />
                </div>
              </Document>
            </div>
            {pdfError && <p role="alert" className="mt-3 text-sm text-red-700">{pdfError}</p>}
            {selectedText && (
              <div className="sticky bottom-4 mt-4 flex w-full max-w-2xl items-center justify-between gap-4 rounded-xl border border-cobalt/20 bg-paper p-3 shadow-lg">
                <p className="line-clamp-2 min-w-0 text-xs text-ink-soft">“{selectedText}”</p>
                <button
                  type="button"
                  onClick={askAboutSelection}
                  className="shrink-0 rounded-full bg-cobalt px-3 py-2 text-xs font-medium text-white hover:bg-cobalt/90"
                >
                  Ask Companion
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
