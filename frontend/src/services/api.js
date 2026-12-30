import { requestJson } from './http';

export const chatApi = {
  listSessions: (learnerId = 'default', pdfId = null) => {
    const params = new URLSearchParams({ learner_id: learnerId });
    if (pdfId) params.set('pdf_id', pdfId);
    return requestJson(`/api/sessions?${params.toString()}`);
  },

  createSession: (title = 'New Chat', learnerId = 'default', pdfId = null) =>
    requestJson('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ title, learner_id: learnerId, pdf_id: pdfId }),
    }),

  getSession: (sessionId) => requestJson(`/api/sessions/${encodeURIComponent(sessionId)}`),

  renameSession: (sessionId, title) =>
    requestJson(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),

  deleteSession: (sessionId) =>
    requestJson(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  sendMessage: (sessionId, content, mode = 'memory', modelTier = 'fast') =>
    requestJson(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, mode, model_tier: modelTier }),
    }),
};
