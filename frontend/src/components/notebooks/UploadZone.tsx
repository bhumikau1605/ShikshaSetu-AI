import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { useUploadPdf } from '@/hooks/useUploadPdf';

interface UploadZoneProps {
  notebookId: string;
  onSourceAdded?: () => void;
}

export function UploadZone({ notebookId, onSourceAdded }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { upload, uploading, error } = useUploadPdf(notebookId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleUpload(file);
    e.target.value = '';
  };

  const handleUpload = async (file: File) => {
    if (await upload(file)) onSourceAdded?.();
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) await handleUpload(file);
  };

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
      className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center transition-colors hover:border-cobalt hover:bg-cobalt-soft/40"
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="mx-auto flex items-center justify-center gap-2 rounded-md px-4 py-3 text-sm font-medium text-cobalt hover:bg-cobalt/5"
      >
        <Upload className="h-4 w-4" />
        {uploading ? 'Uploading...' : 'Upload PDF'}
      </button>
      <p className="mt-2 text-xs text-slate-500">
        Drag and drop a PDF or browse files
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

export default UploadZone;
