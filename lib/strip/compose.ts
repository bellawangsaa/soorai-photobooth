import { BRAND } from '@/lib/brand';
import { CONFIG } from '@/lib/config';
import type { Shot } from '@/lib/session';
import { coverCrop } from './capture';
import { retroFont } from './drawWindow';
import { stripLayout, TASKBAR_STRIPE, type Rect } from './layout';

/** Thin frame line around each photo and across the top of the footer. */
const FRAME_LINE = 2;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, r: Rect) {
  const c = coverCrop(iw, ih, r.w / r.h);
  ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, r.x, r.y, r.w, r.h);
}

/** Title bar text of photo n (1-based). */
export function titleText(n: number): string {
  return `foto_0${n}.jpeg`;
}

/** DD.MM.YYYY from the local date. */
export function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** `code` is the short strip code (see stripCode) printed in the taskbar for staff lookup. */
export async function composeStrip(shots: Shot[], code: string, date: Date): Promise<Blob> {
  const L = stripLayout();
  const retro = retroFont();
  await document.fonts.load(`40px ${retro}`).catch((err) => console.warn('strip: font preload failed, using fallback fonts', err));
  await document.fonts.ready;

  const [logo, ...imgs] = await Promise.all([
    loadImage(CONFIG.strip.logoSrc),
    ...[0, 1, 2].map((i) => (shots[i] ? loadImage(shots[i].dataUrl) : Promise.resolve(null))),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = L.width;
  canvas.height = L.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');

  ctx.fillStyle = BRAND.obsidian;
  ctx.fillRect(0, 0, L.width, L.height);

  // Minimal frames on a black base: a small caption over each photo and a thin
  // Cloud Mist outline around it. No window chrome.
  for (let i = 0; i < 3; i++) {
    const tb = L.titleBars[i];
    const ph = L.photos[i];
    ctx.fillStyle = BRAND.cloudMist;
    ctx.font = `48px ${retro}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(titleText(i + 1), tb.x, tb.y + tb.h / 2);

    const img = imgs[i];
    if (img) drawCover(ctx, img, img.naturalWidth, img.naturalHeight, ph);
    else {
      ctx.fillStyle = BRAND.cocoa;
      ctx.fillRect(ph.x, ph.y, ph.w, ph.h);
    }
    ctx.strokeStyle = BRAND.cloudMist;
    ctx.lineWidth = FRAME_LINE;
    ctx.strokeRect(ph.x - FRAME_LINE / 2, ph.y - FRAME_LINE / 2, ph.w + FRAME_LINE, ph.h + FRAME_LINE);
  }

  // Footer on the same black base: one thin Vermilion rule, then logo, code and date.
  const t = L.taskbar;
  ctx.fillStyle = BRAND.vermilion;
  ctx.fillRect(t.x, t.y + TASKBAR_STRIPE.inset, t.w, TASKBAR_STRIPE.h);

  if (logo) ctx.drawImage(logo, L.logo.x, L.logo.y, L.logo.w, L.logo.h);
  else console.warn('strip: logo failed to load, composing without it');

  ctx.fillStyle = BRAND.ivory;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `88px ${retro}`;
  ctx.fillText(`#${code}`, L.code.x, L.code.y + L.code.h / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = BRAND.cloudMist;
  ctx.font = `88px ${retro}`;
  ctx.fillText(formatDate(date), L.date.x + L.date.w, L.date.y + L.date.h / 2);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', CONFIG.strip.jpegQuality),
  );
}
