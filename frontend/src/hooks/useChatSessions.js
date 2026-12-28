import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi } from '../services/api';

export function useChatSessions() {
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const activeSessionIdRef = useRef(null);
  const refreshTimerRef = useRef(null);

  const clearPendingRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => clearPendingRefresh, [clearPendingRefresh]);
  const [messages, setMessages] = useState([]);
  const [sessionSummary, setSessionSummary] = useState({});
  const [activePace, setActivePace] = useState(null);
  const [memoryMode, setMemoryMode] = useState('memory');
  const [modelTier, setModelTierState] = useState(() => {
    try {
      const saved = localStorage.getItem('shikshasetu_model_tier');
      return saved === 'smart' ? 'smart' : 'fast';
    } catch {
      return 'fast';
    }
  });
  const setModelTier = useCallback((tier) => {
    const next = tier === 'smart' ? 'smart' : 'fast';
    setModelTierState(next);
    try {
      localStorage.setItem('shikshasetu_model_tier', next);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const data = await chatApi.listSessions();
      const list = data.sessions || [];
      setSessions(list);
      return list;
    } catch (err) {
      setError(err.message);
      return [];
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const selectSession = useCallback(async (sessionId) => {
    clearPendingRefresh();
    activeSessionIdRef.current = sessionId;
    setActiveSessionId(sessionId);
    setError(null);
    if (!sessionId) {
      setMessages([]);
      setSessionSummary({});
      setActivePace(null);
      return;
    }
    setLoadingMessages(true);
    try {
      const detail = await chatApi.getSession(sessionId);
      if (activeSessionIdRef.current !== sessionId) return;
      setMessages(detail.messages || []);
      setSessionSummary(detail.summary_json || {});
      setActivePace(detail.pace || null);
    } catch (err) {
      if (activeSessionIdRef.current !== sessionId) return;
      setError(err.message);
      setMessages([]);
      setSessionSummary({});
      setActivePace(null);
    } finally {
      if (activeSessionIdRef.current === sessionId) {
        setLoadingMessages(false);
      }
    }
  }, [clearPendingRefresh]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const list = await fetchSessions();
      if (mounted && list.length > 0) {
        await selectSession(list[0].id);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fetchSessions, selectSession]);

  const createNewSession = useCallback(async () => {
    setError(null);
    try {
      const created = await chatApi.createSession('New Chat');
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      return created;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  const renameSession = useCallback(async (sessionId, newTitle) => {
    setError(null);
    try {
      const updated = await chatApi.renameSession(sessionId, newTitle);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const deleteSession = useCallback(
    async (sessionId) => {
      setError(null);
      try {
        await chatApi.deleteSession(sessionId);
        let nextId = null;
        setSessions((prev) => {
          const remaining = prev.filter((s) => s.id !== sessionId);
          if (activeSessionId === sessionId) {
            nextId = remaining.length > 0 ? remaining[0].id : null;
          }
          return remaining;
        });
        if (activeSessionId === sessionId) {
          await selectSession(nextId);
        }
      } catch (err) {
        setError(err.message);
      }
    },
    [activeSessionId, selectSession]
  );

  const sendMessage = useCallback(
    async (content) => {
      const text = content.trim();
      if (!text || sending) return false;
      setError(null);

      let targetId = activeSessionId;
      if (!targetId) {
        const created = await createNewSession();
        if (!created) return false;
        targetId = created.id;
      }

      const tempId = `temp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, session_id: targetId, role: 'user', content: text, created_at: new Date().toISOString() },
      ]);
      setSending(true);

      try {
        const res = await chatApi.sendMessage(targetId, text, memoryMode, modelTier);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempId),
          res.user_message,
          res.assistant_message,
        ]);
        if (res.pace) setActivePace(res.pace);
        // Refresh pace softly after background BKT update finishes (cancelled on switch/unmount).
        if (memoryMode === 'memory') {
          clearPendingRefresh();
          refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null;
            if (activeSessionIdRef.current !== targetId) return;
            chatApi
              .getSession(targetId)
              .then((detail) => {
                if (activeSessionIdRef.current !== targetId) return;
                if (detail?.pace) setActivePace(detail.pace);
                if (detail?.summary_json) setSessionSummary(detail.summary_json);
              })
              .catch(() => {});
          }, 2500);
        }
        setSessions((prev) => {
          const others = prev.filter((s) => s.id !== targetId);
          const current = prev.find((s) => s.id === targetId);
          if (!current) return prev;
          return [
            {
              ...current,
              title: res.session_title,
              message_count: (current.message_count || 0) + 2,
              updated_at: res.assistant_message.created_at,
            },
            ...others,
          ];
        });
        return true;
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError(err.message);
        return false;
      } finally {
        setSending(false);
      }
    },
    [activeSessionId, clearPendingRefresh, createNewSession, memoryMode, modelTier, sending]
  );

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  return {
    sessions,
    activeSession,
    activeSessionId,
    messages,
    sessionSummary,
    activePace,
    memoryMode,
    setMemoryMode,
    modelTier,
    setModelTier,
    loadingSessions,
    loadingMessages,
    sending,
    error,
    clearError: () => setError(null),
    selectSession,
    createNewSession,
    renameSession,
    deleteSession,
    sendMessage,
  };
}
