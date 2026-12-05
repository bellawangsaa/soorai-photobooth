'use client';

// One camera stream per page, shared across guests: the Name screen warms it so
// the Shoot screen starts instantly, and it stays open between sessions (kiosk).
let cached: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;

const isLive = (s: MediaStream) => s.getVideoTracks().some((t) => t.readyState === 'live');

export function acquireCamera(): Promise<MediaStream> {
  if (cached && isLive(cached)) return Promise.resolve(cached);
  cached = null;
  if (!pending) {
    pending = navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((s) => {
        cached = s;
        return s;
      })
      .finally(() => {
        pending = null; // a failure can be retried later (e.g. camera plugged in)
      });
  }
  return pending;
}

/** Stops the shared stream (after a play/model failure); the next acquire reopens it. */
export function releaseCamera(): void {
  cached?.getTracks().forEach((t) => t.stop());
  cached = null;
}
