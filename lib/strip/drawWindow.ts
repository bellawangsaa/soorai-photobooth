import { BRAND } from '@/lib/brand';
import type { WindowRect } from '@/lib/tracking/geometry';

/** Content is sampled at 1/PIXEL of the window's pixel size, then scaled back up. */
const PIXEL = 8;

const SILVER_LIGHT = '#e4e6e8';
const SILVER_MID = '#b4b8bd';
const SILVER_DARK = '#7d828a';

// Small retro palette: the six brand colours plus neutral and warm midtones so
// faces still read. Hardware silvers are allowed here: this is OS chrome.
const PALETTE: [number, number, number][] = [
  BRAND.obsidian,
  BRAND.oxblood,
  BRAND.vermilion,
  BRAND.cocoa,
  BRAND.cloudMist,
  BRAND.ivory,
  '#4a4d55',
  SILVER_DARK,
  SILVER_MID,
  '#8a5a3c',
  '#c48d68',
  '#e3b99a',
  '#3d5266',
  '#7f98ad',
].map((hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);

// 4x4 Bayer matrix, centred around 0, for ordered dithering.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.5) * 36);

function quantize(img: ImageData) {
  const d = img.data;
  const w = img.width;
  for (let i = 0; i < d.length; i += 4) {
    const p = i / 4;
    const t = BAYER[((Math.floor(p / w) & 3) << 2) | (p % w & 3)];
    const r = d[i] + t;
    const g = d[i + 1] + t;
    const b = d[i + 2] + t;
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < PALETTE.length; k++) {
      const c = PALETTE[k];
      const dr = r - c[0];
      const dg = g - c[1];
      const db = b - c[2];
      const dist = 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
      if (dist < bestD) {
        bestD = dist;
        best = k;
      }
    }
    d[i] = PALETTE[best][0];
    d[i + 1] = PALETTE[best][1];
    d[i + 2] = PALETTE[best][2];
  }
}

let scratch: HTMLCanvasElement | null = null;
function scratchCanvas(w: number, h: number) {
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== w) scratch.width = w;
  if (scratch.height !== h) scratch.height = h;
  return scratch;
}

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

/** Window chrome sizes in canvas pixels for a canvas of width W. */
export function chromeMetrics(W: number, hPx: number) {
  const bevel = Math.max(2, Math.round(W / 640));
  const titleH = Math.max(14, Math.round(Math.min(hPx * 0.13, W * 0.028)));
  return { bevel, titleH };
}

function bevelBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, b: number, inset = false) {
  const [hi, lo] = inset ? [SILVER_DARK, SILVER_LIGHT] : [SILVER_LIGHT, SILVER_DARK];
  ctx.fillStyle = hi;
  ctx.fillRect(x, y, w, b);
  ctx.fillRect(x, y, b, h);
  ctx.fillStyle = lo;
  ctx.fillRect(x, y + h - b, w, b);
  ctx.fillRect(x + w - b, y, b, h);
}

