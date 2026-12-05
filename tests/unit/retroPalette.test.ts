import { describe, it, expect } from 'vitest';
import { quantizePixel, COOL_RAMP, WARM_PALETTE } from '@/lib/strip/retroPalette';
import { BRAND } from '@/lib/brand';

const hex = (c: readonly number[]) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const SILVERS = ['#E4E6E8', '#B4B8BD', '#7D828A'];

describe('retro palette', () => {
  it('contains no housing silver', () => {
    for (const c of [...COOL_RAMP, ...WARM_PALETTE]) expect(SILVERS).not.toContain(hex(c));
  });

  it('maps greens, blues and greys only to Obsidian / Cloud Mist / Ivory', () => {
    const allowed = [BRAND.obsidian, BRAND.cloudMist, BRAND.ivory].map((s) => s.toUpperCase());
    const cool = [[0, 128, 0], [0, 255, 0], [60, 140, 60], [90, 150, 220], [30, 50, 110], [128, 128, 128]];
    for (const [r, g, b] of cool) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        expect(allowed).toContain(hex(quantizePixel(r, g, b, x, y)));
      }
    }
  });

  it('dithers a mid-green partly to Cloud Mist', () => {
    const hits = Array.from({ length: 16 }, (_, i) => hex(quantizePixel(60, 140, 60, i % 4, i >> 2)));
    expect(hits).toContain(BRAND.cloudMist.toUpperCase());
    expect(hits).toContain(BRAND.obsidian.toUpperCase());
  });

  it('keeps skin warm', () => {
    const c = hex(quantizePixel(200, 145, 110, 0, 0));
    expect(hex(COOL_RAMP[1])).not.toBe(c);
    expect(WARM_PALETTE.map(hex)).toContain(c);
  });
});
