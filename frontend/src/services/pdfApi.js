const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

async function handleResponse(res) {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) message = data.detail;
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }
  return res.json();
}

export const pdfApi = {
  listPdfs: async (learnerId = 'default') => {
    const res = await fetch(`${API_BASE_URL}/api/pdfs?learner_id=${encodeURIComponent(learnerId)}`);
    return handleResponse(res);
  },

  uploadPdf: async (file, learnerId = 'default') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('learner_id', learnerId);
    const res = await fetch(`${API_BASE_URL}/api/pdfs/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleResponse(res);
  },

  getPdfFileUrl: (pdfId) => `${API_BASE_URL}/api/pdfs/${encodeURIComponent(pdfId)}/file`,

  deletePdf: async (pdfId) => {
    const res = await fetch(`${API_BASE_URL}/api/pdfs/${encodeURIComponent(pdfId)}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  explainText: async (pdfId, { selectedText, pageNum = null, lang = 'hinglish', readingLevel = 'simple' }) => {
    const res = await fetch(`${API_BASE_URL}/api/pdfs/${encodeURIComponent(pdfId)}/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selected_text: selectedText,
        page_num: pageNum,
        lang,
        reading_level: readingLevel,
      }),
    });
    return handleResponse(res);
  },
};
