import { useCallback, useEffect, useState } from 'react';
import { pdfApi } from '../services/pdfApi';

export function usePdfLibrary() {
  const [pdfs, setPdfs] = useState([]);
  const [activePdfId, setActivePdfId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const fetchPdfs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pdfApi.listPdfs();
      const list = data.pdfs || [];
      setPdfs(list);
      setActivePdfId((prev) => prev || (list.length > 0 ? list[0].id : null));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPdfs();
  }, [fetchPdfs]);

  const uploadPdf = useCallback(async (file) => {
    if (!file) return null;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Please select a valid PDF file.');
      return null;
    }
    setError(null);
    setUploading(true);
    try {
      const created = await pdfApi.uploadPdf(file);
      setPdfs((prev) => [created, ...prev]);
      setActivePdfId(created.id);
      return created;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setUploading(false);
    }
  }, []);

  const deletePdf = useCallback(
    async (pdfId) => {
      setError(null);
      try {
        await pdfApi.deletePdf(pdfId);
        setPdfs((prev) => {
          const remaining = prev.filter((p) => p.id !== pdfId);
          if (activePdfId === pdfId) {
            setActivePdfId(remaining.length > 0 ? remaining[0].id : null);
          }
          return remaining;
        });
      } catch (err) {
        setError(err.message);
      }
    },
    [activePdfId]
  );

  const activePdf = pdfs.find((p) => p.id === activePdfId) || null;

  return {
    pdfs,
    activePdf,
    activePdfId,
    setActivePdfId,
    loading,
    uploading,
    error,
    clearError: () => setError(null),
    uploadPdf,
    deletePdf,
  };
}
