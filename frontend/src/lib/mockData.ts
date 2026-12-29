import type { Notebook, Source, Note, Message, Difficulty, AIResponse } from '@/types';

const NOTEBOOKS: Notebook[] = [
  {
    id: 'nb-1',
    title: 'Biology 101 — Cell Biology',
    description: 'Introduction to cell structure, function, and division',
    sourceCount: 3,
    noteCount: 12,
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-27T14:30:00Z',
    color: 'cobalt',
  },
  {
    id: 'nb-2',
    title: 'World History — Modern Era',
    description: 'Industrial revolution through contemporary global politics',
    sourceCount: 2,
    noteCount: 8,
    createdAt: '2026-12-15T09:00:00Z',
    updatedAt: '2026-12-26T11:15:00Z',
    color: 'lime',
  },
  {
    id: 'nb-3',
    title: 'Computer Science — Algorithms',
    description: 'Data structures, sorting, and graph algorithms',
    sourceCount: 4,
    noteCount: 15,
    createdAt: '2026-12-10T08:00:00Z',
    updatedAt: '2026-12-25T16:45:00Z',
    color: 'apricot',
  },
];

const SOURCES: Source[] = [
  {
    id: 'src-1',
    notebookId: 'nb-1',
    title: 'Cell Structure and Function.pdf',
    type: 'pdf',
    pageCount: 45,
    status: 'ready',
    createdAt: '2026-12-20T10:30:00Z',
  },
  {
    id: 'src-2',
    notebookId: 'nb-1',
    title: 'Mitosis and Meiosis.pdf',
    type: 'pdf',
    pageCount: 28,
    status: 'ready',
    createdAt: '2026-12-21T11:00:00Z',
  },
  {
    id: 'src-3',
    notebookId: 'nb-2',
    title: 'The Industrial Revolution.pdf',
    type: 'pdf',
    pageCount: 52,
    status: 'ready',
    createdAt: '2026-12-15T09:30:00Z',
  },
];

const NOTES: Note[] = [
  {
    id: 'note-1',
    notebookId: 'nb-1',
    sourceId: 'src-1',
    title: 'Cell membrane composition',
    content: 'The cell membrane is composed of a phospholipid bilayer with embedded proteins.',
    createdAt: '2026-12-22T14:00:00Z',
    updatedAt: '2026-12-22T14:00:00Z',
  },
  {
    id: 'note-2',
    notebookId: 'nb-1',
    sourceId: 'src-2',
    title: 'Stages of mitosis',
    content: 'Prophase, metaphase, anaphase, telophase — key events in each phase.',
    createdAt: '2026-12-23T10:15:00Z',
    updatedAt: '2026-12-23T10:15:00Z',
  },
];

const MESSAGES: Message[] = [
  {
    id: 'msg-1',
    role: 'assistant',
    content:
      'Welcome to your Biology 101 notebook. I can help you understand cell biology concepts from your uploaded sources. What would you like to explore?',
    citations: [],
    createdAt: '2026-12-27T14:00:00Z',
  },
];

export const mockData = {
  notebooks: NOTEBOOKS,
  sources: SOURCES,
  notes: NOTES,
  messages: MESSAGES,
};

export const mockApi = {
  listNotebooks: async (): Promise<Notebook[]> => {
    await new Promise((r) => setTimeout(r, 300));
    return NOTEBOOKS;
  },
  getNotebook: async (id: string): Promise<Notebook | null> => {
    await new Promise((r) => setTimeout(r, 200));
    return NOTEBOOKS.find((n) => n.id === id) || null;
  },
  createNotebook: async (title: string): Promise<Notebook> => {
    await new Promise((r) => setTimeout(r, 400));
    const notebook: Notebook = {
      id: `nb-${Date.now()}`,
      title,
      sourceCount: 0,
      noteCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    NOTEBOOKS.push(notebook);
    return notebook;
  },
  updateNotebook: async (id: string, updates: Partial<Notebook>): Promise<Notebook> => {
    await new Promise((r) => setTimeout(r, 200));
    const idx = NOTEBOOKS.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Notebook not found');
    NOTEBOOKS[idx] = { ...NOTEBOOKS[idx], ...updates };
    return NOTEBOOKS[idx];
  },
  deleteNotebook: async (id: string): Promise<void> => {
    await new Promise((r) => setTimeout(r, 300));
    const idx = NOTEBOOKS.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('Notebook not found');
    NOTEBOOKS.splice(idx, 1);
  },
  listSources: async (notebookId: string): Promise<Source[]> => {
    await new Promise((r) => setTimeout(r, 200));
    return SOURCES.filter((s) => s.notebookId === notebookId);
  },
  uploadSource: async (file: File, notebookId: string): Promise<Source> => {
    await new Promise((r) => setTimeout(r, 800));
    const source: Source = {
      id: `src-${Date.now()}`,
      notebookId,
      title: file.name,
      type: 'pdf',
      pageCount: Math.floor(Math.random() * 50) + 10,
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
    SOURCES.push(source);
    return source;
  },
  deleteSource: async (id: string): Promise<void> => {
    await new Promise((r) => setTimeout(r, 300));
    const idx = SOURCES.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Source not found');
    SOURCES.splice(idx, 1);
  },
  askAI: async (
    _notebookId: string,
    question: string,
    difficulty: Difficulty,
    sourceIds?: string[]
  ): Promise<AIResponse> => {
    await new Promise((r) => setTimeout(r, 1200));
    const responses: Record<string, string> = {
      beginner: `Based on your materials, here's a simple explanation: ${question}. In easy terms, this means the core idea is about understanding the basic building blocks of the topic.`,
      intermediate: `Looking at your sources, ${question} connects to several key concepts. The relationship involves multiple factors working together, as detailed in your uploaded materials.`,
      advanced: `From an advanced perspective, ${question} requires synthesizing multiple theoretical frameworks presented across your sources. The implications extend to broader applications in the field.`,
    };
    return {
      answer: responses[difficulty],
      citations: [
        { page: 3, sourceId: sourceIds?.[0] || 'src-1' },
        { page: 7, sourceId: sourceIds?.[1] || 'src-2' },
      ],
      followUps: [
        'Can you explain this in more detail?',
        'What are the key takeaways?',
        'How does this relate to other topics?',
      ],
    };
  },
};
