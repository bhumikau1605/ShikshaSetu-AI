import { findTopic, topicById, TOPICS, type Topic } from '@/data/topics';
import { cleanText, clozeCards, clozeQuestions, keyTerms, pickSentences, splitSentences } from '@/lib/textTools';
import { newId } from '@/stores/createCollection';
import type { LabDiagram, LabNode } from '@/stores/visualLabStore';
import type { AIResponse, AnswerBasis, Citation, Question } from '@/types';

export type StudyAction = 'ask' | 'explain' | 'simplify' | 'summarise' | 'example';

export interface StudyContext {
  /** The selected passage, or other text to work from. */
  passage?: string;
  sourceId?: string;
  page?: number;
  /** Sources in this notebook. Answers only cite these. */
  sourceIds: string[];
}

export interface Generated<T> {
  title: string;
  basis: AnswerBasis;
  items: T[];
}

/** Replace `mockAI` with a class that calls a real service. The interface stays the same. */
export interface AIService {
  answer: (action: StudyAction, question: string, context: StudyContext) => Promise<AIResponse>;
  flashcards: (text: string) => Promise<Generated<[front: string, back: string]>>;
  quiz: (text: string) => Promise<Generated<Question>>;
  diagram: (text: string) => Promise<Pick<LabDiagram, 'title' | 'kind' | 'nodes' | 'edges'> & { basis: AnswerBasis }>;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const titleFrom = (text: string) => {
  const words = cleanText(text).split(' ');
  return words.slice(0, 7).join(' ') + (words.length > 7 ? '…' : '');
};

const FOLLOW_UP: Record<string, string> = {
  'Why are three messages needed, not two?':
    'With two messages, the client knows that both directions work, but the server does not. It has sent its starting number and never learned whether it arrived. **The third message is that confirmation.**',
  'What is the difference between flow control and congestion control?':
    '**Flow control** stops a fast sender from overwhelming a slow *receiver*. **Congestion control** stops all senders together from overwhelming the *network* between them.',
  'Why must the data be sorted?':
    'Binary search throws away half the list after one comparison. That is only safe if everything on one side is smaller and everything on the other is larger.',
};

function fromTopic(topic: Topic, action: StudyAction, question: string, sourceIds: string[]): AIResponse {
  const citations: Citation[] = sourceIds.includes(topic.sourceId) ? [{ sourceId: topic.sourceId, page: topic.page }] : [];
  const shared = { basis: 'sample' as const, topicId: topic.id, citations, followUps: topic.followUps.filter((item) => item !== question) };
  if (FOLLOW_UP[question]) return { ...shared, content: FOLLOW_UP[question] };
  if (action === 'simplify') return { ...shared, content: topic.levels.beginner };
  if (action === 'summarise') return { ...shared, content: topic.summary };
  if (action === 'example' || /\bexample\b/i.test(question)) return { ...shared, content: topic.example };
  return { ...shared, content: topic.levels.intermediate, levels: topic.levels };
}

function fromRules(action: StudyAction, context: StudyContext): AIResponse {
  const passage = cleanText(context.passage ?? '');
  const citations = context.sourceId && context.page ? [{ sourceId: context.sourceId, page: context.page }] : [];
  if (action === 'summarise' && splitSentences(passage).length > 1) {
    const lines = pickSentences(passage, 3).map((sentence) => `- ${sentence}`).join('\n');
    return { basis: 'rules', citations, followUps: [], content: `The sentences that carry the most key terms:\n\n${lines}` };
  }
  const terms = keyTerms(passage, 5);
  return {
    basis: 'none',
    citations,
    followUps: TOPICS.filter((topic) => context.sourceIds.includes(topic.sourceId)).slice(0, 2).map((topic) => topic.followUps[0]),
    content: passage
      ? `I can't explain this passage yet. That needs a real AI service, and this version only has prepared answers for the sample documents.\n\nYou can still **highlight it, save it as a note, listen to it, or turn it into flashcards or a quiz**.${terms.length ? ` Key terms here: ${terms.join(', ')}.` : ''}`
      : "I don't have a prepared answer for that. This version isn't connected to a real AI service yet, so I'd rather say so than guess.",
  };
}

const fromTopicDiagram = (topic: Topic) => ({
  basis: 'sample' as const,
  title: topic.diagram.title,
  kind: topic.diagram.kind,
  nodes: topic.diagram.nodes.map(([id, label, detail, tone, x, y]): LabNode => ({ id, type: 'idea', position: { x, y }, data: { label, detail, tone } })),
  edges: topic.diagram.edges.map(([source, target, label], i) => ({ id: `e${i}`, source, target, label })),
});

const mockAI: AIService = {
  async answer(action, question, context) {
    await pause(650);
    // A question is matched first. Words like "this" fall back to the selected passage.
    const topic = (action === 'ask' ? findTopic(question) : undefined) ?? findTopic(context.passage ?? '');
    const known = Object.keys(FOLLOW_UP).includes(question) ? TOPICS.find((item) => item.followUps.includes(question)) : undefined;
    const match = known ?? topic;
    return match ? fromTopic(match, action, question, context.sourceIds) : fromRules(action, context);
  },

  async flashcards(text) {
    await pause(500);
    const topic = findTopic(text);
    if (topic) return { title: topic.title, basis: 'sample', items: topic.cards };
    return { title: titleFrom(text), basis: 'rules', items: clozeCards(text) };
  },

  async quiz(text) {
    await pause(500);
    const topic = findTopic(text);
    const items = topic ? topic.questions : clozeQuestions(text);
    return {
      title: topic?.title ?? titleFrom(text),
      basis: topic ? 'sample' : 'rules',
      items: items.map((item) => ({ ...item, id: newId('q') })),
    };
  },

  async diagram(text) {
    await pause(500);
    const topic = findTopic(text);
    if (topic) return fromTopicDiagram(topic);
    const [centre = titleFrom(text), ...terms] = keyTerms(text, 7);
    const sentences = splitSentences(text);
    const detail = (term: string) => sentences.find((item) => item.toLowerCase().includes(term.toLowerCase())) ?? 'Add an explanation.';
    const nodes: LabNode[] = [
      { id: 'centre', type: 'idea', position: { x: 260, y: 190 }, data: { label: centre, detail: detail(centre), tone: 'main' } },
      ...terms.map((term, i): LabNode => {
        const angle = (i / terms.length) * Math.PI * 2 - Math.PI / 2;
        return { id: `term-${i}`, type: 'idea', position: { x: 260 + Math.cos(angle) * 290, y: 190 + Math.sin(angle) * 190 }, data: { label: term, detail: detail(term), tone: 'step' } };
      }),
    ];
    return { basis: 'rules', title: `${centre} map`, kind: 'mindmap', nodes, edges: terms.map((_, i) => ({ id: `e${i}`, source: 'centre', target: `term-${i}` })) };
  },
};

export const aiService: AIService = mockAI;
export { fromTopicDiagram, topicById };
