import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { toast } from '@/components/ui/toaster';
import { mockApi } from '@/lib/mockData';

interface UploadZoneProps {
  notebookId: string;
  onSourceAdded?: () => void;
}

export function UploadZone({ notebookId, onSourceAdded }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addSource = useSourceStore((state) => state.addSource);
  const updateNotebook = useNotebookStore((state) => state.updateNotebook);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleUpload(file);
    e.target.value = '';
  };

  const handleUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF file.');
      toast({ title: 'Invalid file', description: 'Only PDF files are supported.' });
      return;
    }
    setUploading(true);
    setError(null);
    let fileUrl: string | null = null;
    try {
      fileUrl = URL.createObjectURL(file);
      const uploadedSource = await mockApi.uploadSource(file, notebookId);
      const source = { ...uploadedSource, fileUrl };
      addSource(source);
      const currentCount =
        useNotebookStore.getState().notebooks.find((notebook) => notebook.id === notebookId)?.sourceCount ?? 0;
      updateNotebook(notebookId, {
        sourceCount: currentCount + 1,
        updatedAt: new Date().toISOString(),
      });
      onSourceAdded?.();
      toast({ title: 'Source uploaded', description: `${file.name} is ready to read.` });
    } catch (err) {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
      const message = err instanceof Error ? err.message : 'Upload failed';
      setError(message);
      toast({ title: 'Upload failed', description: message });
    } finally {
      setUploading(false);
    }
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
      className="rounded-xl border border-dashed border-border bg-paper/50 p-8 text-center hover:border-cobalt/30 transition-colors"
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
        className="flex items-center justify-center gap-2 rounded-md bg-paper px-4 py-3 text-sm font-medium text-cobalt hover:bg-cobalt/5"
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
