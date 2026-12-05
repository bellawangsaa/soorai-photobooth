/**
 * - loading: camera or model still starting
 * - ready: camera live and hand tracking running
 * - no-tracking: camera live, hand model failed (Space still takes real photos)
 * - no-camera: the camera itself failed (Space takes placeholder photos)
 */
export type TrackingStatus = 'loading' | 'ready' | 'no-tracking' | 'no-camera';

type VideoLike = { srcObject: MediaProvider | null; play(): Promise<void> };

export interface StartTrackingDeps<V extends VideoLike, L> {
  acquireCamera(): Promise<MediaStream>;
  /** Stops the shared stream. Only for a real camera failure, never because the guest left. */
  releaseCamera(): void;
  initModel(): Promise<L>;
  getVideo(): V | null;
  /** True once the Shoot screen unmounted (guest left mid-startup). */
  isCancelled(): boolean;
  setStatus(s: TrackingStatus): void;
}

/**
 * Camera first, then the hand model, with separate failure handling:
 * a model failure keeps the video running; only a camera failure releases the camera.
 * Resolves with the video and model once tracking can run, otherwise null.
 */
export async function startTracking<V extends VideoLike, L>(
  d: StartTrackingDeps<V, L>,
): Promise<{ video: V; landmarker: L } | null> {
  let stream: MediaStream;
  try {
    stream = await d.acquireCamera();
  } catch (err) {
    if (d.isCancelled()) return null;
    // NotAllowed / NotFound / NotSupported / NotReadable etc.: the camera is unusable.
    console.warn('getUserMedia failed', err);
    d.setStatus('no-camera');
    return null;
  }
  // The stream is shared (lib/tracking/camera.ts) and stays on between guests.
  if (d.isCancelled()) return null;
  const video = d.getVideo();
  if (!video) return null;

  try {
    video.srcObject = stream;
    await video.play();
  } catch (err) {
    // Unmount nulls srcObject, which rejects play() with AbortError: not a camera fault.
    if (d.isCancelled()) return null;
    console.error('camera playback failed', err);
    d.releaseCamera(); // the next acquire reopens it
    video.srcObject = null;
    d.setStatus('no-camera');
    return null;
  }

  let landmarker: L;
  try {
    landmarker = await d.initModel();
  } catch (err) {
    if (d.isCancelled()) return null;
    // The camera works: keep the video live so Space still takes real photos.
    console.error('hand model failed to load', err);
    d.setStatus('no-tracking');
    return null;
  }
  if (d.isCancelled()) return null;
  d.setStatus('ready');
  return { video, landmarker };
}
