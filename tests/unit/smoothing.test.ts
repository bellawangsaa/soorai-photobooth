import { describe, it, expect } from 'vitest';
import { createSmoother } from '@/lib/tracking/smoothing';
import type { WindowRect } from '@/lib/tracking/geometry';

const rect = (o: Partial<WindowRect> = {}): WindowRect => ({ cx: 0, cy: 0, w: 0.3, h: 0.2, angle: 0, ...o });

describe('createSmoother', () => {
  it('applies EMA', () => {
    const s = createSmoother();
    s.next(rect({ cx: 0 }));
    expect(s.next(rect({ cx: 1 }))!.cx).toBeCloseTo(0.35);
  });
  it('averages angle across the wrap', () => {
    const s = createSmoother();
    s.next(rect({ angle: 3.1 }));
    const a = s.next(rect({ angle: -3.1 }))!.angle;
    expect(Math.abs(a)).toBeGreaterThan(3);
  });
  it('holds for 4 nulls then returns null on the 5th', () => {
    const s = createSmoother();
    const first = s.next(rect({ cx: 0.4 }));
    for (let i = 0; i < 4; i++) expect(s.next(null)).toEqual(first);
    expect(s.next(null)).toBeNull();
  });
});
