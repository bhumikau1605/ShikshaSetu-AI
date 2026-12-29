import type { Edge } from '@xyflow/react';
import type { DiagramKind, LabNode, NodeTone } from '@/stores/visualLabStore';

type Shape = [id: string, label: string, tone: NodeTone, x: number, y: number];

const build = (shapes: Shape[], links: [string, string, string?][]): { nodes: LabNode[]; edges: Edge[] } => ({
  nodes: shapes.map(([id, label, tone, x, y]) => ({ id, type: 'idea', position: { x, y }, data: { label, detail: '', tone } })),
  edges: links.map(([source, target, label], i) => ({ id: `e${i}`, source, target, label })),
});

/** Starting points for a new diagram. */
export const TEMPLATES: { kind: DiagramKind; label: string; make: () => { nodes: LabNode[]; edges: Edge[] } }[] = [
  { kind: 'mindmap', label: 'Mind map', make: () => build([['a', 'Main idea', 'main', 240, 160], ['b', 'Branch', 'step', 0, 20], ['c', 'Branch', 'step', 490, 20], ['d', 'Branch', 'step', 0, 300], ['e', 'Branch', 'step', 490, 300]], [['a', 'b'], ['a', 'c'], ['a', 'd'], ['a', 'e']]) },
  { kind: 'concept', label: 'Concept map', make: () => build([['a', 'Concept', 'main', 230, 0], ['b', 'Part', 'step', 40, 150], ['c', 'Part', 'step', 430, 150], ['d', 'Example', 'detail', 430, 290]], [['a', 'b', 'includes'], ['a', 'c', 'includes'], ['c', 'd', 'such as']]) },
  { kind: 'flowchart', label: 'Flowchart', make: () => build([['a', 'Start', 'main', 200, 0], ['b', 'Is it true?', 'note', 200, 120], ['c', 'Do this', 'step', 0, 250], ['d', 'Do that', 'step', 410, 250]], [['a', 'b'], ['b', 'c', 'yes'], ['b', 'd', 'no']]) },
  { kind: 'process', label: 'Process', make: () => build([['a', 'First', 'main', 0, 80], ['b', 'Then', 'step', 220, 80], ['c', 'Next', 'step', 440, 80], ['d', 'Result', 'main', 660, 80]], [['a', 'b'], ['b', 'c'], ['c', 'd']]) },
  { kind: 'sequence', label: 'Sequence', make: () => build([['a', 'Sender', 'main', 0, 0], ['b', 'Receiver', 'main', 440, 0], ['c', 'Request', 'step', 220, 110], ['d', 'Response', 'step', 220, 230]], [['a', 'c'], ['c', 'b'], ['b', 'd'], ['d', 'a']]) },
  { kind: 'timeline', label: 'Timeline', make: () => build([['a', 'Beginning', 'main', 0, 80], ['b', 'Change', 'step', 220, 80], ['c', 'Turning point', 'step', 440, 80], ['d', 'Today', 'step', 680, 80]], [['a', 'b'], ['b', 'c'], ['c', 'd']]) },
  { kind: 'comparison', label: 'Comparison', make: () => build([['a', 'What to compare', 'main', 210, 0], ['b', 'Option A', 'step', 30, 120], ['c', 'Option B', 'step', 420, 120], ['d', 'Strength', 'detail', 30, 240], ['e', 'Strength', 'detail', 420, 240]], [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'e']]) },
  { kind: 'architecture', label: 'System', make: () => build([['a', 'User', 'main', 0, 120], ['b', 'App', 'step', 210, 120], ['c', 'Service', 'step', 420, 120], ['d', 'Database', 'detail', 640, 40], ['e', 'Storage', 'detail', 640, 210]], [['a', 'b'], ['b', 'c', 'calls'], ['c', 'd', 'reads'], ['c', 'e', 'writes']]) },
];
