import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import { drawMotif } from '@/components/notebooks/drawMotif';
import type { CoverTheme } from '@/lib/subject';
import { cn } from '@/lib/utils';

/** Live artwork for a notebook. It drifts slowly, reacts to the pointer, and stops when off screen. */
export function CoverArt({ theme, className }: { theme: CoverTheme; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();
  const { motif, colors } = theme;
  const { base, line, accent } = colors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !area || !ctx) return;
    let w = 0;
    let h = 0;
    let t = 6;
    let speed = 0.45;
    let last = 0;
    let frame = 0;
    let visible = false;
    let pointer: { x: number; y: number } | null = null;

    const draw = () => {
      if (w && h) drawMotif(motif, { ctx, w, h, t, pointer, colors: { base, line, accent } });
    };
    const loop = (now: number) => {
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      speed += ((pointer ? 1.7 : 0.45) - speed) * 0.06;
      t += delta * speed;
      draw();
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (!visible || still) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    };
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    const inView = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    const onMove = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer = { x: ((event.clientX - box.left) / box.width) * w, y: ((event.clientY - box.top) / box.height) * h };
    };
    const onLeave = () => {
      pointer = null;
    };
    resize.observe(canvas);
    inView.observe(canvas);
    area.addEventListener('pointermove', onMove);
    area.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      inView.disconnect();
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
    };
  }, [accent, base, line, motif, still]);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn('absolute inset-0 h-full w-full', className)} />;
}
