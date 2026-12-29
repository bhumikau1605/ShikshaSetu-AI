import { pdfjs, setPdfWorker } from '@/lib/pdf';
import { pageParagraphs } from '@/lib/pdfText';
import { cleanText, isCommonWord } from '@/lib/textTools';
import type { Card, Deck, Note, Source } from '@/types';

/**
 * Finds the ideas that run through a student's documents, notes and flashcards.
 * It only counts words and phrases in their own text. No AI is involved.
 */

export interface Passage {
  id: string;
  kind: 'document' | 'note' | 'card';
  notebookId: string;
  /** The document, note or deck it comes from. */
  itemId: string;
  title: string;
  page?: number;
  text: string;
}

export interface Idea {
  id: string;
  label: string;
  passages: Passage[];
  notebookIds: string[];
  /** Other ideas found in the same passages, closest first. */
  related: string[];
}

/** Very long documents are read up to this page, so Explore stays quick. */
export const MAX_PAGES = 60;
const MAX_IDEAS = 60;

/** Everyday words that say little about a subject on their own. */
const FILLER = new Set(
  'number numbers takes taken works worked working twenty thirty hundred thousand million billion item items moved moves moving store stored range side sides agree confirm confirmed starting started release released usable half halves example examples different several important usually called using various large small larger smaller great better possible certain means result results change changes changed become became begin began again above below chapter figure table page section following including within across around along people thing things place point points time times year years long short high higher lower first second third last next according therefore however complete completed matter matters receive received'.split(' ')
);

const documents = new Map<string, Promise<Passage[]>>();

async function readDocument(source: Source): Promise<Passage[]> {
  setPdfWorker();
  const task = pdfjs.getDocument({ url: source.fileUrl! });
  try {
    const pdf = await task.promise;
    const passages: Passage[] = [];
    for (let page = 1; page <= Math.min(pdf.numPages, MAX_PAGES); page += 1) {
      (await pageParagraphs(pdf, page)).forEach(({ text }, i) => {
        // Short lines are page numbers, headers and labels.
        if (text.length > 40) {
          passages.push({ id: `${source.id}:${page}:${i}`, kind: 'document', notebookId: source.notebookId, itemId: source.id, title: source.title, page, text });
        }
      });
    }
    return passages;
  } finally {
    void task.destroy();
  }
}

/** Text of a document, read once per visit. */
export function documentPassages(source: Source): Promise<Passage[]> {
  if (source.type !== 'pdf' || !source.fileUrl) return Promise.resolve([]);
  if (!documents.has(source.id)) {
    const reading = readDocument(source);
    documents.set(source.id, reading);
    reading.catch(() => documents.delete(source.id));
  }
  return documents.get(source.id)!;
}

export const notePassages = (notes: Note[]): Passage[] =>
  notes.filter((note) => note.content.trim() && note.origin !== 'translation').map((note) => ({
    id: note.id, kind: 'note', notebookId: note.notebookId, itemId: note.id, title: note.title, text: cleanText(note.content),
  }));

export function cardPassages(cards: Card[], decks: Deck[]): Passage[] {
  const byId = new Map(decks.map((deck) => [deck.id, deck]));
  return cards.flatMap((card) => {
    const deck = byId.get(card.deckId);
    return deck ? [{ id: card.id, kind: 'card' as const, notebookId: deck.notebookId, itemId: deck.id, title: deck.title, text: cleanText(`${card.front} ${card.back}`) }] : [];
  });
}

/** Treats "cells" and "cell" as one word. */
const base = (word: string) => {
  const lower = word.toLowerCase();
  if (/ies$/.test(lower) && lower.length > 5) return `${lower.slice(0, -3)}y`;
  return /[^siu]s$/.test(lower) && lower.length > 4 ? lower.slice(0, -1) : lower;
};

interface Candidate {
  forms: Map<string, number>;
  passages: Set<Passage>;
  count: number;
}

function add(found: Map<string, Candidate>, key: string, form: string, passage: Passage) {
  const entry = found.get(key) ?? { forms: new Map<string, number>(), passages: new Set<Passage>(), count: 0 };
  entry.forms.set(form, (entry.forms.get(form) ?? 0) + 1);
  entry.passages.add(passage);
  entry.count += 1;
  found.set(key, entry);
}

