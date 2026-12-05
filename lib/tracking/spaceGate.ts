import type { TrackingStatus } from './startTracking';

type VideoFrames = { readyState: number; videoWidth: number } | null;

/**
 * Space may start the sequence only when a shot would show something real:
 * the video has frames, or the camera has definitely failed (placeholder shots by design).
 * While the camera is still starting, Space is ignored so shots are never blank.
 */
export function canStartWithSpace(status: TrackingStatus, video: VideoFrames): boolean {
  if (status === 'no-camera') return true;
  return !!video && video.readyState >= 2 && video.videoWidth > 0;
}
