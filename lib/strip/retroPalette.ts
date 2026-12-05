import { BRAND } from '@/lib/brand';

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const lum = (c: RGB) => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;

/**
 * Cool and neutral pixels (greens, blues, greys: backgrounds) are dithered along
 * a pure-brand ramp: Obsidian -> Cloud Mist -> Soft Ivory.
 */
export const COOL_RAMP: readonly RGB[] = [BRAND.obsidian, BRAND.cloudMist, BRAND.ivory].map(rgb);

/**
 * Warm pixels (skin, hair, wood, red clothing) snap to the warm brand colours plus
 * three skin midtones so faces still read. No hardware silver: camera pixels are
 * never repainted in the housing's colours.
 */
export const WARM_PALETTE: readonly RGB[] = [
  BRAND.obsidian,
  BRAND.oxblood,
  BRAND.vermilion,
  BRAND.cocoa,
  BRAND.ivory,
  '#8a5a3c',
  '#c48d68',
  '#e3b99a',
].map(rgb);

const RAMP_LUM = COOL_RAMP.map(lum);

// 4x4 Bayer matrix as thresholds in [0, 1).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayerAt = (x: number, y: number) => BAYER[((y & 3) << 2) | (x & 3)];

/** Maps one pixel at (x, y) to the retro palette with ordered dithering. */
export function quantizePixel(r: number, g: number, b: number, x: number, y: number): RGB {
  const t = bayerAt(x, y);
  if (Math.max(g, b) >= r - 6) {
    const l = lum([r, g, b]);
    if (l <= RAMP_LUM[0]) return COOL_RAMP[0];
    for (let i = 0; i < COOL_RAMP.length - 1; i++) {
      const lo = RAMP_LUM[i];
      const hi = RAMP_LUM[i + 1];
      if (l <= hi) return (l - lo) / (hi - lo) > t ? COOL_RAMP[i + 1] : COOL_RAMP[i];
    }
    return COOL_RAMP[COOL_RAMP.length - 1];
  }
  const j = (t - 0.5) * 36;
  let best = WARM_PALETTE[0];
  let bestD = Infinity;
  for (const c of WARM_PALETTE) {
    const dr = r + j - c[0];
    const dg = g + j - c[1];
    const db = b + j - c[2];
    const dist = 0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
    if (dist < bestD) {
      bestD = dist;
      best = c;
    }
  }
  return best;
}

/** Quantizes ImageData-like pixel data in place. */
export function quantize(img: { data: Uint8ClampedArray; width: number }) {
  const d = img.data;
  const w = img.width;
  for (let i = 0; i < d.length; i += 4) {
    const p = i / 4;
    const c = quantizePixel(d[i], d[i + 1], d[i + 2], p % w, Math.floor(p / w));
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
  }
}
