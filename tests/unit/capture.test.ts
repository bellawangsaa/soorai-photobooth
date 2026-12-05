import { describe, it, expect, vi } from 'vitest';
import { coverCrop, captureOrPlaceholder, PLACEHOLDER_DATA_URL } from '@/lib/strip/capture';

describe('coverCrop', () => {
  it('is the full frame when aspects match', () => {
    expect(coverCrop(1280, 720, 16 / 9)).toEqual({ sx: 0, sy: 0, sw: 1280, sh: 720 });
  });
  it('crops top and bottom of a 4:3 frame for a 16:9 display', () => {
    expect(coverCrop(640, 480, 16 / 9)).toEqual({ sx: 0, sy: 60, sw: 640, sh: 360 });
  });
  it('crops the sides of a wide frame for a narrower display', () => {
    expect(coverCrop(1920, 1080, 4 / 3)).toEqual({ sx: 240, sy: 0, sw: 1440, sh: 1080 });
  });
  it('is centred', () => {
    const c = coverCrop(1000, 1000, 2);
    expect(c.sy * 2 + c.sh).toBe(1000);
    expect(c.sw / c.sh).toBeCloseTo(2);
  });
});

describe('captureOrPlaceholder', () => {
  it('returns the capture when it works', () => {
    const onError = vi.fn();
    expect(captureOrPlaceholder(() => 'data:ok', () => 'data:ph', onError)).toBe('data:ok');
    expect(onError).not.toHaveBeenCalled();
  });
  it('falls back to the placeholder when capture throws', () => {
    const onError = vi.fn();
    const out = captureOrPlaceholder(() => { throw new Error('tainted'); }, () => 'data:ph', onError);
    expect(out).toBe('data:ph');
    expect(onError).toHaveBeenCalledTimes(1);
  });
  it('falls back to a constant when the placeholder also fails', () => {
    const out = captureOrPlaceholder(() => { throw new Error('a'); }, () => { throw new Error('b'); }, () => {});
    expect(out).toBe(PLACEHOLDER_DATA_URL);
    expect(out.startsWith('data:image/')).toBe(true);
  });
  it('treats an empty data URL as a failure', () => {
    expect(captureOrPlaceholder(() => '', () => 'data:ph', () => {})).toBe('data:ph');
  });
});
