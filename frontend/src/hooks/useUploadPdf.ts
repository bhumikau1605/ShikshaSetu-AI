import { useState } from 'react';
import { toast } from '@/components/ui/toaster';
import { mockApi } from '@/lib/mockData';
import { validatePdf } from '@/lib/pdfFile';
import { saveSourceFile } from '@/lib/persistence';
import { useActivityStore } from '@/stores/activityStore';
import { useNotebookStore, useSourceStore } from '@/stores/notebookStore';

/** Adds a PDF to a notebook. Used by the upload area and by dropping a file on a cover. */
export function useUploadPdf(notebookId: string) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File): Promise<boolean> => {
    setError(null);
    const problem = await validatePdf(file);
    if (problem) {
      setError(problem);
      return false;
    }
    setUploading(true);
    const fileUrl = URL.createObjectURL(file);
    try {
      const source = { ...(await mockApi.uploadSource(file, notebookId)), fileUrl };
      const saved = await saveSourceFile(source.id, file);
      useSourceStore.getState().addSource(source);
      useActivityStore.getState().record({ type: 'source_added', notebookId, sourceId: source.id });
      const { notebooks, updateNotebook } = useNotebookStore.getState();
      const count = notebooks.find((notebook) => notebook.id === notebookId)?.sourceCount ?? 0;
      updateNotebook(notebookId, { sourceCount: count + 1, updatedAt: new Date().toISOString() });
      toast({
        title: 'Source uploaded',
        description: saved
          ? `${file.name} is ready to read.`
          : `${file.name} is ready, but could not be saved. It will be gone after a refresh.`,
      });
      return true;
    } catch (cause) {
      URL.revokeObjectURL(fileUrl);
      setError(cause instanceof Error ? cause.message : 'The upload did not finish.');
      return false;
    } finally {
      setUploading(false);
    }
  };

  return { upload, uploading, error };
}
