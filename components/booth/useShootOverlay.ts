'use client';
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { BRAND } from '@/lib/brand';
import { coverCrop } from '@/lib/strip/capture';
import { boxLabel, drawDetectionBox } from '@/lib/strip/drawWindow';
import { createPinchDetector, type Pt } from '@/lib/tracking/pinch';
import { boxForFrame, windowFromOneHand, windowFromTwoHands, type WindowRect } from '@/lib/tracking/geometry';
import { createSmoother } from '@/lib/tracking/smoothing';
import type { HandsData } from '@/lib/tracking/useHandTracking';

export const FALLBACK_W = 1280;
export const FALLBACK_H = 720;

/** Frame size of the video, or a 16:9 fallback when there is no camera. */
export function frameSize(video: HTMLVideoElement | null) {
  if (video && video.videoWidth > 0 && video.videoHeight > 0) {
    return { w: video.videoWidth, h: video.videoHeight };
  }
  return { w: FALLBACK_W, h: FALLBACK_H };
}

/** The hand with the smallest non-null pinch ratio, if any. */
function mostPinched(hands: HandsData): { ratio: number; tip: Pt } | null {
  let best: { ratio: number; tip: Pt } | null = null;
  for (let i = 0; i < hands.ratios.length; i++) {
    const r = hands.ratios[i];
    const tip = hands.tips[i];
    if (r !== null && tip && (!best || r < best.ratio)) best = { ratio: r, tip };
  }
  return best;
}

function drawRing(ctx: CanvasRenderingContext2D, tip: Pt, progress: number) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const s = W / FALLBACK_W;
  const r = 26 * s;
  const x = tip.x * W;
  const y = tip.y * H;
  const start = -Math.PI / 2;
  ctx.save();
  ctx.lineWidth = 7 * s;
  ctx.strokeStyle = 'rgba(17,17,20,0.55)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = 'rgba(242,241,235,0.85)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 7 * s;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = BRAND.vermilion;
  ctx.beginPath();
  ctx.arc(x, y, r, start, start + Math.PI * 2 * progress);
  ctx.stroke();
  ctx.fillStyle = progress >= 1 ? BRAND.vermilion : BRAND.ivory;
  ctx.beginPath();
  ctx.arc(x, y, 4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Runs the overlay rAF loop: smoothed window, pinch ring, pinch trigger.
 * Reads refs only; never sets React state. Returns the current window rect ref
 * so a capture can print exactly what is on screen.
 */
export function useShootOverlay(opts: {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  handsRef: MutableRefObject<HandsData>;
  runningRef: MutableRefObject<boolean>;
  onPinchRef: MutableRefObject<() => void>;
}): MutableRefObject<WindowRect | null> {
  const windowRef = useRef<WindowRect | null>(null);
  const { videoRef, canvasRef, handsRef, runningRef, onPinchRef } = opts;

  useEffect(() => {
    const smoother = createSmoother();
    let lastTracked: WindowRect | null = null;
    const pinch = createPinchDetector();
    let raf = 0;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const video = videoRef.current;
      const { w, h } = frameSize(video);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const aspect = w / h;

      const hands = handsRef.current;
      const tips = hands.tips;
      const raw =
        tips.length >= 2
          ? windowFromTwoHands(tips[0], tips[1], aspect)
          : tips.length === 1
            ? windowFromOneHand(tips[0], aspect)
            : null;
      const tracked = smoother.next(raw);
      if (tracked) lastTracked = tracked;
      // While shooting, the box stays (last position, or centred) so it is in every photo.
      const rect = boxForFrame(tracked, lastTracked, runningRef.current, aspect);
      windowRef.current = rect;

      const p = mostPinched(hands);
      const state = pinch.update(p ? p.ratio : null, performance.now());
      if (state.fired && !runningRef.current) onPinchRef.current();

      ctx.clearRect(0, 0, w, h);
      if (rect) drawDetectionBox(ctx, rect, boxLabel());
      if (p && state.closed && !runningRef.current) drawRing(ctx, p.tip, state.progress);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, canvasRef, handsRef, runningRef, onPinchRef]);

  return windowRef;
}

/**
 * What the guest saw: the mirrored video frame (or Obsidian when there is no camera)
 * plus the current window, cropped to the region the screen shows with
 * `object-fit: cover` at `displayAspect`. The overlay canvas is the same size as the
 * video and uses the same cover fit, so the window lands exactly where it was on screen.
 */
export function captureFrame(
  video: HTMLVideoElement | null,
  rect: WindowRect | null,
  displayAspect: number,
): string {
  const { w, h } = frameSize(video);
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const ctx = full.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  const live = video && video.readyState >= 2 && video.videoWidth > 0;
  if (live) {
    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = BRAND.obsidian;
    ctx.fillRect(0, 0, w, h);
  }
  // The window is drawn in full-frame display coordinates (where the tips live).
  if (rect) drawDetectionBox(ctx, rect, boxLabel());

  // The cover crop is centred, so it is the same region in mirrored and source space.
  const { sx, sy, sw, sh } = coverCrop(w, h, displayAspect);
  if (sw === w && sh === h) return full.toDataURL('image/jpeg', 0.9);
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('2d context unavailable');
  octx.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL('image/jpeg', 0.9);
}

/** Plain Obsidian frame, used when a capture fails. */
export function placeholderFrame(displayAspect: number): string {
  const h = FALLBACK_H;
  const w = Math.round(h * (displayAspect > 0 ? displayAspect : FALLBACK_W / FALLBACK_H));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.fillStyle = BRAND.obsidian;
  ctx.fillRect(0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.9);
}
