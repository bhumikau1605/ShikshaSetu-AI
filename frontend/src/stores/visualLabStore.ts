import { create } from 'zustand';
import type { Edge, Node } from '@xyflow/react';

export type LabNode = Node<{ label: string; detail: string }>;

export interface LabDiagram {
  nodes: LabNode[];
  edges: Edge[];
}

interface VisualLabState {
  diagrams: Record<string, LabDiagram>;
  saveDiagram: (notebookId: string, diagram: LabDiagram) => void;
}

export const useVisualLabStore = create<VisualLabState>((set) => ({
  diagrams: {},
  saveDiagram: (notebookId, diagram) =>
    set((state) => ({ diagrams: { ...state.diagrams, [notebookId]: diagram } })),
}));
