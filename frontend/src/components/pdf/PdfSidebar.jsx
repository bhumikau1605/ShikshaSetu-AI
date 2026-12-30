import { useRef } from 'react';
import { FileText, Loader2, Trash2, Upload, X, RefreshCw } from 'lucide-react';
import { PdfRagPanel } from './PdfRagPanel';

const STATUS_LABELS = {
  pending: 'Processing…',
  completed: 'Ready for AI',
  failed: 'Failed',
};

const STATUS_CLASSES = {
  pending: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  completed: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  failed: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

export function PdfSidebar({
  pdfs,
  activePdf,
  activePdfId,
  loading,
  uploading,
  open,
  onClose,
  onUpload,
  onSelectPdf,
  onRequestDelete,
  onJumpToPage,
  explainRequest,
  onClearExplain,
  isAiReady,
}) {
  const inputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onUpload(file);
    onClose();
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-80 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">PDF Library</h2>
            <p className="text-[11px] text-slate-400">Supabase PostgreSQL • pgvector</p>
          </div>
          <button
            type="button"
            aria-label="Close PDF sidebar"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-3">
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading PDF...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload PDF
              </>
            )}
          </button>
        </div>

        <div className="max-h-48 overflow-y-auto px-3 pb-3">
          <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Your PDFs
          </p>

          {loading ? (
            <div className="space-y-2 px-1">
              {[1, 2].map((i) => (
                <div key={i} className="h-11 animate-pulse rounded-lg bg-slate-800/70" />
              ))}
            </div>
          ) : pdfs.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-slate-500">
              No PDFs uploaded yet. Click &ldquo;Upload PDF&rdquo; above!
            </p>
          ) : (
            <div className="space-y-1">
              {pdfs.map((pdf) => {
                const isActive = pdf.id === activePdfId;
                return (
                  <div
                    key={pdf.id}
                    className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${
                      isActive
                        ? 'bg-indigo-600/20 text-indigo-100 ring-1 ring-indigo-500/40'
                        : 'text-slate-300 hover:bg-slate-800/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPdf(pdf.id);
                        onClose();
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-indigo-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{pdf.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {pdf.page_count} {pdf.page_count === 1 ? 'page' : 'pages'}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium mt-0.5 ${
                            STATUS_CLASSES[pdf.processing_status] || STATUS_CLASSES.pending
                          }`}
                        >
                          {STATUS_LABELS[pdf.processing_status] || 'Pending'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label="Delete PDF"
                      onClick={() => onRequestDelete(pdf)}
                      className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-slate-700 hover:text-rose-400 focus:opacity-100 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <PdfRagPanel
          pdf={activePdf}
          onJumpToPage={onJumpToPage}
          explainRequest={explainRequest}
          onClearExplain={onClearExplain}
        />
      </aside>
    </>
  );
}
