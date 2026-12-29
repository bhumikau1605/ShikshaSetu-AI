import { createCollection } from '@/stores/createCollection';
import type { Annotation, Attempt, Card, Deck, Message, Quiz } from '@/types';

export const useAnnotationStore = createCollection<Annotation>();
export const useMessageStore = createCollection<Message & { notebookId: string }>();
export const useDeckStore = createCollection<Deck>();
export const useCardStore = createCollection<Card>();
export const useQuizStore = createCollection<Quiz>();
export const useAttemptStore = createCollection<Attempt>();
