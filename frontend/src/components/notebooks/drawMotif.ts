import type { CoverTheme, Motif } from '@/lib/subject';

export interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds of animation so far. */
  t: number;
  /** Pointer position in pixels, or null when the pointer is elsewhere. */
  pointer: { x: number; y: number } | null;
  colors: CoverTheme['colors'];
}

const TAU = Math.PI * 2;
/** Repeatable pseudo-random number from 0 to 1. */
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};

/** Packets travelling between linked machines. */
function network({ ctx, w, h, t, pointer, colors }: Frame) {
  const count = Math.max(11, Math.min(26, Math.round((w * h) / 7000)));
  const points = Array.from({ length: count }, (_, i) => {
    let x = (0.04 + rand(i) * 0.92) * w + Math.sin(t * 0.5 + i) * 7;
    let y = (0.05 + rand(i + 50) * 0.9) * h + Math.cos(t * 0.4 + i * 2) * 7;
    if (pointer) {
      const pull = Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 150) * 0.25;
      x += (pointer.x - x) * pull;
      y += (pointer.y - y) * pull;
    }
    return { x, y };
  });
  const reach = Math.sqrt((w * h) / count) * 1.45;
  ctx.strokeStyle = colors.line;
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      const a = points[i];
      const b = points[j];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > reach) continue;
      ctx.globalAlpha = 0.5 * (1 - distance / reach) + 0.1;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if ((i * 7 + j) % 4 === 0) {
        const p = (t * 0.35 + rand(i + j)) % 1;
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.accent;
        dot(ctx, a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, 3);
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.line;
  points.forEach((point, i) => dot(ctx, point.x, point.y, i % 5 === 0 ? 7 : 3.6));
}

/** Soft cells that drift and make room for the pointer. */
function cells({ ctx, w, h, t, pointer, colors }: Frame) {
  const size = Math.sqrt(w * h);
  for (let i = 0; i < 8; i += 1) {
    const r = size * (0.09 + rand(i + 9) * 0.13);
    let x = (0.06 + rand(i + 3) * 0.9) * w + Math.sin(t * 0.35 + i * 1.7) * 14;
    let y = (0.05 + rand(i + 70) * 0.9) * h + Math.cos(t * 0.3 + i) * 12;
    if (pointer) {
      const d = Math.hypot(x - pointer.x, y - pointer.y) || 1;
      const push = Math.max(0, 1 - d / 160) * 34;
      x += ((x - pointer.x) / d) * push;
      y += ((y - pointer.y) / d) * push;
    }
    ctx.beginPath();
    for (let k = 0; k <= 48; k += 1) {
      const a = (k / 48) * TAU;
      const wobble = r * (1 + 0.07 * Math.sin(a * 3 + t + i) + 0.05 * Math.sin(a * 5 - t * 1.3 + i * 2));
      ctx.lineTo(x + Math.cos(a) * wobble, y + Math.sin(a) * wobble);
    }
    ctx.closePath();
    ctx.fillStyle = colors.line;
    ctx.globalAlpha = 0.13;
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = i % 3 === 0 ? colors.accent : colors.line;
    dot(ctx, x + Math.sin(t * 0.6 + i) * r * 0.2, y + Math.cos(t * 0.5 + i) * r * 0.2, r * 0.24);
  }
}

/** Bars that sort themselves, hold, then shuffle again. */
function bars({ ctx, w, h, t, pointer, colors }: Frame) {
  const count = Math.max(12, Math.min(34, Math.round(w / 20)));
  const phase = (t * 0.22) % 2;
  const sorted = 0.5 - 0.5 * Math.cos(Math.min(1, phase < 1 ? phase * 1.4 : (2 - phase) * 1.4) * Math.PI);
  const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => rand(a + 20) - rand(b + 20));
  const step = w / count;
  for (let i = 0; i < count; i += 1) {
    const position = order[i] + (i - order[i]) * sorted;
    const x = position * step;
    const near = pointer ? Math.max(0, 1 - Math.abs(pointer.x - x - step / 2) / 90) : 0;
    const height = h * (0.1 + (i / count) * 0.72) * (1 + near * 0.18);
    ctx.globalAlpha = near > 0.55 ? 1 : 0.35 + (i / count) * 0.6;
    ctx.fillStyle = near > 0.55 || i % 9 === 4 ? colors.accent : colors.line;
    ctx.beginPath();
    ctx.roundRect(x + step * 0.14, h - height, step * 0.72, height + 8, 4);
    ctx.fill();
  }
}

