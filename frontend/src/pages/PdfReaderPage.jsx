import { useState, useEffect, useCallback } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { PdfSidebar } from '../components/pdf/PdfSidebar';
import { PdfViewer } from '../components/pdf/PdfViewer';
import { LessonPage } from '../pages/LessonPage';
import { QuizPage } from '../pages/QuizPage';
import { AdaptivePage } from '../pages/AdaptivePage';
import { ProgressPage } from '../pages/ProgressPage';
import { usePdfLibrary } from '../hooks/usePdfLibrary';
import { chatApi } from '../services/api';
import { useApp } from '../context/AppContext';

const AI_PAGES = [
  { id: 'reader', label: 'PDF Reader' },
  { id: 'lesson', label: 'Lesson' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'adaptive', label: 'Adaptive' },
  { id: 'progress', label: 'Progress' },
];

export function PdfReaderPage({ initialView = 'reader', viewNonce }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [targetPage, setTargetPage] = useState(null);
  const [explainRequest, setExplainRequest] = useState(null);
  const [view, setView] = useState('reader');

  const {
    pdfs,
    activePdf,
    activePdfId,
    setActivePdfId,
    loading,
    uploading,
    error,
    clearError,
    uploadPdf,
    deletePdf,
    isAiReady,
  } = usePdfLibrary();

  const {
    sessionId,
    setSessionId,
    selectedDocument,
    setSelectedDocument,
  } = useApp();

  const documentId = activePdf?.document_id || null;

  // Sync context with local PDF state
  useEffect(() => {
    if (activePdf) {
      setSelectedDocument(activePdf);
    }
  }, [activePdf, setSelectedDocument]);

  // Ensure a session exists for the active PDF so AI features have a real session_id.
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!activePdfId) {
        setSessionId(null);
        return;
      }
      try {
        const data = await chatApi.listSessions('default', activePdfId);
        const list = data.sessions || [];
        if (list.length > 0) {
          if (mounted) setSessionId(list[0].id);
          return;
        }
        const created = await chatApi.createSession(
          `Study: ${activePdf?.title || 'PDF'}`,
          'default',
          activePdfId,
        );
        if (mounted && created) setSessionId(created.id);
      } catch {
        if (mounted) setSessionId(null);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [activePdfId, activePdf?.title, setSessionId]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    await deletePdf(pendingDelete.id);
    setPendingDelete(null);
  };

  const isAiView = view !== 'reader';
  const aiGated = isAiView && !isAiReady;

  useEffect(() => {
    // Resolve the requested view; unknown ids (e.g. 'pdf') fall back to
    // the reader so the content area is never blank. viewNonce lets the
    // nav re-select the reader even while an AI tab is open.
    const target = AI_PAGES.some((p) => p.id === initialView)
      ? initialView
      : 'reader';
    setView(target);
  }, [initialView, viewNonce]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-slate-950">
      {/* Collapsible PDF Library sidebar (desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-80 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">PDF Library</h2>
            <p className="text-[11px] text-slate-400">Supabase • pgvector</p>
          </div>
          <button
            type="button"
            aria-label="Close PDF sidebar"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 md:hidden"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>

        <div className="p-3 shrink-0">
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) uploadPdf(file);
            }}
            className="hidden"
          />
            <button
              type="button"
              disabled={uploading}
              onClick={(e) => {
                e.preventDefault();
                const input = e.target.parentElement?.querySelector('input[type="file"]');
                input?.click();
              }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {uploading ? (
              <>
                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                <span>Uploading PDF...</span>
              </>
            ) : (
              <>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                Upload PDF
              </>
            )}
          </button>
        </div>

        <div className="max-h-48 overflow-y-auto px-3 pb-3 shrink-0">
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
              No PDFs uploaded yet.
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
                        setActivePdfId(pdf.id);
                        setView('reader');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <svg className="h-4 w-4 shrink-0 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{pdf.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {pdf.page_count} {pdf.page_count === 1 ? 'page' : 'pages'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete PDF"
                      onClick={() => setPendingDelete(pdf)}
                      className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-slate-700 hover:text-rose-400 focus:opacity-100 group-hover:opacity-100"
                    >
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-950">
        {/* Page header */}
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Toggle PDF sidebar"
              onClick={() => setSidebarOpen((o) => !o)}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-100">
                {activePdf ? activePdf.title : 'PDF Reader'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {activePdf ? `${activePdf.page_count} page${activePdf.page_count === 1 ? '' : 's'}` : 'Select a PDF'}
              </p>
            </div>
          </div>

          {/* AI page tabs */}
          {activePdf && (
            <div className="flex items-center gap-1 overflow-x-auto shrink-0">
              {AI_PAGES.map((p) => {
                const isActive = view === p.id;
                const disabled = p.id !== 'reader' && !isAiReady;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (disabled) return;
                      setView(p.id);
                    }}
                    disabled={disabled}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : disabled
                        ? 'bg-slate-800 text-slate-500 opacity-50 cursor-not-allowed'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                    title={
                      disabled
                        ? 'Wait for PDF processing to complete'
                        : p.id === 'reader'
                        ? 'View PDF'
                        : `Open ${p.label} page`
                    }
                  >
                    {p.id === 'reader' && (
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    )}
                    {p.label}
                  </button>
                )
              })}
              {aiGated && (
                <button
                  type="button"
                  className="rounded-lg px-3 py-1.5 text-[10px] text-amber-400 border border-amber-500/40 bg-amber-500/10"
                  disabled
                >
                  Processing…
                </button>
              )}
            </div>
          )}
        </header>

        {/* AI processing gate message */}
        {aiGated && activePdf && (
          <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/50 shrink-0">
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              <span>AI features are unavailable while the PDF is being processed.</span>
            </div>
          </div>
        )}

        {/* Page content - independent scrolling per section */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {view === 'reader' ? (
            <PdfViewer
              pdf={activePdf}
              targetPage={targetPage}
              uploading={uploading}
              error={error}
              onClearError={clearError}
              onOpenSidebar={() => setSidebarOpen(true)}
              onUpload={uploadPdf}
              onRequestDelete={setPendingDelete}
              onExplainSelection={(text, pageNum) => {
                setExplainRequest({ text, pageNum, ts: Date.now() });
                setSidebarOpen(true);
              }}
            />
          ) : view === 'lesson' ? (
            <LessonPage documentId={documentId} sessionId={sessionId} />
          ) : view === 'quiz' ? (
            <QuizPage documentId={documentId} sessionId={sessionId} />
          ) : view === 'adaptive' ? (
            <AdaptivePage documentId={documentId} sessionId={sessionId} />
          ) : view === 'progress' ? (
            <ProgressPage learnerId="default" />
          ) : null}
        </div>

        <ConfirmModal
          open={Boolean(pendingDelete)}
          title="Delete PDF?"
          message={`"${pendingDelete?.title || 'This PDF'}" will be permanently deleted.`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      </main>
    </div>
  );
}
