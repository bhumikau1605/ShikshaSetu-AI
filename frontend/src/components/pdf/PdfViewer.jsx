import { useRef } from 'react';
import { ExternalLink, FileUp, Loader2, Menu, Trash2, X } from 'lucide-react';
import { pdfApi } from '../../services/pdfApi';

export function PdfViewer({
  pdf,
  targetPage,
  uploading,
  error,
  onClearError,
  onOpenSidebar,
  onUpload,
  onRequestDelete,
}) {
  const dropInputRef = useRef(null);
  const baseFileUrl = pdf ? pdfApi.getPdfFileUrl(pdf.id) : null;
  const fileUrl = baseFileUrl
    ? targetPage && targetPage > 1
      ? `${baseFileUrl}#page=${targetPage}`
      : baseFileUrl
    : null;

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) await onUpload(file);
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-slate-950">
      <header className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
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
                {pdf.page_count} {pdf.page_count === 1 ? 'page' : 'pages'} • {pdf.filename}
              </p>
            )}
          </div>
        </div>

        {pdf && (
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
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
              Delete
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
        <div className="flex-1 overflow-hidden p-2 sm:p-3">
          <iframe
            key={`${pdf.id}-${targetPage || 1}`}
            src={fileUrl}
            title={pdf.title}
            className="h-full w-full rounded-xl border border-slate-800 bg-slate-900"
          />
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