function drawButton(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, kind: 'min' | 'max' | 'close', b: number) {
  ctx.fillStyle = SILVER_MID;
  ctx.fillRect(x, y, s, s);
  bevelBox(ctx, x, y, s, s, Math.max(1, Math.round(b / 2)));
  ctx.fillStyle = BRAND.obsidian;
  const g = Math.max(1, Math.round(s / 9)); // glyph stroke
  const pad = Math.round(s * 0.28);
  const inner = s - pad * 2;
  if (kind === 'min') {
    ctx.fillRect(x + pad, y + s - pad - g, Math.round(inner * 0.7), g * 1.5);
  } else if (kind === 'max') {
    ctx.fillRect(x + pad, y + pad, inner, g * 2);
    ctx.fillRect(x + pad, y + pad, g, inner);
    ctx.fillRect(x + pad + inner - g, y + pad, g, inner);
    ctx.fillRect(x + pad, y + pad + inner - g, inner, g);
  } else {
    ctx.save();
    ctx.strokeStyle = BRAND.obsidian;
    ctx.lineWidth = g * 1.4;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(x + pad, y + pad);
    ctx.lineTo(x + s - pad, y + s - pad);
    ctx.moveTo(x + s - pad, y + pad);
    ctx.lineTo(x + pad, y + s - pad);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws a rotated Windows 9x style window onto ctx (canvas sized to the video frame).
 * `rect` is in display coordinates. When `mirrored`, the display is the video
 * flipped horizontally, so display x maps to source x = W - x.
 */
export function drawRetroWindow(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  rect: WindowRect,
  title: string,
  mirrored: boolean,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const cx = rect.cx * W;
  const cy = rect.cy * H;
  const w = Math.round(rect.w * W);
  const h = Math.round(rect.h * H);
  if (w < 8 || h < 8) return;
  const { bevel, titleH } = chromeMetrics(W, h);
  const x0 = -w / 2;
  const y0 = -h / 2;

  // Content area in window-local coordinates.
  const lx = x0 + bevel * 2;
  const ly = y0 + bevel * 2 + titleH;
  const lw = w - bevel * 4;
  const lh = h - bevel * 4 - titleH;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rect.angle);

  // Hard offset shadow, Win9x style.
  const sh = bevel * 3;
  ctx.fillStyle = 'rgba(17,17,20,0.55)';
  ctx.fillRect(x0 + sh, y0 + sh, w, h);

  // Frame.
  ctx.fillStyle = SILVER_MID;
  ctx.fillRect(x0, y0, w, h);
  bevelBox(ctx, x0, y0, w, h, bevel);

  // Content: the video under the content area, pixelated and quantized.
  const sw = Math.max(1, Math.round(lw / PIXEL));
  const shh = Math.max(1, Math.round(lh / PIXEL));
  const ready = video && video.readyState >= 2 && video.videoWidth > 0;
  if (ready && lw > 0 && lh > 0) {
    const small = scratchCanvas(sw, shh);
    const sctx = small.getContext('2d', { willReadFrequently: true });
    if (sctx) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.imageSmoothingEnabled = true;
      // Map display space into the content's local frame, scaled down.
      sctx.scale(sw / lw, shh / lh);
      sctx.translate(-lx, -ly);
      sctx.rotate(-rect.angle);
      sctx.translate(-cx, -cy);
      if (mirrored) {
        sctx.translate(W, 0);
        sctx.scale(-1, 1);
      }
      sctx.drawImage(video, 0, 0, W, H);
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      const img = sctx.getImageData(0, 0, sw, shh);
      quantize(img);
      sctx.putImageData(img, 0, 0);
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, sw, shh, lx, ly, lw, lh);
      ctx.imageSmoothingEnabled = prev;
    }
  } else {
    ctx.fillStyle = BRAND.obsidian;
    ctx.fillRect(lx, ly, lw, lh);
  }
  bevelBox(ctx, lx - bevel, ly - bevel, lw + bevel * 2, lh + bevel * 2, bevel, true);

  // Title bar.
  const tx = x0 + bevel * 2;
  const ty = y0 + bevel * 2;
  const tw = w - bevel * 4;
  ctx.fillStyle = BRAND.vermilion;
  ctx.fillRect(tx, ty, tw, titleH);
  ctx.fillStyle = BRAND.oxblood;
  ctx.fillRect(tx, ty + titleH - Math.max(1, Math.round(bevel / 2)), tw, Math.max(1, Math.round(bevel / 2)));

  const bs = titleH - bevel * 2;
  const gap = Math.max(1, Math.round(bevel / 2));
  const bx = tx + tw - bevel - bs;
  const by = ty + bevel;
  drawButton(ctx, bx, by, bs, 'close', bevel);
  drawButton(ctx, bx - bs - gap * 3, by, bs, 'max', bevel);
  drawButton(ctx, bx - (bs + gap) * 2 - gap * 2, by, bs, 'min', bevel);

  const textMaxW = bx - (bs + gap) * 2 - gap * 3 - (tx + bevel * 3);
  if (textMaxW > 10) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx, ty, bevel * 3 + textMaxW, titleH);
    ctx.clip();
    ctx.fillStyle = BRAND.ivory;
    ctx.font = `${Math.round(titleH * 0.9)}px ${retroFont()}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(title, tx + bevel * 3, ty + titleH / 2 + 1);
    ctx.restore();
  }

  ctx.restore();
}
