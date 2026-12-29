import type { Notebook, Source, Note } from '@/types';

const NOTEBOOKS: Notebook[] = [
  {
    id: 'nb-4',
    isSample: true,
    title: 'Computer Networks',
    subject: 'Engineering',
    description: 'Layers, protocols and how data finds its way',
    sourceCount: 2,
    noteCount: 2,
    createdAt: '2026-12-22T09:00:00Z',
    updatedAt: '2026-12-28T09:20:00Z',
    color: 'forest',
  },
  {
    id: 'nb-1',
    isSample: true,
    title: 'Biology 101 — Cell Biology',
    subject: 'Science',
    description: 'Introduction to cell structure, function, and division',
    sourceCount: 3,
    noteCount: 12,
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-27T14:30:00Z',
    color: 'apricot',
  },
  {
    id: 'nb-2',
    isSample: true,
    title: 'World History — Modern Era',
    subject: 'Humanities',
    description: 'Industrial revolution through contemporary global politics',
    sourceCount: 2,
    noteCount: 8,
    createdAt: '2026-12-15T09:00:00Z',
    updatedAt: '2026-12-26T11:15:00Z',
    color: 'lime',
  },
  {
    id: 'nb-3',
    isSample: true,
    title: 'Computer Science — Algorithms',
    subject: 'Engineering',
    description: 'Data structures, sorting, and graph algorithms',
    sourceCount: 4,
    noteCount: 15,
    createdAt: '2026-12-10T08:00:00Z',
    updatedAt: '2026-12-25T16:45:00Z',
    color: 'ink',
  },
];

const SAMPLES = `${import.meta.env.BASE_URL}samples/`;

const SOURCES: Source[] = [
  {
    id: 'src-4',
    isSample: true,
    notebookId: 'nb-4',
    title: 'Transport Layer.pdf',
    type: 'pdf',
    fileUrl: `${SAMPLES}transport-layer.pdf`,
    pageCount: 4,
    status: 'ready',
    createdAt: '2026-12-22T09:04:00Z',
  },
  {
    id: 'src-1',
    isSample: true,
    notebookId: 'nb-1',
    title: 'Cell Structure and Function.pdf',
    type: 'pdf',
    fileUrl: `${SAMPLES}cell-structure.pdf`,
    pageCount: 2,
    status: 'ready',
    createdAt: '2026-12-22T09:01:00Z',
  },
  {
    id: 'src-3',
    isSample: true,
    notebookId: 'nb-2',
    title: 'The Industrial Revolution.pdf',
    type: 'pdf',
    fileUrl: `${SAMPLES}industrial-revolution.pdf`,
    pageCount: 2,
    status: 'ready',
    createdAt: '2026-12-22T09:03:00Z',
  },
  {
    id: 'src-6',
    isSample: true,
    notebookId: 'nb-3',
    title: 'Sorting and Searching.pdf',
    type: 'pdf',
    fileUrl: `${SAMPLES}sorting-searching.pdf`,
    pageCount: 2,
    status: 'ready',
    createdAt: '2026-12-22T09:06:00Z',
  },
];

const NOTES: Note[] = [
  {
    id: 'note-3',
    isSample: true,
    notebookId: 'nb-4',
    sourceId: 'src-4',
    title: 'Three-way handshake',
    content: 'SYN, SYN-ACK, ACK. Both sides confirm starting sequence numbers before any data moves.',
    createdAt: '2026-12-24T10:03:00Z',
    updatedAt: '2026-12-24T10:03:00Z',
  },
  {
    id: 'note-4',
    isSample: true,
    notebookId: 'nb-4',
    sourceId: 'src-4',
    title: 'TCP or UDP?',
    content: 'TCP for complete, ordered delivery. UDP when low delay matters more.',
    createdAt: '2026-12-24T10:04:00Z',
    updatedAt: '2026-12-24T10:04:00Z',
  },
  {
    id: 'note-5',
    isSample: true,
    notebookId: 'nb-3',
    sourceId: 'src-6',
    title: 'Binary search',
    content: 'Works only on sorted data. Halves the range each step, so it takes O(log n).',
    createdAt: '2026-12-24T10:05:00Z',
    updatedAt: '2026-12-24T10:05:00Z',
  },
  {
    id: 'note-1',
    isSample: true,
    notebookId: 'nb-1',
    sourceId: 'src-1',
    title: 'Cell membrane composition',
    content: 'The cell membrane is composed of a phospholipid bilayer with embedded proteins.',
    createdAt: '2026-12-22T14:00:00Z',
    updatedAt: '2026-12-22T14:00:00Z',
  },
  {
    id: 'note-2',
    isSample: true,
    notebookId: 'nb-1',
    sourceId: 'src-1',
    title: 'Stages of mitosis',
    content: 'Prophase, metaphase, anaphase, telophase — key events in each phase.',
    createdAt: '2026-12-23T10:15:00Z',
    updatedAt: '2026-12-23T10:15:00Z',
  },
];

/** Example content for a first launch. Everything here is marked as a sample in the interface. */
export const mockData = {
  notebooks: NOTEBOOKS,
  sources: SOURCES,
  notes: NOTES,
};

export const mockApi = {
  uploadSource: async (file: File, notebookId: string): Promise<Source> => {
    await new Promise((r) => setTimeout(r, 800));
    return {
      id: `src-${Date.now()}`,
      notebookId,
      title: file.name,
      type: 'pdf',
      size: file.size,
      status: 'ready',
      createdAt: new Date().toISOString(),
    };
  },
};
