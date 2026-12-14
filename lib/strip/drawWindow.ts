import { BRAND } from '@/lib/brand';
import type { WindowRect } from '@/lib/tracking/geometry';

let fontFamily: string | null = null;
/** next/font hashes the family name; read it from the CSS variable once. */
export function retroFont(): string {
  if (fontFamily) return fontFamily;
  const v = typeof document !== 'undefined'
    ? getComputedStyle(document.documentElement).getPropertyValue('--font-retro').trim()
    : '';
  fontFamily = v ? `${v}, monospace` : 'VT323, monospace';
  return fontFamily;
}

/** CCTV-style label for the box: local time HH:MM:SS. */
export function boxLabel(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Stroke and label sizes in canvas pixels for a canvas of width W. */
export function boxMetrics(W: number) {
  const line = Math.max(3, Math.round(W / 320));
  const labelH = Math.max(14, Math.round(W * 0.026));
  return { line, labelH };
}

/**
 * Draws the held "detection box": a thin Vermilion outline, rotated with the hands,
 * with a small CCTV-style label tab on its top-left corner. The camera image inside
 * stays untouched (sharp). `rect` is in display coordinates of a canvas sized to the
 * video frame.
 */
export function drawDetectionBox(ctx: CanvasRenderingContext2D, rect: WindowRect, label: string): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const w = Math.round(rect.w * W);
  const h = Math.round(rect.h * H);
  if (w < 8 || h < 8) return;
  const { line, labelH } = boxMetrics(W);
  const x0 = -w / 2;
  const y0 = -h / 2;

  ctx.save();
  ctx.translate(rect.cx * W, rect.cy * H);
  ctx.rotate(rect.angle);

  ctx.strokeStyle = BRAND.vermilion;
  ctx.lineWidth = line;
  ctx.strokeRect(x0 + line / 2, y0 + line / 2, w - line, h - line);

  if (label) {
    ctx.font = `${Math.round(labelH * 0.9)}px ${retroFont()}`;
    const padX = Math.round(labelH * 0.3);
    const tabW = Math.min(w, Math.ceil(ctx.measureText(label).width) + padX * 2);
    ctx.fillStyle = BRAND.vermilion;
    ctx.fillRect(x0, y0 - labelH, tabW, labelH);
    ctx.fillStyle = BRAND.ivory;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, x0 + padX, y0 - labelH / 2 + 1, tabW - padX * 2);
  }

  ctx.restore();
}
