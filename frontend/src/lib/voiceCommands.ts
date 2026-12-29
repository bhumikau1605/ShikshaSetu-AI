import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import type { Notebook } from '@/types';

export type VoiceCommand =
  | { type: 'open'; to: string; label: string }
  | { type: 'read'; label: string }
  | { type: 'pause' | 'resume' | 'stop'; label: string }
  | { type: 'explain'; label: string }
  | { type: 'translate'; language: LanguageCode; label: string }
  | { type: 'flashcards' | 'quiz' | 'note' | 'visualise' | 'search'; label: string };

export const VOICE_EXAMPLES = [
  'Open my notebooks', 'Open Computer Networks', 'Read this page', 'Pause reading', 'Explain this',
  'Translate this into Kannada', 'Create flashcards from this', 'Start a quiz', 'Create a note', 'Open visualizer',
];

const SCREENS: [RegExp, string, string][] = [
  [/\bnotebooks\b/, '/notebooks', 'My Notebooks'],
  [/\bhome\b/, '/', 'Home'],
  [/\bflash ?cards\b/, '/flashcards', 'Flashcards'],
  [/\bnotes\b/, '/notes', 'Notes'],
  [/\b(visuali[sz]er|visual lab|diagrams)\b/, '/visualizer', 'Concept Visualizer'],
  [/\b(practice|quizzes)\b/, '/practice', 'Practice'],
  [/\bexplore\b/, '/explore', 'Explore'],
  [/\bprogress\b/, '/progress', 'Progress'],
  [/\bsettings\b/, '/settings', 'Settings'],
];

/**
 * Turns speech into one of a fixed list of commands, or null.
 * Nothing outside this list can run, and no command deletes anything.
 */
export function parseVoiceCommand(spoken: string, notebooks: Pick<Notebook, 'id' | 'title'>[], defaultLanguage: LanguageCode): VoiceCommand | null {
  const text = spoken.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (/\btranslate\b/.test(text)) {
    const language = LANGUAGES.find((item) => text.includes(item.name.toLowerCase())) ?? LANGUAGES.find((item) => item.code === defaultLanguage)!;
    return { type: 'translate', language: language.code, label: `Translate into ${language.name}` };
  }
  if (/\b(pause)\b/.test(text)) return { type: 'pause', label: 'Pause reading' };
  if (/\b(resume|continue) reading\b|^resume$/.test(text)) return { type: 'resume', label: 'Resume reading' };
  if (/\bstop( reading)?\b/.test(text)) return { type: 'stop', label: 'Stop reading' };
  if (/\bread (this|the|aloud|page|it)\b|^read$/.test(text)) return { type: 'read', label: 'Read aloud' };
  if (/\bexplain\b/.test(text)) return { type: 'explain', label: 'Explain the selected text' };
  if (/\b(create|make|generate)\b.*\bflash ?cards?\b/.test(text)) return { type: 'flashcards', label: 'Create flashcards' };
  if (/\b(start|create|make|take)\b.*\bquiz\b/.test(text)) return { type: 'quiz', label: 'Create a quiz' };
  if (/\b(create|make|write|new|save)\b.*\bnote\b/.test(text)) return { type: 'note', label: 'Create a note' };
  if (/\b(draw|visuali[sz]e|make a diagram|create a diagram)\b/.test(text)) return { type: 'visualise', label: 'Create a diagram' };
  if (/\bsearch\b/.test(text)) return { type: 'search', label: 'Open search' };
  if (/\b(open|go to|show)\b/.test(text)) {
    const wanted = text.replace(/.*?\b(open|go to|show)\b( me)?( my)?( the)?/, '').trim();
    const notebook = notebooks.find((item) => wanted.length > 2 && item.title.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').includes(wanted));
    if (notebook) return { type: 'open', to: `/notebooks/${notebook.id}`, label: `Open ${notebook.title}` };
    const screen = SCREENS.find(([pattern]) => pattern.test(text));
    if (screen) return { type: 'open', to: screen[1], label: `Open ${screen[2]}` };
  }
  return null;
}
