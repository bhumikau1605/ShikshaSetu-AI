import type { Edge, Node } from '@xyflow/react';
import { createCollection } from '@/stores/createCollection';

export type NodeTone = 'main' | 'step' | 'detail' | 'note';
export type LabNode = Node<{ label: string; detail: string; tone: NodeTone }>;
export type DiagramKind =
  | 'concept' | 'mindmap' | 'flowchart' | 'process' | 'sequence' | 'timeline' | 'comparison' | 'architecture';

export interface LabDiagram {
  id: string;
  notebookId: string;
  title: string;
  kind: DiagramKind;
  nodes: LabNode[];
  edges: Edge[];
  updatedAt: string;
  isSample?: boolean;
}

export const useDiagramStore = createCollection<LabDiagram>();
