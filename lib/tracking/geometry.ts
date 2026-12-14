import { CONFIG } from '@/lib/config';
import type { Pt } from './pinch';

/** Normalized video units (w as fraction of video width, h of video height); angle in radians. */
export type WindowRect = { cx: number; cy: number; w: number; h: number; angle: number };

// Height of a window of normalized width w, in normalized video height units.
// Pixel space is (x * videoAspect, y), so width in height-units is w * videoAspect.
const heightFor = (w: number, videoAspect: number) => (w * videoAspect) / CONFIG.windowAspect;

export function windowFromTwoHands(a: Pt, b: Pt, videoAspect: number): WindowRect {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const dx = (right.x - left.x) * videoAspect;
  const dy = right.y - left.y;
  const w = Math.min(CONFIG.windowMaxW, Math.max(CONFIG.windowMinW, Math.hypot(dx, dy) / videoAspect));
  return {
    cx: (left.x + right.x) / 2,
    cy: (left.y + right.y) / 2,
    w,
    h: heightFor(w, videoAspect),
    angle: Math.atan2(dy, dx),
  };
}

export function windowFromOneHand(tip: Pt, videoAspect: number): WindowRect {
  const w = CONFIG.oneHandWindowW;
  const h = heightFor(w, videoAspect);
  return { cx: tip.x, cy: tip.y + h / 2, w, h, angle: 0 };
}

/** Box used for the photos when no hand was ever seen: centred, a bit under half the width. */
export function defaultShotRect(videoAspect: number): WindowRect {
  const w = 0.45;
  return { cx: 0.5, cy: 0.5, w, h: heightFor(w, videoAspect), angle: 0 };
}

/**
 * The box to show and print. Idle: only while hands are tracked. During a shot sequence
 * the box must always land in the photos, even if the guest lowers their hands: keep the
 * last tracked box, or a centred default if none was ever seen.
 */
export function boxForFrame(
  tracked: WindowRect | null,
  lastTracked: WindowRect | null,
  running: boolean,
  videoAspect: number,
): WindowRect | null {
  if (tracked) return tracked;
  if (!running) return null;
  return lastTracked ?? defaultShotRect(videoAspect);
}
