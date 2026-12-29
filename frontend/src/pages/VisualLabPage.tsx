import { useCallback, useEffect, useState } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowLeft, CirclePlus, GitBranch, Save, Sparkles } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { useNotebookStore } from '@/stores/notebookStore';
import { useVisualLabStore, type LabNode } from '@/stores/visualLabStore';

const INITIAL_NODES: LabNode[] = [
  { id: 'cell', type: 'default', position: { x: 300, y: 180 }, data: { label: 'Cell', detail: 'The basic unit of life.' } },
  { id: 'membrane', type: 'default', position: { x: 40, y: 50 }, data: { label: 'Cell membrane', detail: 'Controls what enters and leaves the cell.' } },
  { id: 'nucleus', type: 'default', position: { x: 560, y: 40 }, data: { label: 'Nucleus', detail: 'Stores DNA and coordinates cell activity.' } },
  { id: 'organelles', type: 'default', position: { x: 550, y: 340 }, data: { label: 'Organelles', detail: 'Specialised structures that carry out cell functions.' } },
];

const INITIAL_EDGES: Edge[] = [
  { id: 'cell-membrane', source: 'cell', target: 'membrane', label: 'surrounded by', animated: false },
  { id: 'cell-nucleus', source: 'cell', target: 'nucleus', label: 'contains', animated: false },
  { id: 'cell-organelles', source: 'cell', target: 'organelles', label: 'contains', animated: false },
];

export function VisualLabPage() {
  const { id } = useParams<{ id: string }>();
  const notebook = useNotebookStore((state) => state.notebooks.find((item) => item.id === id));
  const diagram = useVisualLabStore((state) => (id ? state.diagrams[id] : undefined));
  const saveDiagram = useVisualLabStore((state) => state.saveDiagram);
  const [nodes, setNodes, onNodesChange] = useNodesState<LabNode>(diagram?.nodes ?? INITIAL_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(diagram?.edges ?? INITIAL_EDGES);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    setNodes(diagram?.nodes ?? INITIAL_NODES);
    setEdges(diagram?.edges ?? INITIAL_EDGES);
    setSelectedNodeId(null);
  }, [diagram, id, setEdges, setNodes]);

  const onConnect = useCallback(
    (connection: Connection) => setEdges((current) => addEdge(connection, current)),
    [setEdges]
  );

  const selectedNode = nodes.find((node) => node.id === selectedNodeId);

  const updateSelectedNode = (updates: Partial<LabNode['data']>) => {
    if (!selectedNodeId) return;
    setNodes((current) => current.map((node) =>
      node.id === selectedNodeId ? { ...node, data: { ...node.data, ...updates } } : node
    ));
  };

  const addNode = () => {
    const newNode: LabNode = {
      id: `concept-${Date.now()}`,
      type: 'default',
      position: { x: 180 + (nodes.length % 3) * 90, y: 100 + nodes.length * 55 },
      data: { label: 'New concept', detail: 'Add a short explanation.' },
    };
    setNodes((current) => [...current, newNode]);
    setSelectedNodeId(newNode.id);
  };

  const loadProcessTemplate = () => {
    setNodes([
      { id: 'start', type: 'default', position: { x: 50, y: 150 }, data: { label: 'Start', detail: 'Beginning of the process.' } },
      { id: 'step-one', type: 'default', position: { x: 310, y: 150 }, data: { label: 'First step', detail: 'Describe the first event.' } },
      { id: 'step-two', type: 'default', position: { x: 570, y: 150 }, data: { label: 'Next step', detail: 'Describe what happens next.' } },
      { id: 'outcome', type: 'default', position: { x: 830, y: 150 }, data: { label: 'Outcome', detail: 'The process result.' } },
    ]);
    setEdges([
      { id: 'start-first', source: 'start', target: 'step-one', label: 'leads to' },
      { id: 'first-next', source: 'step-one', target: 'step-two', label: 'then' },
      { id: 'next-outcome', source: 'step-two', target: 'outcome', label: 'results in' },
    ]);
    setSelectedNodeId(null);
  };

  const handleSave = () => {
    if (!id) {
      toast({ title: 'Unable to save diagram', description: 'No notebook is selected.' });
      return;
    }
    saveDiagram(id, { nodes, edges });
    toast({ title: 'Diagram saved', description: 'Your editable concept map is saved in this session.' });
  };

  if (!notebook) {
    return (
      <div className="p-8">
        <Link to="/notebooks" className="inline-flex items-center gap-2 text-sm text-cobalt no-underline hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to notebooks
        </Link>
        <h1 className="mt-8 font-serif text-3xl text-ink">Notebook not found</h1>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col p-5 sm:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to={`/notebooks/${notebook.id}`} className="mb-3 inline-flex items-center gap-1.5 text-xs text-slate-500 no-underline hover:text-cobalt">
            <ArrowLeft className="h-3.5 w-3.5" /> {notebook.title}
          </Link>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-cobalt">Visual Lab</p>
          <h1 className="mt-1 font-serif text-3xl text-ink sm:text-4xl">Make the connections visible.</h1>
          <p className="mt-2 text-sm text-ink-soft">Move concepts, connect ideas, and edit each node.</p>
        </div>
        <Button onClick={handleSave}><Save className="h-4 w-4" /> Save diagram</Button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={addNode}><CirclePlus className="h-4 w-4" /> Add concept</Button>
        <Button variant="outline" size="sm" onClick={loadProcessTemplate}><GitBranch className="h-4 w-4" /> Process template</Button>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-apricot" /> Local editable diagram
        </span>
      </div>

      <div className="grid min-h-[620px] flex-1 overflow-hidden rounded-xl border border-border bg-white xl:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-h-[520px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            nodesConnectable
            elementsSelectable
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#cbd5e1" />
            <Controls />
            <MiniMap nodeColor="#1d4ed8" maskColor="rgba(250,248,245,0.65)" />
          </ReactFlow>
        </div>

        <aside className="border-t border-border bg-paper p-5 xl:border-l xl:border-t-0">
          {selectedNode ? (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Selected concept</p>
                <h2 className="mt-1 font-serif text-xl text-ink">Edit node</h2>
              </div>
              <Input
                label="Concept"
                value={selectedNode.data.label}
                onChange={(event) => updateSelectedNode({ label: event.target.value })}
              />
              <div>
                <label htmlFor="node-detail" className="mb-1 block text-sm font-medium text-ink-soft">Short explanation</label>
                <textarea
                  id="node-detail"
                  rows={5}
                  value={selectedNode.data.detail}
                  onChange={(event) => updateSelectedNode({ detail: event.target.value })}
                  className="w-full resize-y rounded-md border border-border bg-white px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                />
              </div>
              <p className="text-xs leading-relaxed text-slate-500">Drag nodes to rearrange. Drag from a node handle to another node to connect them.</p>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center">
              <Sparkles className="mb-3 h-5 w-5 text-cobalt" />
              <h2 className="font-serif text-xl text-ink">A map, not a maze.</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">Select a concept to edit its label and explanation. Save to keep the current layout in this session.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
