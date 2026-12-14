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
  const box = tracked ?? (running ? (lastTracked ?? defaultShotRect(videoAspect)) : null);
  // Always fitted to the printed area, so what the guest sees is what lands on the strip.
  return box && fitToPrint(box, videoAspect);
}

/** Aspect of each photo on the strip (lib/strip/layout.ts: 1120x840). */
const PRINT_ASPECT = 4 / 3;
/** Gap kept between the box and the printed edge, and room above it for the time label. */
const PRINT_MARGIN = 0.03;
const LABEL_ROOM = 0.06;

/**
 * Shrinks and moves the box so all of it (rotation and time label included) sits inside
 * the part of the frame that is printed on the strip: the centred 4:3 crop of the video.
 * Without this, hands spread wide make a box larger than the print, and the strip crop
 * cuts every red edge away.
 */
export function fitToPrint(r: WindowRect, videoAspect: number): WindowRect {
  // Printed region in normalized units: full height, centred width.
  const printW = Math.min(1, PRINT_ASPECT / videoAspect);
  const x0 = (1 - printW) / 2;
  const cos = Math.abs(Math.cos(r.angle));
  const sin = Math.abs(Math.sin(r.angle));
  const wH = r.w * videoAspect; // box width in height units
  // Half extents of the rotated box: x as a fraction of width, y of height.
  const ex = (wH * cos + r.h * sin) / 2 / videoAspect;
  const ey = (wH * sin + r.h * cos) / 2;
  const availX = printW / 2 - PRINT_MARGIN;
  const availY = (1 - PRINT_MARGIN * 2 - LABEL_ROOM) / 2;
  const s = Math.min(1, availX / ex, availY / ey);
  const hx = ex * s;
  const hy = ey * s;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return {
    cx: clamp(r.cx, x0 + PRINT_MARGIN + hx, 1 - x0 - PRINT_MARGIN - hx),
    cy: clamp(r.cy, PRINT_MARGIN + LABEL_ROOM + hy, 1 - PRINT_MARGIN - hy),
    w: r.w * s,
    h: r.h * s,
    angle: r.angle,
  };
}
