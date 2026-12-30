import { API_BASE_URL, handleJsonResponse, requestJson } from './http';

export const pdfApi = {
  listPdfs: (learnerId = 'default') =>
    requestJson(`/api/pdfs?learner_id=${encodeURIComponent(learnerId)}`),

  uploadPdf: async (file, learnerId = 'default') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('learner_id', learnerId);
    const res = await fetch(`${API_BASE_URL}/api/pdfs/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleJsonResponse(res);
  },

  getPdfDetail: (pdfId) =>
    requestJson(`/api/pdfs/${encodeURIComponent(pdfId)}`),

  getPdfFileUrl: (pdfId) => `${API_BASE_URL}/api/pdfs/${encodeURIComponent(pdfId)}/file`,

  deletePdf: (pdfId) =>
    requestJson(`/api/pdfs/${encodeURIComponent(pdfId)}`, {
      method: 'DELETE',
    }),

  explainText: (pdfId, { selectedText, pageNum = null, lang = 'hinglish', readingLevel = 'simple' }) =>
    requestJson(`/api/pdfs/${encodeURIComponent(pdfId)}/explain`, {
      method: 'POST',
      body: JSON.stringify({
        selected_text: selectedText,
        page_num: pageNum,
        lang,
        reading_level: readingLevel,
      }),
    }),
};
