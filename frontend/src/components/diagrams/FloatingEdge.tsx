import { BaseEdge, EdgeLabelRenderer, getBezierPath, Position, useInternalNode, type EdgeProps, type InternalNode } from '@xyflow/react';

const centre = (node: InternalNode) => ({
  x: node.internals.positionAbsolute.x + (node.measured.width ?? 0) / 2,
  y: node.internals.positionAbsolute.y + (node.measured.height ?? 0) / 2,
});

/** The side of `node` that faces `other`, so lines stay short wherever ideas are moved. */
function anchor(node: InternalNode, other: InternalNode) {
  const from = centre(node);
  const to = centre(other);
  const halfW = (node.measured.width ?? 0) / 2;
  const halfH = (node.measured.height ?? 0) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) * halfH > Math.abs(dy) * halfW) {
    return dx > 0 ? { x: from.x + halfW, y: from.y, side: Position.Right } : { x: from.x - halfW, y: from.y, side: Position.Left };
  }
  return dy > 0 ? { x: from.x, y: from.y + halfH, side: Position.Bottom } : { x: from.x, y: from.y - halfH, side: Position.Top };
}

export function FloatingEdge({ id, source, target, label, markerEnd, selected, style }: EdgeProps) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  if (!from || !to) return null;
  const a = anchor(from, to);
  const b = anchor(to, from);
  const [path, x, y] = getBezierPath({ sourceX: a.x, sourceY: a.y, sourcePosition: a.side, targetX: b.x, targetY: b.y, targetPosition: b.side });
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={{ stroke: selected ? '#dce9a4' : '#93a9ff', strokeWidth: selected ? 3.5 : 2.5, ...style }} />
      {label && (
        <EdgeLabelRenderer>
          <span className="pointer-events-none absolute rounded-md bg-[#141c45] px-1.5 text-[13px] font-medium text-white" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}>{label}</span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
