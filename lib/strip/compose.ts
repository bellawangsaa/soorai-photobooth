import { BRAND } from '@/lib/brand';
import { CONFIG } from '@/lib/config';
import { fileSafeName } from '@/lib/name';
import type { Shot } from '@/lib/session';
import { coverCrop } from './capture';
import { retroFont } from './drawWindow';
import { stripLayout, TASKBAR_STRIPE, type Rect } from './layout';

// Win9x chrome only (matches drawWindow.ts).
const SILVER_LIGHT = '#e4e6e8';
const SILVER_MID = '#b4b8bd';
const SILVER_DARK = '#7d828a';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function sansFont(): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim();
  return v ? `${v}, system-ui, sans-serif` : 'system-ui, sans-serif';
}

function bevel(ctx: CanvasRenderingContext2D, r: Rect, b: number, inset = false) {
  const [hi, lo] = inset ? [SILVER_DARK, SILVER_LIGHT] : [SILVER_LIGHT, SILVER_DARK];
  ctx.fillStyle = hi;
  ctx.fillRect(r.x, r.y, r.w, b);
  ctx.fillRect(r.x, r.y, b, r.h);
  ctx.fillStyle = lo;
  ctx.fillRect(r.x, r.y + r.h - b, r.w, b);
  ctx.fillRect(r.x + r.w - b, r.y, b, r.h);
}

function chromeButton(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: 'min' | 'max' | 'close') {
  ctx.fillStyle = SILVER_MID;
  ctx.fillRect(x, y, s, s);
  bevel(ctx, { x, y, w: s, h: s }, 3);
  ctx.fillStyle = BRAND.obsidian;
  ctx.strokeStyle = BRAND.obsidian;
  const p = Math.round(s * 0.28);
  if (kind === 'min') ctx.fillRect(x + p, y + s - p - 5, s - p * 2 - 6, 6);
  else if (kind === 'max') ctx.strokeRect(x + p, y + p, s - p * 2, s - p * 2);
  else {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + p, y + p);
    ctx.lineTo(x + s - p, y + s - p);
    ctx.moveTo(x + s - p, y + p);
    ctx.lineTo(x + p, y + s - p);
    ctx.stroke();
  }
}

function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, r: Rect) {
  const c = coverCrop(iw, ih, r.w / r.h);
  ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, r.x, r.y, r.w, r.h);
}

/** Title bar text of photo n (1-based). */
export function titleText(name: string, n: number): string {
  return `${fileSafeName(name)}_0${n}.jpeg`;
}

/** DD.MM.YYYY from the local date. */
export function formatDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export async function composeStrip(shots: Shot[], name: string, date: Date): Promise<Blob> {
  const L = stripLayout();
  const retro = retroFont();
  const sans = sansFont();
  await Promise.all([
    document.fonts.load(`40px ${retro}`),
    document.fonts.load(`800 40px ${sans}`),
  ]).catch((err) => console.warn('strip: font preload failed, using fallback fonts', err));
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

  for (let i = 0; i < 3; i++) {
    const tb = L.titleBars[i];
    const ph = L.photos[i];
    // Window frame around title bar + photo, with hard Win9x shadow.
    const frame: Rect = { x: tb.x - 8, y: tb.y - 8, w: tb.w + 16, h: tb.h + ph.h + 16 };
    ctx.fillStyle = BRAND.oxblood;
    ctx.fillRect(frame.x + 12, frame.y + 12, frame.w, frame.h);
    ctx.fillStyle = SILVER_MID;
    ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
    bevel(ctx, frame, 4);

    ctx.fillStyle = BRAND.vermilion;
    ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
    ctx.fillStyle = BRAND.oxblood;
    ctx.fillRect(tb.x, tb.y + tb.h - 4, tb.w, 4);
    const bs = tb.h - 20;
    const by = tb.y + 10;
    chromeButton(ctx, tb.x + tb.w - 10 - bs, by, bs, 'close');
    chromeButton(ctx, tb.x + tb.w - 10 - bs * 2 - 8, by, bs, 'max');
    chromeButton(ctx, tb.x + tb.w - 10 - bs * 3 - 16, by, bs, 'min');
    ctx.fillStyle = BRAND.ivory;
    ctx.font = `54px ${retro}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(titleText(name, i + 1), tb.x + 20, tb.y + tb.h / 2 + 2);

    const img = imgs[i];
    if (img) drawCover(ctx, img, img.naturalWidth, img.naturalHeight, ph);
    else {
      ctx.fillStyle = BRAND.cocoa;
      ctx.fillRect(ph.x, ph.y, ph.w, ph.h);
    }
    bevel(ctx, { x: ph.x - 4, y: ph.y - 4, w: ph.w + 8, h: ph.h + 8 }, 4, true);
  }

  // Taskbar: Obsidian-on-Oxblood panel so the white logo sits on a dark brand colour.
  const t = L.taskbar;
  ctx.fillStyle = BRAND.oxblood;
  ctx.fillRect(t.x, t.y, t.w, t.h);
  bevel(ctx, t, 6);
  ctx.fillStyle = BRAND.vermilion;
  ctx.fillRect(t.x + TASKBAR_STRIPE.inset, t.y + TASKBAR_STRIPE.inset, t.w - TASKBAR_STRIPE.inset * 2, TASKBAR_STRIPE.h);

  if (logo) ctx.drawImage(logo, L.logo.x, L.logo.y, L.logo.w, L.logo.h);
  else console.warn('strip: logo failed to load, composing without it');

  ctx.fillStyle = BRAND.ivory;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 72px ${sans}`;
  const n = L.name;
  let chars = Array.from(name);
  const truncated = () => `${chars.join('')}…`;
  if (ctx.measureText(name).width > n.w) {
    while (chars.length > 1 && ctx.measureText(truncated()).width > n.w) chars = chars.slice(0, -1);
  }
  const label = chars.length === Array.from(name).length ? name : truncated();
  ctx.fillText(label, n.x, n.y + n.h / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = BRAND.cloudMist;
  ctx.font = `88px ${retro}`;
  ctx.fillText(formatDate(date), L.date.x + L.date.w, L.date.y + L.date.h / 2);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', CONFIG.strip.jpegQuality),
  );
}
