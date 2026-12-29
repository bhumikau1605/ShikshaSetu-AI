import type { Question } from '@/types';

/**
 * Simple rules that work on the student's own text without any AI.
 * They pick out sentences and terms; they never write new facts.
 */

const STOP = new Set(
  'about after again also although always among because been before being between both cannot could does during each either every first from have having here however into itself just less like made make many more most much must need never often only other over part same second should since some still such than that their them then there these they this those three through under until upon usually very were what when where which while whose will with within without would your are and the for its not but was has had one two may can own our out who why how all any few let such used uses using called known'.split(' ')
);

export const isCommonWord = (word: string) => STOP.has(word);

export const cleanText = (text: string) => text.replace(/\s+/g, ' ').trim();

export function splitSentences(text: string): string[] {
  return (cleanText(text).match(/[^.!?।]+[.!?।]+(?=\s|$)|[^.!?।]+$/g) ?? []).map((part) => part.trim()).filter((part) => part.length > 1);
}

/** The most repeated meaningful words, with names and longer words favoured. */
export function keyTerms(text: string, limit = 8): string[] {
  const seen = new Map<string, { word: string; score: number }>();
  splitSentences(text).forEach((sentence) => {
    (sentence.match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) ?? []).forEach((word, i) => {
      const key = word.toLowerCase();
      if (STOP.has(key) || (word.length < 5 && word !== word.toUpperCase())) return;
      const isName = i > 0 && word[0] !== word[0].toLowerCase();
      const entry = seen.get(key) ?? { word: isName ? word : word === word.toUpperCase() ? word : key, score: 0 };
      entry.score += 1 + (isName ? 0.8 : 0) + Math.min(word.length, 12) / 14;
      seen.set(key, entry);
    });
  });
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, limit).map((entry) => entry.word);
}

/** Returns the sentences that contain the most key terms, in their original order. */
export function pickSentences(text: string, count: number): string[] {
  const terms = keyTerms(text, 10).map((term) => term.toLowerCase());
  const sentences = splitSentences(text).filter((sentence) => sentence.length > 25);
  const score = (sentence: string) => terms.filter((term) => sentence.toLowerCase().includes(term)).length / Math.sqrt(sentence.length);
  const best = new Set([...sentences].sort((a, b) => score(b) - score(a)).slice(0, count));
  return sentences.filter((sentence) => best.has(sentence));
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function blanks(text: string, count: number) {
  const terms = keyTerms(text, 24);
  const used = new Set<string>();
  return pickSentences(text, count * 2).flatMap((sentence) => {
    const term = terms.find((word) => !used.has(word) && new RegExp(`(?<![\\p{L}-])${escapeRegExp(word)}(?![\\p{L}-])`, 'iu').test(sentence));
    if (!term) return [];
    used.add(term);
    return [{ sentence, term, gap: sentence.replace(new RegExp(`(?<![\\p{L}-])${escapeRegExp(term)}(?![\\p{L}-])`, 'iu'), '______') }];
  }).slice(0, count);
}

/** Fill-in-the-blank cards taken word for word from the text. */
export const clozeCards = (text: string, count = 6): [front: string, back: string][] =>
  blanks(text, count).map(({ gap, term }) => [gap, term]);

export function clozeQuestions(text: string, count = 5): Omit<Question, 'id'>[] {
  const terms = keyTerms(text, 24);
  return blanks(text, count).flatMap(({ sentence, term, gap }, i): Omit<Question, 'id'>[] => {
    const others = terms.filter((word) => word !== term && !sentence.toLowerCase().includes(word.toLowerCase())).slice(i, i + 3);
    if (i % 3 === 2 || others.length < 2) {
      return [{ kind: 'short', prompt: gap, options: [], answer: term, keywords: [term.toLowerCase()], explanation: sentence }];
    }
    return [{ kind: 'choice', prompt: gap, options: [term, ...others], answer: term, explanation: sentence }];
  });
}
