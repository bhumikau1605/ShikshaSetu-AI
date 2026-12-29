import { useCallback, useEffect, useState } from 'react';
import type { LanguageCode } from '@/lib/languages';
import { translationService, type EngineStatus } from '@/services/translation';

/** Whether a language can translate any text, and a way to turn it on. */
export function useTranslationStatus(language: LanguageCode) {
  const [status, setStatus] = useState<EngineStatus | 'checking'>('checking');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  const check = useCallback(() => {
    let active = true;
    translationService.status(language).then((next) => active && setStatus(next)).catch(() => active && setStatus('unavailable'));
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    setStatus('checking');
    setError('');
    return check();
  }, [check]);

  const turnOn = async () => {
    setError('');
    setProgress(0);
    try {
      await translationService.turnOn(language, setProgress);
      setStatus('ready');
      return true;
    } catch (cause) {
      const name = cause instanceof Error ? cause.name : '';
      setError(
        name === 'NotAllowedError' ? 'The browser did not allow the download. Press the button again.'
          : name === 'NotSupportedError' ? 'This device cannot add the language. It may be short of storage, or blocked by an administrator.'
            : 'The download did not finish. Check your connection and try again.'
      );
      return false;
    } finally {
      setProgress(null);
    }
  };

  return { status, progress, error, turnOn };
}
