export type Notebook = {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  sourceCount: number;
  noteCount: number;
  color?: string;
};

export type Source = {
  id: string;
  notebookId: string;
  title: string;
  type: 'pdf' | 'text' | 'url';
  fileUrl?: string;
  pageCount?: number;
  status: 'uploading' | 'processing' | 'ready' | 'error';
  progress?: number;
  createdAt: string;
};

export type Note = {
  id: string;
  notebookId: string;
  sourceId?: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

export type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Array<{ page: number; sourceId: string }>;
  createdAt: string;
};

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type AIResponse = {
  answer: string;
  citations: Array<{ page: number; sourceId: string }>;
  followUps: string[];
};

export type DiagramNode = {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: { label: string; description?: string };
};

export type DiagramEdge = {
  id: string;
  source: string;
  target: string;
  label?: string;
};

export type ProgressStat = {
  label: string;
  value: string | number;
  delta?: string;
};
