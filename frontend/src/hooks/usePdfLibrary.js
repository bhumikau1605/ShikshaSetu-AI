import { useCallback, useEffect, useRef, useState } from 'react';
import { pdfApi } from '../services/pdfApi';

const POLL_INTERVAL_MS = 5000;

export function usePdfLibrary() {
  const [pdfs, setPdfs] = useState([]);
  const [activePdfId, setActivePdfId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const pollTimerRef = useRef(null);
  const pdfsRef = useRef([]);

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
    pdfsRef.current = pdfs;
  }, [pdfs]);

  useEffect(() => {
    fetchPdfs();
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [fetchPdfs]);

  const startStatusPolling = useCallback(() => {
    if (pollTimerRef.current) return;
    pollTimerRef.current = setInterval(async () => {
      const pending = pdfsRef.current.filter((p) => p.processing_status === 'pending');
      if (pending.length === 0) {
        if (pollTimerRef.current) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
        }
        return;
      }
      await Promise.all(
        pending.map(async (p) => {
          try {
            const detail = await pdfApi.getPdfDetail(p.id);
            setPdfs((prev) =>
              prev.map((item) =>
                item.id === p.id
                  ? { ...item, ...detail, lesson_steps: undefined }
                  : item
              )
            );
          } catch {
            // ignore individual poll failures
          }
        })
      );
    }, POLL_INTERVAL_MS);
  }, []);

  useEffect(() => {
    startStatusPolling();
  }, [startStatusPolling, pdfs]);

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
  const isAiReady = Boolean(activePdf?.processing_status === 'completed');

  return {
    pdfs,
    activePdf,
    activePdfId,
    setActivePdfId,
    loading,
    uploading,
    error,
    isAiReady,
    clearError: () => setError(null),
    uploadPdf,
    deletePdf,
  };
}
