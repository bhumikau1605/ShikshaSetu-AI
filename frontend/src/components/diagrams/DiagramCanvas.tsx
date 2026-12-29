import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addEdge, Background, BackgroundVariant, ConnectionMode, Controls, MarkerType, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CirclePlus, Copy, Download, Play, Trash2, Undo2, Volume2, X, type LucideIcon } from 'lucide-react';
import { FloatingEdge } from '@/components/diagrams/FloatingEdge';
import { IdeaNode, TONES } from '@/components/diagrams/IdeaNode';
import { Button } from '@/components/ui/button';
import { downloadSvg, diagramToSvg } from '@/lib/exportDiagram';
import { spring } from '@/lib/motion';
import { askCompanion, readPassage } from '@/lib/studyActions';
import { cn } from '@/lib/utils';
import { newId } from '@/stores/createCollection';
import { useStudyStore } from '@/stores/studyStore';
import { useDiagramStore, type LabDiagram, type LabNode, type NodeTone } from '@/stores/visualLabStore';

const nodeTypes = { idea: IdeaNode };
const edgeTypes = { floating: FloatingEdge };
const edgeDefaults = { type: 'floating', markerEnd: { type: MarkerType.ArrowClosed, color: '#93a9ff', width: 18, height: 18 } };
const SAVE_DELAY = 500;
const MAX_UNDO = 40;

/** The order in which step-through reveals ideas: follow the arrows from the start. */
function walkOrder(nodes: LabNode[], edges: Edge[]): string[] {
  const targets = new Set(edges.map((edge) => edge.target));
  const queue = [...nodes.filter((node) => !targets.has(node.id)), ...nodes].map((node) => node.id);
  const order: string[] = [];
  const visit = (id: string) => {
    if (order.includes(id)) return;
    order.push(id);
    edges.filter((edge) => edge.source === id).forEach((edge) => visit(edge.target));
  };
  queue.forEach(visit);
  return order;
}