/** Rings of years turning at different speeds. */
function orbits({ ctx, w, h, t, pointer, colors }: Frame) {
  const cx = w * 0.68 + (pointer ? (pointer.x - w / 2) * 0.05 : 0);
  const cy = h * 0.4 + (pointer ? (pointer.y - h / 2) * 0.05 : 0);
  const unit = Math.max(w, h) * 0.105;
  for (let ring = 1; ring <= 7; ring += 1) {
    const r = ring * unit;
    const turn = t * (0.24 / ring) * (ring % 2 ? 1 : -1) * 2;
    const ticks = 10 + ring * 8;
    ctx.strokeStyle = colors.line;
    ctx.globalAlpha = 0.75 - ring * 0.06;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.stroke();
    for (let k = 0; k < ticks; k += 1) {
      const a = (k / ticks) * TAU + turn;
      const inner = r - (k % 5 === 0 ? 11 : 5);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = ring % 2 ? colors.accent : colors.line;
    dot(ctx, cx + Math.cos(turn * 2.2 + ring) * r, cy + Math.sin(turn * 2.2 + ring) * r, 4 + (ring % 3) * 2);
  }
}

/** Interfering waves that rise under the pointer. */
function waves({ ctx, w, h, t, pointer, colors }: Frame) {
  const lines = Math.max(9, Math.round(h / 20));
  ctx.lineWidth = 1.8;
  for (let i = 0; i < lines; i += 1) {
    const y = ((i + 0.6) / lines) * h;
    ctx.strokeStyle = i % 5 === 2 ? colors.accent : colors.line;
    ctx.globalAlpha = i % 5 === 2 ? 1 : 0.6;
    ctx.beginPath();
    for (let x = -4; x <= w + 4; x += 6) {
      const near = pointer ? Math.exp(-((x - pointer.x) ** 2) / 5200) * Math.exp(-((y - pointer.y) ** 2) / 9000) : 0;
      ctx.lineTo(x, y + Math.sin(x * 0.022 + t + i * 0.42) * 9 * Math.sin(t * 0.4 + i * 0.3 + x * 0.006) - near * 30);
    }
    ctx.stroke();
  }
}

/** A molecule lattice with bonds that light up in turn. */
function lattice({ ctx, w, h, t, pointer, colors }: Frame) {
  const r = Math.max(24, Math.min(44, w / 9));
  const dx = r * Math.sqrt(3);
  ctx.lineWidth = 2;
  for (let row = -1; row < h / (r * 1.5) + 1; row += 1) {
    for (let col = -1; col < w / dx + 1; col += 1) {
      const x = col * dx + (row % 2 ? dx / 2 : 0);
      const y = row * r * 1.5;
      const near = pointer ? Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 110) : 0;
      const glow = Math.max(near, Math.sin(t * 0.9 + rand(row * 13 + col) * TAU) * 0.5);
      ctx.strokeStyle = colors.line;
      ctx.globalAlpha = 0.28 + Math.max(0, glow) * 0.6;
      ctx.beginPath();
      for (let k = 0; k <= 6; k += 1) {
        const a = (k / 6) * TAU + Math.PI / 6;
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      ctx.stroke();
      if (glow > 0.3) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.accent;
        dot(ctx, x, y - r, 3 + glow * 4);
      }
    }
  }
}

const MOTIFS: Record<Motif, (frame: Frame) => void> = { network, cells, bars, orbits, waves, lattice };

export function drawMotif(motif: Motif, frame: Frame) {
  const { ctx, w, h, colors } = frame;
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.base;
  ctx.fillRect(0, 0, w, h);
  MOTIFS[motif](frame);
  ctx.globalAlpha = 1;
}
