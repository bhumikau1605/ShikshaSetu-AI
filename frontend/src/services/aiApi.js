import { requestJson } from './http';

export const aiApi = {
  // ------------------------------------------------------------------
  // Lessons
  // ------------------------------------------------------------------
  generateLesson: (payload) =>
    requestJson('/api/lessons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ------------------------------------------------------------------
  // Quizzes
  // ------------------------------------------------------------------
  generateQuiz: (payload) =>
    requestJson('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitQuiz: (quizId, payload) =>
    requestJson(`/api/quizzes/${encodeURIComponent(quizId)}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ------------------------------------------------------------------
  // Adaptive learning
  // ------------------------------------------------------------------
  getWeakConcepts: (sessionId, documentId) => {
    const params = new URLSearchParams({ session_id: sessionId, document_id: documentId });
    return requestJson(`/api/adaptive/weak-concepts?${params.toString()}`);
  },

  generateRelearning: (payload) =>
    requestJson('/api/adaptive/relearn', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateTargetedQuiz: (payload) =>
    requestJson('/api/adaptive/targeted-quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  trackImprovement: (sessionId, documentId, conceptId) => {
    const params = new URLSearchParams({ session_id: sessionId, document_id: documentId, concept_id: conceptId });
    return requestJson(`/api/adaptive/improvement?${params.toString()}`);
  },

  analyzeConcepts: (sessionId, documentId) => {
    const params = new URLSearchParams({ session_id: sessionId, document_id: documentId });
    return requestJson(`/api/adaptive/analyze?${params.toString()}`);
  },

  // ------------------------------------------------------------------
  // PDF status (processing_status polling)
  // ------------------------------------------------------------------
  getPdfStatus: (pdfId) => requestJson(`/api/pdfs/${encodeURIComponent(pdfId)}`),

  // ------------------------------------------------------------------
  // Progress
  // ------------------------------------------------------------------
  getProgress: (learnerId = 'default') => {
    const params = new URLSearchParams({ learner_id: learnerId });
    return requestJson(`/api/progress?${params.toString()}`);
  },
};
