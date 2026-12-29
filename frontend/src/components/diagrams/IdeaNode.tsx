import { Handle, Position, type NodeProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import type { LabNode, NodeTone } from '@/stores/visualLabStore';

export const TONES: Record<NodeTone, { label: string; fill: string; text: string }> = {
  main: { label: 'Main', fill: '#315ef5', text: '#ffffff' },
  step: { label: 'Step', fill: '#dce9a4', text: '#17191f' },
  detail: { label: 'Detail', fill: '#ffffff', text: '#17191f' },
  note: { label: 'Question', fill: '#f8c9a5', text: '#17191f' },
};

export function IdeaNode({ data, selected }: NodeProps<LabNode>) {
  const tone = TONES[data.tone] ?? TONES.detail;
  const handle = '!h-3 !w-3 !border-2 !border-white !bg-ink opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100';
  return (
    <div
      className={cn('group min-w-24 max-w-56 animate-panel-in rounded-2xl px-4 py-3 text-center text-[15px] font-semibold leading-tight shadow-[0_12px_22px_-14px_rgba(0,0,0,0.65)] transition-shadow', selected && 'ring-4 ring-white/70')}
      style={{ background: tone.fill, color: tone.text }}
    >
      {/* One handle on each side. Connections work in either direction. */}
      <Handle id="t" type="source" position={Position.Top} className={handle} />
      <Handle id="l" type="source" position={Position.Left} className={handle} />
      {data.label || 'Untitled'}
      <Handle id="r" type="source" position={Position.Right} className={handle} />
      <Handle id="b" type="source" position={Position.Bottom} className={handle} />
    </div>
  );
}
