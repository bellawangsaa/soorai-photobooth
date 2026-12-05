import { describe, it, expect } from 'vitest';
import { createPinchDetector, pinchRatio, type Pt } from '@/lib/tracking/pinch';

describe('pinchRatio', () => {
  it('is thumb-index distance over palm size', () => {
    const lm: Pt[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
    lm[0] = { x: 0, y: 0 };
    lm[9] = { x: 0, y: 0.4 };
    lm[4] = { x: 0.1, y: 0.1 };
    lm[8] = { x: 0.1, y: 0.2 };
    expect(pinchRatio(lm)).toBeCloseTo(0.25, 5);
  });
});

describe('createPinchDetector', () => {
  it('tracks progress, fires once, uses hysteresis and re-arms', () => {
    const d = createPinchDetector();
    expect(d.update(0.5, 0).closed).toBe(false);
    expect(d.update(0.2, 0)).toMatchObject({ closed: true, fired: false });
    const half = d.update(0.2, 250);
    expect(half.progress).toBeCloseTo(0.5, 5);
    expect(half.fired).toBe(false);
    expect(d.update(0.2, 500)).toMatchObject({ progress: 1, fired: true });
    expect(d.update(0.2, 700).fired).toBe(false);
    expect(d.update(0.3, 800)).toMatchObject({ closed: true, fired: false });
    expect(d.update(0.4, 900).closed).toBe(false);
    expect(d.update(0.2, 1000).fired).toBe(false);
    expect(d.update(0.2, 1500).fired).toBe(true);
  });

  it('null ratio resets progress', () => {
    const d = createPinchDetector();
    d.update(0.2, 0);
    expect(d.update(0.2, 250).progress).toBeGreaterThan(0);
    expect(d.update(null, 300)).toMatchObject({ closed: false, progress: 0, fired: false });
  });

  it('reset clears state', () => {
    const d = createPinchDetector();
    d.update(0.2, 0);
    d.reset();
    expect(d.update(0.2, 600).fired).toBe(false);
  });
});
