import { describe, it, expect } from 'vitest';
import { quantizePixel, COOL_RAMP, WARM_PALETTE } from '@/lib/strip/retroPalette';
import { BRAND } from '@/lib/brand';

const hex = (c: readonly number[]) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const SILVERS: [number, number, number][] = [
  [0xe4, 0xe6, 0xe8],
  [0xb4, 0xb8, 0xbd],
  [0x7d, 0x82, 0x8a],
];
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Quantizes a uniform 8x8 block; returns colour -> count. */
function flatBlock(r: number, g: number, b: number) {
  const counts = new Map<string, number>();
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const k = hex(quantizePixel(r, g, b, x, y));
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  return counts;
}

describe('retro palette', () => {
  it('contains no housing silver; derived tints keep clear of it', () => {
    const brand = Object.values(BRAND).map((b) => b.toUpperCase());
    for (const c of [...COOL_RAMP, ...WARM_PALETTE]) {
      for (const s of SILVERS) expect(hex(c)).not.toBe(hex(s));
      // Pure brand colours are allowed as-is (Soft Ivory is close to silver-1 by nature).
      if (brand.includes(hex(c))) continue;
      for (const s of SILVERS) expect(dist(c, s)).toBeGreaterThan(24);
    }
  });

  it('cool ramp runs Obsidian -> Cloud Mist tints -> Cloud Mist -> Ivory', () => {
    expect(hex(COOL_RAMP[0])).toBe(BRAND.obsidian.toUpperCase());
    expect(COOL_RAMP.map(hex)).toContain(BRAND.cloudMist.toUpperCase());
    expect(hex(COOL_RAMP[COOL_RAMP.length - 1])).toBe(BRAND.ivory.toUpperCase());
    expect(COOL_RAMP.length).toBeGreaterThanOrEqual(6);
  });

  it('maps greens, blues and greys only onto the cool ramp', () => {
    const allowed = COOL_RAMP.map(hex);
    const cool = [[0, 128, 0], [0, 255, 0], [60, 140, 60], [90, 150, 220], [30, 50, 110], [128, 128, 128]];
    for (const [r, g, b] of cool) {
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) expect(allowed).toContain(hex(quantizePixel(r, g, b, x, y)));
    }
  });

  it('flat mid-grey and flat greens become (almost) one solid colour, no checkerboard', () => {
    for (const [r, g, b] of [[128, 128, 128], [0, 128, 0], [60, 140, 60], [0, 160, 40], [90, 150, 220]]) {
      const counts = flatBlock(r, g, b);
      expect(counts.size).toBeLessThanOrEqual(2);
      expect(Math.max(...counts.values())).toBeGreaterThanOrEqual(56); // >= 7/8 of the block
    }
  });

  it('still dithers inside a gradient', () => {
    const seen = new Set<string>();
    for (let v = 0; v < 256; v += 4)
      for (let x = 0; x < 4; x++) seen.add(hex(quantizePixel(v, v, v, x, 0)));
    expect(seen.size).toBe(COOL_RAMP.length);
  });

  it('keeps skin, lips and red clothing on the warm palette', () => {
    const warm = WARM_PALETTE.map(hex);
    const samples = [[240, 210, 190], [225, 180, 150], [200, 145, 110], [170, 115, 80], [140, 90, 60], [95, 60, 40], [180, 80, 80], [200, 30, 30]];
    for (const [r, g, b] of samples) {
      const c = quantizePixel(r, g, b, 0, 0);
      expect(warm).toContain(hex(c));
      expect(dist(c, [r, g, b])).toBeLessThan(60);
    }
  });
});
