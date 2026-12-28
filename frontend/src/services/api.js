const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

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

export const chatApi = {
  listSessions: (learnerId = 'default', pdfId = null) => {
    const params = new URLSearchParams({ learner_id: learnerId });
    if (pdfId) params.set('pdf_id', pdfId);
    return request(`/api/sessions?${params.toString()}`);
  },

  createSession: (title = 'New Chat', learnerId = 'default', pdfId = null) =>
    request('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ title, learner_id: learnerId, pdf_id: pdfId }),
    }),

  getSession: (sessionId) => request(`/api/sessions/${encodeURIComponent(sessionId)}`),

  renameSession: (sessionId, title) =>
    request(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),

  deleteSession: (sessionId) =>
    request(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }),

  sendMessage: (sessionId, content, mode = 'memory', modelTier = 'fast') =>
    request(`/api/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, mode, model_tier: modelTier }),
    }),
};
