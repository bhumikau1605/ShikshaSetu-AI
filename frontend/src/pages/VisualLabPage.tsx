import { motion } from 'framer-motion';
import { ArrowLeft, Workflow } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { DiagramCanvas } from '@/components/diagrams/DiagramCanvas';
import { TONES } from '@/components/diagrams/IdeaNode';
import { TEMPLATES } from '@/components/diagrams/templates';
import { GenerateBar } from '@/components/study/GenerateBar';
import { EmptyState } from '@/components/ui/empty-state';
import { spring } from '@/lib/motion';
import { createDiagram } from '@/lib/studyActions';
import { formatRelative } from '@/lib/utils';
import { useActivityStore } from '@/stores/activityStore';
import { newId } from '@/stores/createCollection';
import { useNotebookStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';
import { useDiagramStore, type LabDiagram } from '@/stores/visualLabStore';

/** A small picture of a diagram, drawn from its real positions. */
function Thumbnail({ diagram }: { diagram: Pick<LabDiagram, 'nodes' | 'edges'> }) {
  const xs = diagram.nodes.map((node) => node.position.x);
  const ys = diagram.nodes.map((node) => node.position.y);
  const x = Math.min(...xs) - 30;
  const y = Math.min(...ys) - 30;
  const at = (id: string) => diagram.nodes.find((node) => node.id === id)?.position ?? { x: 0, y: 0 };
  return (
    <svg viewBox={`${x} ${y} ${Math.max(...xs) - x + 190} ${Math.max(...ys) - y + 110}`} aria-hidden="true" className="h-full w-full p-3">
      {diagram.edges.map((edge) => <line key={edge.id} x1={at(edge.source).x + 70} y1={at(edge.source).y + 25} x2={at(edge.target).x + 70} y2={at(edge.target).y + 25} stroke="#93a9ff" strokeWidth="5" />)}
      {diagram.nodes.map((node) => <rect key={node.id} x={node.position.x} y={node.position.y} width="140" height="50" rx="16" fill={(TONES[node.data.tone] ?? TONES.detail).fill} />)}
    </svg>
  );
}

/** Every diagram, or the diagrams of one notebook when it opens inside a workspace. */
export function VisualLabPage() {
  const { id: notebookId } = useParams();
  const [params, setParams] = useSearchParams();
  const diagrams = useDiagramStore((state) => state.items).filter((item) => !notebookId || item.notebookId === notebookId);
  const { add, remove } = useDiagramStore.getState();
  const notebooks = useNotebookStore((state) => state.notebooks);
  const record = useActivityStore((state) => state.record);
  const confirm = useUIStore((state) => state.confirm);
  const open = diagrams.find((item) => item.id === params.get('diagram'));

  const show = (diagramId: string) => setParams({ diagram: diagramId });
  const create = (diagram: Pick<LabDiagram, 'title' | 'kind' | 'nodes' | 'edges'>, target = notebookId ?? notebooks[0]?.id) => {
    if (!target) return;
    const id = newId('diagram');
    add({ ...diagram, id, notebookId: target, updatedAt: new Date().toISOString() });
    record({ type: 'diagram_saved', notebookId: target });
    show(id);
  };

  if (open) {
    return (
      <div className={notebookId ? 'flex h-full flex-col' : 'flex h-[calc(100dvh-var(--shell-top,0px))] flex-col'}>
        <button type="button" onClick={() => setParams({}, { replace: true })} className="flex h-11 shrink-0 items-center gap-2 bg-[#141c45] px-4 text-sm font-semibold text-white/80 transition hover:text-white"><ArrowLeft className="h-4 w-4" /> All diagrams</button>
        <div className="min-h-0 flex-1">
          <DiagramCanvas
            key={open.id}
            diagram={open}
            onDuplicate={() => create({ ...open, title: `${open.title} (copy)` }, open.notebookId)}
            onDelete={() =>
              confirm({
                title: `Delete “${open.title}”?`, description: 'The diagram and its explanations will be removed.', action: 'Delete diagram',
                onConfirm: () => {
                  setParams({}, { replace: true });
                  remove(open.id);
                },
              })
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-7 sm:px-8">
      <h1 className={notebookId ? 'text-4xl' : 'text-[clamp(40px,5vw,64px)] leading-none'}>Concept Visualizer</h1>
      <p className="mb-6 mt-2 text-ink-soft">Turn a passage into a picture, then make it yours.</p>
      {notebookId && <GenerateBar notebookId={notebookId} makes="a diagram" create={createDiagram} />}

      <h2 className="mb-3 mt-9 text-2xl">Start from a shape</h2>
      <div className="flex gap-3 overflow-x-auto pb-3">
        {TEMPLATES.map((template) => (
          <motion.button key={template.kind} type="button" whileHover={{ y: -5 }} whileTap={{ scale: 0.97 }} onClick={() => create({ title: template.label, kind: template.kind, ...template.make() })} className="w-36 shrink-0 text-left">
            <span className="block h-24 rounded-xl bg-[#141c45]"><Thumbnail diagram={template.make()} /></span>
            <span className="mt-1.5 block text-sm font-semibold">{template.label}</span>
          </motion.button>
        ))}
      </div>

      <h2 className="mb-4 mt-8 text-2xl">Saved diagrams</h2>
      {diagrams.length === 0 ? (
        <EmptyState icon={Workflow} title="No diagrams yet">Pick a shape above, or select text while you read and choose “Create a diagram”.</EmptyState>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6">
          {[...diagrams].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((diagram, i) => (
            <motion.button key={diagram.id} type="button" initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i * 0.05, 0.3) }} whileHover={{ y: -6 }} onClick={() => show(diagram.id)} className="text-left">
              <span className="block h-44 overflow-hidden rounded-2xl bg-[#141c45] shadow-lift">{diagram.nodes.length > 0 && <Thumbnail diagram={diagram} />}</span>
              <span className="mt-3 block font-serif text-xl">{diagram.title}</span>
              <span className="text-sm text-slate-500">{diagram.isSample ? 'Sample' : formatRelative(diagram.updatedAt)}{!notebookId && `, ${notebooks.find((item) => item.id === diagram.notebookId)?.title ?? 'Notebook'}`}</span>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
