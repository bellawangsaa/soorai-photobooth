import type { WindowRect } from './geometry';

const TWO_PI = Math.PI * 2;
const MAX_HOLD = 4; // the 5th consecutive null returns null

const wrap = (a: number) => {
  let r = (a + Math.PI) % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r - Math.PI;
};

export function createSmoother(alpha = 0.35) {
  let prev: WindowRect | null = null;
  let nulls = 0;

  function next(r: WindowRect | null): WindowRect | null {
    if (r === null) {
      nulls += 1;
      if (nulls > MAX_HOLD) {
        prev = null;
        return null;
      }
      return prev;
    }
    nulls = 0;
    if (!prev) {
      prev = { ...r };
      return prev;
    }
    const p = prev;
    prev = {
      cx: p.cx + (r.cx - p.cx) * alpha,
      cy: p.cy + (r.cy - p.cy) * alpha,
      w: p.w + (r.w - p.w) * alpha,
      h: p.h + (r.h - p.h) * alpha,
      angle: wrap(p.angle + wrap(r.angle - p.angle) * alpha),
    };
    return prev;
  }

  return { next };
}
