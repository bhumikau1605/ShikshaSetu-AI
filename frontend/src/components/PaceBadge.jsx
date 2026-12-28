const STYLES = {
  slow: {
    label: 'Slow',
    icon: '🐢',
    cls: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  },
  medium: {
    label: 'Medium',
    icon: '🚶',
    cls: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  },
  fast: {
    label: 'Fast',
    icon: '🚀',
    cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
};

export function PaceBadge({ pace, compact = false }) {
  if (!pace) return null;
  const style = STYLES[pace.pace] || STYLES.medium;
  const pct = Math.round((pace.score || 0) * 100);
  const topicLabel = (pace.topic_id || '').replace(/_/g, ' ');

  return (
    <span
      title={`Topic: ${topicLabel} • Mastery: ${pct}% (${pace.attempts || 0} checks)`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
        compact ? 'text-[10px]' : 'text-[11px]'
      } ${style.cls}`}
    >
      <span>{style.icon}</span>
      <span>{style.label}</span>
      <span className="opacity-80">{pct}%</span>
    </span>
  );
}