export function findIdeas(passages: Passage[]): Idea[] {
  const words = new Map<string, Candidate>();
  const phrases = new Map<string, Candidate>();
  for (const passage of passages) {
    // Punctuation ends a phrase, so words from two sentences are never joined.
    for (const part of passage.text.split(/[^\p{L}\p{M}\p{N}\s-]+/u)) {
      let previous = '';
      for (const word of part.split(/\s+/)) {
        const isAcronym = word.length > 1 && word === word.toUpperCase() && /^\p{L}+$/u.test(word);
        const useful = /^\p{L}[\p{L}\p{M}\p{N}-]*$/u.test(word) && !isCommonWord(word.toLowerCase()) && (!FILLER.has(word.toLowerCase()) || Boolean(previous)) && (isAcronym || word.length > 3);
        if (!useful) {
          previous = '';
          continue;
        }
        if ((isAcronym || word.length > 4) && !FILLER.has(word.toLowerCase())) add(words, base(word), word, passage);
        if (previous) add(phrases, `${base(previous)} ${base(word)}`, `${previous} ${word}`, passage);
        previous = word;
      }
    }
  }

  const kept = new Map<string, Candidate>();
  const isInside = (inner: Candidate, outer: Candidate) => [...inner.passages].every((passage) => outer.passages.has(passage));
  for (const [key, phrase] of [...phrases].sort((a, b) => b[1].passages.size - a[1].passages.size)) {
    if (phrase.passages.size < 2) continue;
    // "Starting sequence" is only a piece of "sequence numbers" when it never appears without it.
    const piece = [...kept].some(([other, larger]) => other.split(' ').some((word) => key.split(' ').includes(word)) && isInside(phrase, larger));
    if (!piece) kept.set(key, phrase);
  }
  for (const [key, word] of words) {
    if (word.passages.size < 2) continue;
    // "Binary" adds nothing when it is nearly always part of "binary search".
    const covered = [...kept].some(([other, phrase]) => other.includes(' ') && other.split(' ').includes(key) && phrase.passages.size >= word.passages.size * 0.6);
    if (!covered) kept.set(key, word);
  }

  const notebooksOf = (entry: Candidate) => [...new Set([...entry.passages].map((passage) => passage.notebookId))];
  const score = (key: string, entry: Candidate) =>
    entry.passages.size * (key.includes(' ') ? 2.2 : 1) + new Set([...entry.passages].map((passage) => passage.kind)).size + (notebooksOf(entry).length - 1) * 2;
  const ranked = [...kept].sort((a, b) => score(...b) - score(...a) || a[0].localeCompare(b[0]));

  // Every notebook gets a fair share, so one long document cannot fill the list.
  const share = Math.ceil(MAX_IDEAS / Math.max(1, new Set(passages.map((passage) => passage.notebookId)).size));
  const used = new Map<string, number>();
  const chosen = ranked.filter(([, entry]) => {
    const inside = notebooksOf(entry);
    if (inside.every((id) => (used.get(id) ?? 0) >= share)) return false;
    inside.forEach((id) => used.set(id, (used.get(id) ?? 0) + 1));
    return true;
  });

  return chosen.map(([id, entry]) => {
    const form = [...entry.forms].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    // A capital at the start of a sentence is not part of the word.
    const lower = entry.forms.get(form.toLowerCase());
    const related = chosen
      .map(([other, candidate]) => ({ other, shared: [...candidate.passages].filter((passage) => entry.passages.has(passage)).length }))
      .filter(({ other, shared }) => other !== id && shared > 0 && !other.split(' ').some((word) => id.split(' ').includes(word)))
      .sort((a, b) => b.shared - a.shared)
      .slice(0, 7)
      .map(({ other }) => other);
    return { id, label: lower ? form.toLowerCase() : form, passages: [...entry.passages], notebookIds: notebooksOf(entry), related };
  });
}

/** Splits text around an idea, so the matching words can be marked. Odd items are matches. */
export function splitAround(text: string, idea: Idea): string[] {
  const pattern = idea.id.split(' ').map((word) => `${word.replace(/y$/, '(?:y|ies)').replace(/[-]/g, '\\-')}s?`).join('\\s+');
  return text.split(new RegExp(`(?<![\\p{L}])(${pattern})(?![\\p{L}])`, 'giu')).filter((part, i, all) => part !== undefined && !(all.length === 1 && i > 0));
}
