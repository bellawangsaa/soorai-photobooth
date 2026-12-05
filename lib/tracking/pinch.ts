import { CONFIG } from '@/lib/config';

/** Normalized 0..1 coordinates, already mirrored for display. */
export type Pt = { x: number; y: number };

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Thumb-tip to index-tip distance over palm size (wrist to middle MCP). */
export function pinchRatio(lm: Pt[]): number {
  return dist(lm[4], lm[8]) / dist(lm[0], lm[9]);
}

export type PinchState = { closed: boolean; progress: number; fired: boolean };

export function createPinchDetector(opts: { closeAt?: number; openAt?: number; holdMs?: number } = {}) {
  const closeAt = opts.closeAt ?? CONFIG.pinchClose;
  const openAt = opts.openAt ?? CONFIG.pinchOpen;
  const holdMs = opts.holdMs ?? CONFIG.pinchHoldMs;

  let closed = false;
  let closedAtMs = 0;
  let fired = false;

  function reset() {
    closed = false;
    fired = false;
    closedAtMs = 0;
  }

  function update(ratio: number | null, nowMs: number): PinchState {
    if (ratio === null || ratio > openAt) {
      reset();
      return { closed: false, progress: 0, fired: false };
    }
    if (!closed && ratio < closeAt) {
      closed = true;
      closedAtMs = nowMs;
      fired = false;
    }
    if (!closed) return { closed: false, progress: 0, fired: false };

    const progress = Math.min(1, Math.max(0, (nowMs - closedAtMs) / holdMs));
    let justFired = false;
    if (progress >= 1 && !fired) {
      fired = true;
      justFired = true;
    }
    return { closed: true, progress, fired: justFired };
  }

  return { update, reset };
}
