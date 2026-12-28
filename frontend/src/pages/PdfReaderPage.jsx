import { useState } from 'react';
import { ConfirmModal } from '../components/ConfirmModal';
import { PdfSidebar } from '../components/pdf/PdfSidebar';
import { PdfViewer } from '../components/pdf/PdfViewer';
import { usePdfLibrary } from '../hooks/usePdfLibrary';

export function PdfReaderPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [targetPage, setTargetPage] = useState(null);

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
  } = usePdfLibrary();

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    await deletePdf(pendingDelete.id);
    setPendingDelete(null);
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <PdfSidebar
        pdfs={pdfs}
        activePdf={activePdf}
        activePdfId={activePdfId}
        loading={loading}
        uploading={uploading}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onUpload={uploadPdf}
        onSelectPdf={(id) => {
          setActivePdfId(id);
          setTargetPage(null);
        }}
        onRequestDelete={setPendingDelete}
        onJumpToPage={(page) => setTargetPage(page)}
      />

      <PdfViewer
        pdf={activePdf}
        targetPage={targetPage}
        uploading={uploading}
        error={error}
        onClearError={clearError}
        onOpenSidebar={() => setSidebarOpen(true)}
        onUpload={uploadPdf}
        onRequestDelete={setPendingDelete}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete PDF?"
        message={`"${pendingDelete?.title || 'This PDF'}" will be permanently deleted from MinIO and SQLite.`}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
