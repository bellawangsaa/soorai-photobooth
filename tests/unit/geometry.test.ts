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
  const r = { cx: 0.3, cy: 0.4, w: 0.3, h: 0.4, angle: 0.1 };
  it('uses the tracked box when hands are visible', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(r, null, false, 16 / 9)).toBe(r);
    expect(boxForFrame(r, null, true, 16 / 9)).toBe(r);
  });
  it('shows nothing while idle without hands', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(null, r, false, 16 / 9)).toBeNull();
  });
  it('keeps the last box, or a centred default, while shooting', async () => {
    const { boxForFrame } = await import('@/lib/tracking/geometry');
    expect(boxForFrame(null, r, true, 16 / 9)).toBe(r);
    const d = boxForFrame(null, null, true, 16 / 9)!;
    expect(d).toMatchObject({ cx: 0.5, cy: 0.5, w: 0.45, angle: 0 });
    expect(d.h).toBeGreaterThan(0);
    expect(d.h).toBeLessThan(1);
  });
});
