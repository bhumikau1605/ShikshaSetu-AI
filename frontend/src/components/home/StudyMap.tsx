import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';

type Kind = 'notebook' | 'source' | 'note';
interface MapNode {
  id: string;
  kind: Kind;
  label: string;
  to: string;
  state?: { noteId: string };
  parent?: string;
  r: number;
}
interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const MAX_NOTEBOOKS = 6;
const MAX_CHILDREN = 6;
const HUB_FILLS = ['#ffffff', '#f0a878', '#dce9a4', '#a9bbff'];

/** A live map of the student's own notebooks, sources and notes. Drag to throw, select to open. */
export function StudyMap() {
  const navigate = useNavigate();
  const still = useReducedMotion();
  const notebooks = useNotebookStore((state) => state.notebooks);
  const sources = useSourceStore((state) => state.sources);
  const notes = useNoteStore((state) => state.notes);
  const svgRef = useRef<SVGSVGElement>(null);
  const bodies = useRef(new Map<string, Body>());
  const drag = useRef<{ id: string; x: number; y: number; moved: number } | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  const nodes = useMemo<MapNode[]>(
    () =>
      notebooks.filter((notebook) => !notebook.archived).slice(0, MAX_NOTEBOOKS).flatMap((notebook) => {
        const to = `/notebooks/${notebook.id}`;
        const children: MapNode[] = [
          ...sources
            .filter((item) => item.notebookId === notebook.id)
            .map((item) => ({ id: item.id, kind: 'source' as const, label: item.title, to: `${to}/sources/${item.id}`, parent: notebook.id, r: 11 })),
          ...notes
            .filter((item) => item.notebookId === notebook.id)
            .map((item) => ({ id: item.id, kind: 'note' as const, label: item.title, to: `${to}/notes`, state: { noteId: item.id }, parent: notebook.id, r: 9 })),
        ];
        const hub: MapNode = { id: notebook.id, kind: 'notebook', label: notebook.title, to, r: 25 + Math.min(12, children.length * 2.5) };
        return [hub, ...children.slice(0, MAX_CHILDREN)];
      }),
    [notebooks, notes, sources]
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const w = () => svg.clientWidth;
    const h = () => svg.clientHeight;
    const hubs = nodes.filter((node) => node.kind === 'notebook');
    nodes.forEach((node, i) => {
      if (bodies.current.has(node.id)) return;
      const hub = Math.max(0, hubs.findIndex((item) => item.id === (node.parent ?? node.id)));
      const angle = (hub / Math.max(1, hubs.length)) * Math.PI * 2 + (node.parent ? i * 1.3 : 0.4);
      const reach = node.parent ? 0.42 : 0.26;
      bodies.current.set(node.id, { x: w() * (0.5 + Math.cos(angle) * reach), y: h() * (0.5 + Math.sin(angle) * reach), vx: 0, vy: 0 });
    });
    const groups = new Map([...svg.querySelectorAll<SVGGElement>('[data-node]')].map((el) => [el.dataset.node, el]));
    const lines = [...svg.querySelectorAll<SVGLineElement>('[data-link]')];
    const pulses = [...svg.querySelectorAll<SVGCircleElement>('[data-pulse]')];
    const body = (id: string | undefined) => bodies.current.get(id ?? '');

    const step = () => {
      const width = w();
      const height = h();
      const spacing = Math.min(1.5, Math.max(0.78, Math.min(width / 560, height / 390)));
      for (const a of nodes) {
        const p = body(a.id)!;
        const hub = a.kind === 'notebook';
        p.vx += (width / 2 - p.x) * (hub ? 0.0006 : 0.0001);
        p.vy += (height / 2 - p.y) * (hub ? 0.0016 : 0.0002);
        for (const b of nodes) {
          if (a === b) continue;
          const q = body(b.id)!;
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = Math.hypot(dx, dy) || 1;
          const reach = (hub && b.kind === 'notebook' ? 215 : a.r + b.r + 34) * spacing;
          if (d < reach) {
            const force = (reach - d) * (hub ? 0.0085 : 0.007);
            p.vx += (dx / d) * force;
            p.vy += (dy / d) * force;
          }
          // Keep small nodes clear of the name under each notebook.
          if (!hub && b.kind === 'notebook') {
            const labelX = p.x - q.x;
            const labelY = p.y - (q.y + b.r + 16);
            if (Math.abs(labelX) < 72 && Math.abs(labelY) < 26) {
              p.vx += Math.sign(labelX || 1) * 0.16;
              p.vy += labelY > 0 ? 0.12 : -0.04;
            }
          }
        }
        const parent = body(a.parent);
        if (parent) {
          const dx = parent.x - p.x;
          const dy = parent.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const pull = (d - 78 * spacing) * 0.008;
          p.vx += (dx / d) * pull;
          p.vy += (dy / d) * pull;
          parent.vx -= (dx / d) * pull * 0.12;
          parent.vy -= (dy / d) * pull * 0.12;
        }
      }
      for (const node of nodes) {
        if (drag.current?.id === node.id) continue;
        const p = body(node.id)!;
        p.vx *= 0.93;
        p.vy *= 0.93;
        p.x += p.vx;
        p.y += p.vy;
        const pad = node.r + 6;
        const floor = height - pad - (node.kind === 'notebook' ? 24 : 0);
        const side = node.kind === 'notebook' ? Math.max(pad, 66) : pad;
        if (p.x < side || p.x > width - side) {
          p.x = Math.min(width - side, Math.max(side, p.x));
          p.vx *= -0.7;
        }
        if (p.y < pad || p.y > floor) {
          p.y = Math.min(floor, Math.max(pad, p.y));
          p.vy *= -0.7;
        }
      }
    };

    const paint = (now: number) => {
      for (const node of nodes) {
        const p = body(node.id)!;
        const drift = still ? 0 : Math.sin(now / 1100 + p.x * 0.02) * 2.5;
        groups.get(node.id)?.setAttribute('transform', `translate(${p.x} ${p.y + drift})`);
      }
      lines.forEach((line, i) => {
        const child = body(line.dataset.link);
        const parent = body(line.dataset.parent);
        if (!child || !parent) return;
        line.setAttribute('x1', String(parent.x));
        line.setAttribute('y1', String(parent.y));
        line.setAttribute('x2', String(child.x));
        line.setAttribute('y2', String(child.y));
        const along = (now / 2600 + i * 0.37) % 1;
        pulses[i]?.setAttribute('cx', String(child.x + (parent.x - child.x) * along));
        pulses[i]?.setAttribute('cy', String(child.y + (parent.y - child.y) * along));
      });
    };

    for (let i = 0; i < 260; i += 1) step();
    let frame = 0;
    const loop = (now: number) => {
      if (!still || drag.current) step();
      paint(now);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [nodes, still]);

  const open = (node: MapNode) => navigate(node.to, { state: node.state });

  const onPointerDown = (event: PointerEvent, id: string) => {
    drag.current = { id, x: event.clientX, y: event.clientY, moved: 0 };
    svgRef.current?.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const held = drag.current;
    const p = held && bodies.current.get(held.id);
    if (!held || !p) return;
    p.vx = event.clientX - held.x;
    p.vy = event.clientY - held.y;
    p.x += p.vx;
    p.y += p.vy;
    held.moved += Math.abs(p.vx) + Math.abs(p.vy);
    held.x = event.clientX;
    held.y = event.clientY;
  };
  const onPointerUp = () => {
    const held = drag.current;
    drag.current = null;
    const node = nodes.find((item) => item.id === held?.id);
    if (held && node && held.moved < 6) open(node);
  };

  const children = nodes.filter((node) => node.parent);
  // The node being pointed at is drawn last, so its label sits on top.
  const ordered = [...nodes].sort((a, b) => Number(a.id === focused) - Number(b.id === focused) || Number(a.kind === 'notebook') - Number(b.kind === 'notebook'));

  return (
    <svg
      ref={svgRef}
      role="group"
      aria-label="Map of your notebooks, sources and notes"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      className="block h-full w-full touch-pan-y select-none"
    >
      {children.map((node) => (
        <line key={node.id} data-link={node.id} data-parent={node.parent} stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5" />
      ))}
      {children.map((node) => (
        <circle key={node.id} data-pulse r="2.6" fill="#dce9a4" className="motion-reduce:hidden" />
      ))}
      {ordered.map((node) => {
        const hub = node.kind === 'notebook';
        const fill = HUB_FILLS[nodes.filter((item) => item.kind === 'notebook').indexOf(node) % HUB_FILLS.length];
        // Notebooks show the part before the dash; the full name appears on hover.
        const name = hub && focused !== node.id ? node.label.split(' — ')[0] : node.label;
        const limit = hub && focused !== node.id ? 18 : 30;
        const label = name.length > limit ? `${name.slice(0, limit - 1)}…` : name;
        const labelWidth = label.length * 7.4 + 22;
        return (
          <g
            key={node.id}
            data-node={node.id}
            role="link"
            tabIndex={0}
            aria-label={`Open ${node.kind}: ${node.label}`}
            onPointerDown={(event) => onPointerDown(event, node.id)}
            onPointerEnter={() => setFocused(node.id)}
            onPointerLeave={() => setFocused(null)}
            onFocus={() => setFocused(node.id)}
            onBlur={() => setFocused(null)}
            onKeyDown={(event) => event.key === 'Enter' && open(node)}
            className="group cursor-grab outline-none active:cursor-grabbing"
          >
            <circle r={node.r + 12} fill="transparent" />
            <g className="transition-transform duration-200 ease-out group-hover:scale-[1.18] group-focus-visible:scale-[1.18]">
              {node.kind === 'note' ? (
                <rect x={-node.r} y={-node.r} width={node.r * 2} height={node.r * 2} rx="4" fill="#dce9a4" />
              ) : (
                <circle r={node.r} fill={hub ? fill : '#4a69e0'} stroke="#fff" strokeWidth={hub ? 0 : 2.5} />
              )}
              {hub && (
                <text textAnchor="middle" dy="0.35em" className="font-serif" fontSize={node.r * 0.95} fill="#17191f">
                  {node.label.charAt(0).toUpperCase()}
                </text>
              )}
            </g>
            {hub && focused !== node.id && (
              <text textAnchor="middle" y={node.r + 20} fill="#fff" fontSize="14" fontWeight="600" stroke="#111a42" strokeWidth="5" paintOrder="stroke">{label}</text>
            )}
            {focused === node.id && (
              <g className="pointer-events-none">
                <rect x={-labelWidth / 2} y={node.r + 8} width={labelWidth} height="28" rx="8" fill="#fff" />
                <text textAnchor="middle" y={node.r + 27} fill="#17191f" fontSize="14" fontWeight="600">{label}</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