function Canvas({ diagram, onDuplicate, onDelete }: { diagram: LabDiagram; onDuplicate: () => void; onDelete: () => void }) {
  const update = useDiagramStore((state) => state.update);
  const flow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<LabNode>(diagram.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(diagram.edges);
  const [title, setTitle] = useState(diagram.title);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [history, setHistory] = useState<{ nodes: LabNode[]; edges: Edge[] }[]>([]);
  const first = useRef(true);

  // The canvas needs the room. The Companion is one press away.
  useEffect(() => {
    useStudyStore.getState().closePanel();
    const timer = setTimeout(() => void flow.fitView({ duration: 400, padding: 0.2, maxZoom: 1.2 }), 250);
    return () => clearTimeout(timer);
  }, [flow]);

  const remember = useCallback(() => setHistory((past) => [...past.slice(-MAX_UNDO), { nodes, edges }]), [edges, nodes]);

  // Everything saves by itself a moment after the last change.
  const latest = useRef({ nodes, edges, title });
  latest.current = { nodes, edges, title };
  const dirty = useRef(false);
  const save = useCallback(() => {
    if (!dirty.current) return;
    dirty.current = false;
    const { nodes: currentNodes, edges: currentEdges, title: currentTitle } = latest.current;
    update(diagram.id, {
      title: currentTitle.trim() || 'Untitled diagram',
      nodes: currentNodes.map(({ id, type, position, data }) => ({ id, type, position, data })),
      edges: currentEdges.map(({ id, source, target, label }) => ({ id, source, target, label })),
      updatedAt: new Date().toISOString(),
    });
  }, [diagram.id, update]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    dirty.current = true;
    const timer = setTimeout(save, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [edges, nodes, save, title]);
  useEffect(() => () => save(), [save]);

  const order = walkOrder(nodes, edges);
  const presenting = step !== null;
  const revealed = presenting ? new Set(order.slice(0, step + 1)) : null;
  const activeId = presenting ? order[step] : selectedId;
  const selected = nodes.find((node) => node.id === activeId);
  const edge = edges.find((item) => item.id === selectedEdge);

  const goToStep = (next: number) => {
    const id = order[next];
    if (id === undefined) return;
    setStep(next);
    void flow.fitView({ nodes: order.slice(Math.max(0, next - 1), next + 1).map((nodeId) => ({ id: nodeId })), duration: 500, padding: 0.6, maxZoom: 1.3 });
  };
  const stopPresenting = () => {
    setStep(null);
    void flow.fitView({ duration: 500, padding: 0.2, maxZoom: 1.2 });
  };
  const addIdea = () => {
    remember();
    const id = newId('idea');
    const near = nodes.find((node) => node.id === selectedId) ?? nodes[nodes.length - 1];
    setNodes((current) => [
      ...current.map((node) => ({ ...node, selected: false })),
      { id, type: 'idea', selected: true, position: { x: (near?.position.x ?? 0) + 60, y: (near?.position.y ?? 0) + 110 }, data: { label: 'New idea', detail: '', tone: 'detail' } },
    ]);
    if (near) setEdges((current) => [...current, { id: newId('edge'), source: near.id, target: id }]);
    setSelectedId(id);
  };
  const removeSelected = () => {
    if (!selectedId && !selectedEdge) return;
    remember();
    if (selectedEdge) setEdges((current) => current.filter((item) => item.id !== selectedEdge));
    else {
      setNodes((current) => current.filter((node) => node.id !== selectedId));
      setEdges((current) => current.filter((item) => item.source !== selectedId && item.target !== selectedId));
    }
    setSelectedId(null);
    setSelectedEdge(null);
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory(history.slice(0, -1));
    setNodes(last.nodes);
    setEdges(last.edges);
  };
  const change = (data: Partial<LabNode['data']>) => setNodes((current) => current.map((node) => (node.id === selectedId ? { ...node, data: { ...node.data, ...data } } : node)));

  const tool = (label: string, Icon: LucideIcon, onClick: () => void, disabled = false) => (
    <button key={label} type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-10 w-10 items-center justify-center rounded-lg text-white transition hover:bg-white/15 active:scale-90 disabled:opacity-30">
      <Icon className="h-[18px] w-[18px]" />
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-[#141c45] lg:flex-row">
      <div className="relative min-h-[360px] flex-1">
        <ReactFlow
          nodes={nodes.map((node) => (revealed ? { ...node, style: { opacity: revealed.has(node.id) ? 1 : 0, transition: 'opacity 0.45s' }, selected: node.id === activeId } : node))}
          edges={edges.map((item) => ({ ...item, ...edgeDefaults, selected: item.id === selectedEdge, style: { opacity: !revealed || (revealed.has(item.source) && revealed.has(item.target)) ? 1 : 0, transition: 'opacity 0.45s' }, label: !revealed || (revealed.has(item.source) && revealed.has(item.target)) ? item.label : undefined }))}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={(connection: Connection) => {
            remember();
            setEdges((current) => addEdge({ ...connection, id: newId('edge') }, current));
          }}
          onNodeDragStart={remember}
          onNodeClick={(_, node) => {
            setSelectedId(node.id);
            setSelectedEdge(null);
          }}
          onEdgeClick={(_, item) => {
            setSelectedEdge(item.id);
            setSelectedId(null);
          }}
          onPaneClick={() => {
            setSelectedId(null);
            setSelectedEdge(null);
          }}
          onBeforeDelete={async () => {
            remember();
            return true;
          }}
          onDelete={() => {
            setSelectedId(null);
            setSelectedEdge(null);
          }}
          connectionMode={ConnectionMode.Loose}
          connectionLineStyle={{ stroke: '#dce9a4', strokeWidth: 3 }}
          nodesDraggable={!presenting}
          nodesConnectable={!presenting}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.2 }}
          minZoom={0.2}
        >
          <Background variant={BackgroundVariant.Lines} gap={36} color="rgba(255,255,255,0.055)" />
          <Controls showInteractive={false} className="overflow-hidden !rounded-xl !shadow-none [&_button]:!border-0 [&_button]:!bg-ink [&_button]:!text-white [&_button:hover]:!bg-cobalt" />
        </ReactFlow>

        <div className="absolute left-3 right-3 top-3 flex flex-wrap items-center gap-2">
          <input aria-label="Diagram name" value={title} onChange={(event) => setTitle(event.target.value)} className="h-11 min-w-32 max-w-72 flex-1 rounded-xl bg-ink px-4 font-serif text-xl text-white outline-none focus-visible:ring-2 focus-visible:ring-lime" />
          {!presenting && (
            <div role="toolbar" aria-label="Diagram tools" className="flex rounded-xl bg-ink p-0.5">
              {tool('Add an idea', CirclePlus, addIdea)}
              {tool('Undo', Undo2, undo, !history.length)}
              {tool('Delete selected', Trash2, removeSelected, !selectedId && !selectedEdge)}
              {tool('Duplicate diagram', Copy, onDuplicate)}
              {tool('Download as SVG', Download, () => downloadSvg(title, diagramToSvg({ title, nodes, edges })))}
            </div>
          )}
          {!presenting && nodes.length > 1 && <button type="button" onClick={() => goToStep(0)} className="flex h-11 items-center gap-2 rounded-xl bg-lime px-4 font-semibold text-ink transition hover:brightness-95 active:scale-95"><Play className="h-4 w-4 fill-current" /> Step through</button>}
        </div>

        {presenting && (
          <motion.div initial={{ y: 60, x: '-50%' }} animate={{ y: 0, x: '-50%' }} transition={spring} className="absolute bottom-5 left-1/2 flex items-center gap-1 rounded-2xl bg-ink p-1.5 text-white">
            {tool('Previous step', ArrowLeft, () => goToStep(step - 1), step === 0)}
            <span className="w-16 text-center text-sm font-semibold">{step + 1} of {order.length}</span>
            {tool('Next step', ArrowRight, () => goToStep(step + 1), step >= order.length - 1)}
            {tool('Stop', X, stopPresenting)}
          </motion.div>
        )}
      </div>

      <aside aria-label="Explanation" className="max-h-[45dvh] shrink-0 overflow-y-auto bg-white p-5 pb-24 lg:max-h-none lg:w-[270px]">
        <AnimatePresence mode="wait">
          <motion.div key={activeId ?? selectedEdge ?? 'none'} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }}>
            {selected && presenting ? (
              <>
                <h2 className="text-3xl">{selected.data.label}</h2>
                <p className="mt-3 font-serif text-lg leading-relaxed text-ink-soft">{selected.data.detail || 'No explanation yet. Leave the step-through to add one.'}</p>
              </>
            ) : selected ? (
              <div className="space-y-4">
                <label className="block text-sm font-semibold text-slate-500">
                  Idea
                  <textarea rows={2} value={selected.data.label} onFocus={remember} onChange={(event) => change({ label: event.target.value })} className="mt-1 w-full resize-none rounded-xl bg-paper px-3 py-2 font-serif text-xl text-ink outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
                </label>
                <label className="block text-sm font-semibold text-slate-500">
                  Explanation
                  <textarea rows={5} value={selected.data.detail} onFocus={remember} onChange={(event) => change({ detail: event.target.value })} placeholder="What should you remember about this?" className="mt-1 w-full resize-y rounded-xl bg-paper px-3 py-2 text-[15px] font-normal leading-relaxed text-ink outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
                </label>
                <div role="group" aria-label="Colour" className="flex gap-2">
                  {(Object.keys(TONES) as NodeTone[]).map((tone) => (
                    <button key={tone} type="button" aria-label={TONES[tone].label} title={TONES[tone].label} aria-pressed={selected.data.tone === tone} onClick={() => { remember(); change({ tone }); }} className={cn('h-9 flex-1 rounded-lg shadow-[inset_0_0_0_1px_rgba(23,25,31,0.15)] transition hover:scale-105', selected.data.tone === tone && 'ring-2 ring-ink ring-offset-2')} style={{ background: TONES[tone].fill }} />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {selected.data.detail && <Button variant="outline" onClick={() => readPassage(`${selected.data.label}. ${selected.data.detail}`, selected.data.label)}><Volume2 className="h-4 w-4" /> Listen</Button>}
                  <Button variant="outline" onClick={() => void askCompanion(diagram.notebookId, 'ask', `Explain ${selected.data.label} (${title})`)}>Ask Companion</Button>
                </div>
              </div>
            ) : edge ? (
              <label className="block text-sm font-semibold text-slate-500">
                Connection label
                <input autoFocus value={String(edge.label ?? '')} onFocus={remember} onChange={(event) => setEdges((current) => current.map((item) => (item.id === edge.id ? { ...item, label: event.target.value } : item)))} placeholder="leads to" className="mt-1 h-11 w-full rounded-xl bg-paper px-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
              </label>
            ) : (
              <>
                <h2 className="text-2xl">Select an idea</h2>
                <p className="mt-2 text-ink-soft">Its explanation appears here, and you can change both. To connect two ideas, hover over one and drag from a dot on its edge.</p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <button type="button" onClick={onDelete} className="mt-8 text-sm font-semibold text-red-700 hover:underline">Delete this diagram</button>
      </aside>
    </div>
  );
}

export const DiagramCanvas = (props: Parameters<typeof Canvas>[0]) => (
  <ReactFlowProvider>
    <Canvas {...props} />
  </ReactFlowProvider>
);
