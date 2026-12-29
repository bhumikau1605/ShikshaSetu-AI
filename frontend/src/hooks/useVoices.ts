import { useEffect, useState } from 'react';
import type { LanguageCode } from '@/lib/languages';
import { voicesFor } from '@/stores/speechStore';

/** Voices for a language. Browsers load them late, so this updates when they arrive. */
export function useVoices(language: LanguageCode) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const refresh = () => setVoices(voicesFor(language));
    refresh();
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', refresh);
  }, [language]);
  return voices;
}
