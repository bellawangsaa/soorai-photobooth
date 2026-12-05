import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadWithRetry, newStripId, UploadFailedError } from '@/lib/upload/uploadStrip';
import { getBoothKey, captureBoothKeyFromUrl } from '@/lib/upload/boothKey';
import { CONFIG } from '@/lib/config';

const blob = new Blob(['x'], { type: 'image/jpeg' });

function clock() {
  let t = 0;
  return {
    now: () => t,
    sleep: vi.fn(async (ms: number) => {
      t += ms;
    }),
    advance: (ms: number) => (t += ms),
  };
}

describe('newStripId', () => {
  it('is 12 url-safe chars and unique', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const id = newStripId();
      expect(id).toMatch(/^[A-Za-z0-9_-]{12}$/);
      ids.add(id);
    }
    expect(ids.size).toBe(100);
  });
});

describe('uploadWithRetry', () => {
  it('fail, fail, ok resolves after 2 sleeps (1s, 3s)', async () => {
    const c = clock();
    const upload = vi
      .fn()
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new Error('b'))
      .mockResolvedValueOnce({ url: 'https://b/x.jpg' });
    const r = await uploadWithRetry(blob, 'abcDEF123_-x', { upload, sleep: c.sleep, now: c.now });
    expect(r).toEqual({ url: 'https://b/x.jpg' });
    expect(c.sleep.mock.calls.map((x) => x[0])).toEqual([1000, 3000]);
    expect(upload).toHaveBeenCalledTimes(3);
    expect(upload.mock.calls[0][0]).toBe('strips/abcDEF123_-x.jpg');
    expect(upload.mock.calls[0][2]).toMatchObject({ access: 'public', handleUploadUrl: '/api/upload' });
    expect(upload.mock.calls[0][2].abortSignal).toBeInstanceOf(AbortSignal);
  });

  it('throws UploadFailedError after three failures within budget', async () => {
    const c = clock();
    const cause = new Error('last');
    const upload = vi.fn().mockRejectedValueOnce(new Error('1')).mockRejectedValueOnce(new Error('2')).mockRejectedValueOnce(cause);
    const p = uploadWithRetry(blob, 'abcDEF123_-x', { upload, sleep: c.sleep, now: c.now });
    await expect(p).rejects.toBeInstanceOf(UploadFailedError);
    await p.catch((e) => expect(e.cause).toBe(cause));
    expect(upload).toHaveBeenCalledTimes(CONFIG.uploadRetries);
    expect(c.now()).toBeLessThanOrEqual(CONFIG.uploadBudgetMs);
  });

  it('does not start another attempt once the budget is exhausted', async () => {
    const c = clock();
    const upload = vi.fn(async () => {
      c.advance(9500);
      throw new Error('slow');
    });
    await expect(uploadWithRetry(blob, 'abcDEF123_-x', { upload, sleep: c.sleep, now: c.now })).rejects.toBeInstanceOf(UploadFailedError);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(c.now()).toBeLessThanOrEqual(CONFIG.uploadBudgetMs);
  });
});

describe('hung attempt', () => {
  it('is aborted by the budget signal and ends in UploadFailedError', async () => {
    let aborted = false;
    const upload = vi.fn(
      (_p: string, _b: unknown, o: { abortSignal?: AbortSignal }) =>
        new Promise<never>((_, reject) => {
          o.abortSignal!.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('aborted'));
          });
        }),
    );
    const t0 = Date.now();
    await expect(
      uploadWithRetry(blob, 'abcDEF123_-x', { upload: upload as never, budgetMs: 50 }),
    ).rejects.toBeInstanceOf(UploadFailedError);
    expect(aborted).toBe(true);
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(upload).toHaveBeenCalledTimes(1);
  });
});

describe('boothKey', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubWindow(search: string, store: Record<string, string> = {}) {
    const replaceState = vi.fn();
    vi.stubGlobal('window', { location: { search, pathname: '/booth', hash: '' }, history: { replaceState } });
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
    });
    return { store, replaceState };
  }

  it('is null / no-op without a window', () => {
    expect(getBoothKey()).toBeNull();
    expect(() => captureBoothKeyFromUrl()).not.toThrow();
  });
  it('captures ?key= into localStorage and strips it from the URL', () => {
    const { store, replaceState } = stubWindow('?key=abc&x=1');
    captureBoothKeyFromUrl();
    expect(store['booth-key']).toBe('abc');
    expect(replaceState).toHaveBeenCalledWith(null, '', '/booth?x=1');
    expect(getBoothKey()).toBe('abc');
  });
  it('survives a throwing localStorage', () => {
    vi.stubGlobal('window', { location: { search: '?key=abc', pathname: '/b', hash: '' }, history: { replaceState: vi.fn() } });
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(() => captureBoothKeyFromUrl()).not.toThrow();
    expect(getBoothKey()).toBeNull();
  });
});
