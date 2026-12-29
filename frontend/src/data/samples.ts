import { TOPICS } from '@/data/topics';
import { mockData } from '@/lib/mockData';
import { fromTopicDiagram } from '@/services/ai';
import type { LabDiagram } from '@/stores/visualLabStore';
import type { Card, Deck, Quiz } from '@/types';

const CREATED = '2026-12-24T09:00:00Z';
const notebookOf = (sourceId: string) => mockData.sources.find((source) => source.id === sourceId)?.notebookId ?? 'nb-4';
const starters = TOPICS.filter((topic) => ['handshake', 'mitochondria', 'search'].includes(topic.id));

/** Decks, quizzes and diagrams that go with the sample notebooks. */
export const sampleDecks: Deck[] = starters.map((topic) => ({
  id: `deck-${topic.id}`, notebookId: notebookOf(topic.sourceId), title: topic.title, tags: ['sample'], createdAt: CREATED, isSample: true,
}));

export const sampleCards: Card[] = starters.flatMap((topic) =>
  topic.cards.map(([front, back], i) => ({
    id: `card-${topic.id}-${i}`, deckId: `deck-${topic.id}`, front, back, step: 0, dueAt: CREATED, history: [], createdAt: CREATED,
  }))
);

export const sampleQuizzes: Quiz[] = starters.map((topic) => ({
  id: `quiz-${topic.id}`, notebookId: notebookOf(topic.sourceId), title: topic.title, basis: 'sample', createdAt: CREATED, isSample: true,
  questions: topic.questions.map((question, i) => ({ ...question, id: `quiz-${topic.id}-${i}` })),
}));

export const sampleDiagrams: LabDiagram[] = starters.map((topic) => {
  const { basis: _basis, ...diagram } = fromTopicDiagram(topic);
  return { ...diagram, id: `diagram-${topic.id}`, notebookId: notebookOf(topic.sourceId), updatedAt: CREATED, isSample: true };
});
