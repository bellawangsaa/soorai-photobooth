import { describe, it, expect, vi, beforeEach } from 'vitest';
import { startTracking, type TrackingStatus } from '@/lib/tracking/startTracking';

const stream = {} as MediaStream;

function setup(over: {
  acquire?: () => Promise<MediaStream>;
  play?: () => Promise<void>;
  init?: () => Promise<string>;
  cancelAt?: 'acquire' | 'play' | 'init';
} = {}) {
  let cancelled = false;
  const statuses: TrackingStatus[] = [];
  const video = {
    srcObject: null as MediaProvider | null,
    play: vi.fn(async () => {
      if (over.cancelAt === 'play') {
        cancelled = true;
        video.srcObject = null; // what the unmount cleanup does
        throw new DOMException('aborted', 'AbortError');
      }
      return over.play?.();
    }),
  };
  const deps = {
    acquireCamera: vi.fn(async () => {
      if (over.cancelAt === 'acquire') cancelled = true;
      return over.acquire ? over.acquire() : stream;
    }),
    releaseCamera: vi.fn(),
    initModel: vi.fn(async () => {
      if (over.cancelAt === 'init') {
        cancelled = true;
        throw new Error('model gone');
      }
      return over.init ? over.init() : 'landmarker';
    }),
    getVideo: () => video,
    isCancelled: () => cancelled,
    setStatus: (s: TrackingStatus) => statuses.push(s),
  };
  return { deps, video, statuses };
}

describe('startTracking', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('camera + model ok: ready, video attached', async () => {
    const { deps, video, statuses } = setup();
    expect(await startTracking(deps)).toEqual({ video, landmarker: 'landmarker' });
    expect(statuses).toEqual(['ready']);
    expect(video.srcObject).toBe(stream);
    expect(deps.releaseCamera).not.toHaveBeenCalled();
  });

  it('model fails: no-tracking, camera kept live and attached (I1)', async () => {
    const { deps, video, statuses } = setup({ init: () => Promise.reject(new Error('wasm 404')) });
    expect(await startTracking(deps)).toBeNull();
    expect(statuses).toEqual(['no-tracking']);
    expect(video.srcObject).toBe(stream);
    expect(deps.releaseCamera).not.toHaveBeenCalled();
  });

  it('getUserMedia fails: no-camera', async () => {
    const { deps, statuses } = setup({ acquire: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) });
    expect(await startTracking(deps)).toBeNull();
    expect(statuses).toEqual(['no-camera']);
    expect(deps.initModel).not.toHaveBeenCalled();
  });

  it('play() fails while mounted: no-camera and the camera is released for a fresh reopen', async () => {
    const { deps, video, statuses } = setup({ play: () => Promise.reject(new Error('NotReadable')) });
    expect(await startTracking(deps)).toBeNull();
    expect(statuses).toEqual(['no-camera']);
    expect(deps.releaseCamera).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
  });

  it('guest leaves during play(): the shared camera is NOT stopped and no status is set', async () => {
    const { deps, statuses } = setup({ cancelAt: 'play' });
    expect(await startTracking(deps)).toBeNull();
    expect(deps.releaseCamera).not.toHaveBeenCalled();
    expect(statuses).toEqual([]);
  });

  it('guest leaves during model load: camera not stopped, no status', async () => {
    const { deps, statuses } = setup({ cancelAt: 'init' });
    expect(await startTracking(deps)).toBeNull();
    expect(deps.releaseCamera).not.toHaveBeenCalled();
    expect(statuses).toEqual([]);
  });

  it('guest leaves during camera acquire: video not touched, no status', async () => {
    const { deps, video, statuses } = setup({ cancelAt: 'acquire' });
    expect(await startTracking(deps)).toBeNull();
    expect(video.play).not.toHaveBeenCalled();
    expect(deps.releaseCamera).not.toHaveBeenCalled();
    expect(statuses).toEqual([]);
  });
});
