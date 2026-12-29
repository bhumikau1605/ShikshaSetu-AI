import type { Node } from '@xyflow/react';
import { TONES } from '@/components/diagrams/IdeaNode';
import type { LabDiagram, LabNode } from '@/stores/visualLabStore';

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function wrap(label: string): string[] {
  const lines: string[] = [];
  for (const word of label.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length <= 24) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Draws the diagram as a standalone SVG file. */
export function diagramToSvg(diagram: Pick<LabDiagram, 'title' | 'edges'> & { nodes: LabNode[] }): string {
  const boxes = diagram.nodes.map((node: Node<LabNode['data']>) => {
    const lines = wrap(node.data.label);
    const w = node.measured?.width ?? Math.max(96, ...lines.map((line) => line.length * 8.4 + 34));
    const h = node.measured?.height ?? lines.length * 19 + 26;
    return { id: node.id, lines, w, h, x: node.position.x, y: node.position.y, tone: TONES[node.data.tone] ?? TONES.detail };
  });
  const left = Math.min(...boxes.map((box) => box.x)) - 40;
  const top = Math.min(...boxes.map((box) => box.y)) - 76;
  const width = Math.max(...boxes.map((box) => box.x + box.w)) + 40 - left;
  const height = Math.max(...boxes.map((box) => box.y + box.h)) + 40 - top;
  const middle = (id: string) => {
    const box = boxes.find((item) => item.id === id);
    return box && { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  };
  const lines = diagram.edges.map((edge) => {
    const a = middle(edge.source);
    const b = middle(edge.target);
    if (!a || !b) return '';
    const label = edge.label ? `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 5}" text-anchor="middle" font-size="13" fill="#fff" stroke="#141c45" stroke-width="5" paint-order="stroke">${escape(String(edge.label))}</text>` : '';
    return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="#93a9ff" stroke-width="2.5"/>${label}`;
  });
  const shapes = boxes.map((box) => {
    const start = box.y + box.h / 2 - ((box.lines.length - 1) * 19) / 2 + 5;
    const text = box.lines.map((line, i) => `<tspan x="${box.x + box.w / 2}" y="${start + i * 19}">${escape(line)}</tspan>`).join('');
    return `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="16" fill="${box.tone.fill}"/><text text-anchor="middle" font-size="15" font-weight="600" fill="${box.tone.text}">${text}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${width} ${height}" width="${width}" height="${height}" font-family="Segoe UI, sans-serif"><rect x="${left}" y="${top}" width="${width}" height="${height}" fill="#141c45"/><text x="${left + 32}" y="${top + 42}" font-size="22" fill="#fff">${escape(diagram.title)}</text>${lines.join('')}${shapes.join('')}</svg>`;
}

export function downloadSvg(name: string, svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'diagram'}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
