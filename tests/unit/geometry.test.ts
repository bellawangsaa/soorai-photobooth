import { describe, it, expect } from 'vitest';
import { windowFromTwoHands, windowFromOneHand } from '@/lib/tracking/geometry';
import { CONFIG } from '@/lib/config';

describe('windowFromTwoHands', () => {
  it('builds a level window at aspect 1', () => {
    const r = windowFromTwoHands({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }, 1);
    expect(r.cx).toBeCloseTo(0.5);
    expect(r.cy).toBeCloseTo(0.5);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.h).toBeCloseTo(0.3);
    expect(r.angle).toBeCloseTo(0);
  });
  it('is order independent', () => {
    const a = windowFromTwoHands({ x: 0.3, y: 0.4 }, { x: 0.7, y: 0.6 }, 1);
    const b = windowFromTwoHands({ x: 0.7, y: 0.6 }, { x: 0.3, y: 0.4 }, 1);
    expect(b).toEqual(a);
    expect(a.angle).toBeGreaterThan(0);
  });
  it('clamps width to min', () => {
    const r = windowFromTwoHands({ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.5 }, 1);
    expect(r.w).toBe(CONFIG.windowMinW);
  });
  it('corrects for 16:9', () => {
    const A = 16 / 9;
    const r = windowFromTwoHands({ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }, A);
    expect(r.w).toBeCloseTo(0.4);
    expect(r.h).toBeCloseTo((0.4 * A) / CONFIG.windowAspect);
    // vertical tips: pixel-space angle is 90deg-ish, distance in height units
    const v = windowFromTwoHands({ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.8 }, A);
    expect(v.w).toBeCloseTo(0.6 / A);
  });
});

describe('windowFromOneHand', () => {
  it('hangs below the tip', () => {
    const r = windowFromOneHand({ x: 0.5, y: 0.2 }, 1);
    expect(r.w).toBe(CONFIG.oneHandWindowW);
    expect(r.angle).toBe(0);
    expect(r.cx).toBe(0.5);
    expect(r.cy).toBeCloseTo(0.2 + r.h / 2);
  });
});

describe('boxForFrame (red box always printed during a sequence)', () => {
  const r = { cx: 0.5, cy: 0.55, w: 0.3, h: 0.4, angle: 0.1 }; // well inside the print
  it('uses the tracked box when hands are visible', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(r, null, false, 16 / 9)).toEqual(r);
    expect(boxForFrame(r, null, true, 16 / 9)).toEqual(r);
  });
  it('shows nothing while idle without hands', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(null, r, false, 16 / 9)).toBeNull();
  });
  it('keeps the last box, or a centred default, while shooting', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(null, r, true, 16 / 9)).toEqual(r);
    const d = boxForFrame(null, null, true, 16 / 9)!;
    expect(d).toMatchObject({ cx: 0.5, cy: 0.5, w: 0.45, angle: 0 });
    expect(d.h).toBeGreaterThan(0);
    expect(d.h).toBeLessThan(1);
  });
});

describe('fitToPrint (box stays inside the 4:3 strip crop)', () => {
  const A = 16 / 9;
  const corners = (b: { cx: number; cy: number; w: number; h: number; angle: number }) => {
    // Corners in (width-fraction, height-fraction) coordinates.
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const hw = (b.w * A) / 2, hh = b.h / 2; // height units
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => ({
      x: b.cx + (x * c - y * s) / A,
      y: b.cy + (x * s + y * c),
    }));
  };
  const insidePrint = (b: Parameters<typeof corners>[0]) => {
    const printW = (4 / 3) / A;
    const x0 = (1 - printW) / 2;
    return corners(b).every((p) => p.x >= x0 - 1e-9 && p.x <= 1 - x0 + 1e-9 && p.y >= 0 && p.y <= 1);
  };
  it('a box from hands spread wide is shrunk into the printed area', async () => {
    const { fitToPrint } = await import('@/lib/tracking/geometry');
    const wide = { cx: 0.5, cy: 0.5, w: 0.9, h: (0.9 * A) / (4 / 3), angle: 0 };
    expect(insidePrint(wide)).toBe(false);
    const f = fitToPrint(wide, A);
    expect(insidePrint(f)).toBe(true);
    expect(f.w / f.h).toBeCloseTo(wide.w / wide.h, 6);
  });
  it('a tilted box near the edge is moved and fitted inside', async () => {
    const { fitToPrint } = await import('@/lib/tracking/geometry');
    const b = { cx: 0.92, cy: 0.1, w: 0.5, h: (0.5 * A) / (4 / 3), angle: 0.4 };
    expect(insidePrint(fitToPrint(b, A))).toBe(true);
  });
  it('a small centred box is left alone', async () => {
    const { fitToPrint } = await import('@/lib/tracking/geometry');
    const b = { cx: 0.5, cy: 0.55, w: 0.3, h: (0.3 * A) / (4 / 3), angle: 0.1 };
    expect(fitToPrint(b, A)).toEqual(b);
  });
});
