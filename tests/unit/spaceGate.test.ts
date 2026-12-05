import { describe, it, expect } from 'vitest';
import { canStartWithSpace } from '@/lib/tracking/spaceGate';

const frames = { readyState: 4, videoWidth: 1280 };
const noFrames = { readyState: 0, videoWidth: 0 };

describe('canStartWithSpace (M6)', () => {
  it('ignores Space while the camera is starting and the video has no frames', () => {
    expect(canStartWithSpace('loading', noFrames)).toBe(false);
    expect(canStartWithSpace('loading', null)).toBe(false);
    expect(canStartWithSpace('loading', { readyState: 1, videoWidth: 1280 })).toBe(false);
  });
  it('allows Space once the video has frames, even before the model is ready', () => {
    expect(canStartWithSpace('loading', frames)).toBe(true);
    expect(canStartWithSpace('ready', frames)).toBe(true);
    expect(canStartWithSpace('no-tracking', frames)).toBe(true);
  });
  it('blocks a no-tracking screen whose video lost its frames', () => {
    expect(canStartWithSpace('no-tracking', noFrames)).toBe(false);
  });
  it('allows Space when the camera failed (placeholder shots by design)', () => {
    expect(canStartWithSpace('no-camera', null)).toBe(true);
    expect(canStartWithSpace('no-camera', noFrames)).toBe(true);
  });
});
