import { BRAND } from '@/lib/brand';

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const lum = (c: RGB) => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;

/** Linear mix of two colours, t in [0, 1]: derived brand tints. */
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;

const O = rgb(BRAND.obsidian);
const X = rgb(BRAND.oxblood);
const V = rgb(BRAND.vermilion);
const C = rgb(BRAND.cocoa);
const M = rgb(BRAND.cloudMist);
const I = rgb(BRAND.ivory);

/**
 * Cool and neutral pixels (greens, blues, greys: mostly backgrounds) step along a
 * brand ramp: Obsidian -> Cloud Mist tints (25/50/75%) -> Cloud Mist -> Soft Ivory.
 * The intermediate tints let flat mid-tones land on one solid colour.
 */
export const COOL_RAMP: readonly RGB[] = [O, mix(O, M, 0.25), mix(O, M, 0.5), mix(O, M, 0.75), M, I];

/**
 * Warm pixels (skin, hair, lips, red clothing) snap to the warm brand colours and
 * their mixes (Vermilion/Oxblood/Cocoa toward Ivory), which cover pale to deep skin.
 * No hardware silver: camera pixels are never repainted in the housing's colours.
 */
export const WARM_PALETTE: readonly RGB[] = [
  O,
  X,
  V,
  C,
  I,
  mix(C, V, 0.25),
  mix(C, V, 0.5),
  mix(C, I, 0.6),
  mix(X, I, 0.45),
  mix(V, I, 0.35),
  mix(V, I, 0.5),
  mix(V, I, 0.6),
  mix(V, I, 0.8),
  mix(C, mix(V, I, 0.6), 0.5),
];

const RAMP_LUM = COOL_RAMP.map(lum);

// 4x4 Bayer matrix as thresholds in [0, 1).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayerAt = (x: number, y: number) => BAYER[((y & 3) << 2) | (x & 3)];

/**
 * Dither strength. On the cool ramp only values within +-DITHER/2 of a segment's
 * midpoint dither; everything else is solid. Warm jitter is +-WARM_JITTER/2 levels.
 */
const DITHER = 0.25;
const WARM_JITTER = 10;

/** Maps one pixel at (x, y) to the retro palette with ordered dithering. */
export function quantizePixel(r: number, g: number, b: number, x: number, y: number): RGB {
  const t = bayerAt(x, y);
  if (Math.max(g, b) >= r - 6) {
    const l = lum([r, g, b]);
    if (l <= RAMP_LUM[0]) return COOL_RAMP[0];
    for (let i = 0; i < COOL_RAMP.length - 1; i++) {
      const lo = RAMP_LUM[i];
      const hi = RAMP_LUM[i + 1];
      if (l <= hi) return (l - lo) / (hi - lo) > 0.5 + (t - 0.5) * DITHER ? COOL_RAMP[i + 1] : COOL_RAMP[i];
    }
    return COOL_RAMP[COOL_RAMP.length - 1];
  }
  const j = (t - 0.5) * WARM_JITTER;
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
