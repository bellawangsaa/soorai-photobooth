import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { clear } from 'idb-keyval';
import { enqueue, queueSize, flushQueue, localFilename } from '@/lib/upload/offlineQueue';
import { UploadAuthFailedError } from '@/lib/upload/uploadStrip';
import { keyStatus, resetKeyStatusForTests } from '@/lib/upload/keyStatus';
import { readStripLog } from '@/lib/upload/stripLog';

function stubStorage(store: Record<string, string>) {
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
  });
}

const item = (id: string, createdAt: number) => ({
  id,
  blob: new Blob([`data-${id}`], { type: 'image/jpeg' }),
  createdAt,
});

describe('offlineQueue', () => {
  beforeEach(async () => {
    await clear();
  });

  it('enqueue 2 -> queueSize 2', async () => {
    await enqueue(item('a', 1));
    await enqueue(item('b', 2));
    expect(await queueSize()).toBe(2);
  });

  it('flush stops at first failure, then resumes; oldest first; blob intact', async () => {
    await enqueue(item('b', 2));
    await enqueue(item('a', 1));
    const seen: string[] = [];
    const bodies: string[] = [];
    const failSecond = async (blob: Blob, id: string) => {
      if (seen.length === 1) throw new Error('offline');
      seen.push(id);
      bodies.push(await blob.text());
      expect(blob.type).toBe('image/jpeg');
      return { url: 'u' };
    };
    expect(await flushQueue(failSecond)).toEqual({ uploaded: 1, remaining: 1 });
    expect(seen).toEqual(['a']);
    expect(bodies).toEqual(['data-a']);
    const ok = async (_b: Blob, id: string) => {
      seen.push(id);
      return { url: 'u' };
    };
    expect(await flushQueue(ok)).toEqual({ uploaded: 1, remaining: 0 });
    expect(seen).toEqual(['a', 'b']);
  });

  it('concurrent flushes share one run', async () => {
    await enqueue(item('a', 1));
    let calls = 0;
    const up = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 10));
      return { url: 'u' };
    };
    const [r1, r2] = await Promise.all([flushQueue(up), flushQueue(up)]);
    expect(calls).toBe(1);
    expect(r1).toEqual(r2);
  });
});

describe('offlineQueue hardening', () => {
  beforeEach(async () => {
    await clear();
    resetKeyStatusForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetKeyStatusForTests();
  });

  it('a hung item is cut off by the per-item timeout and releases the in-flight guard (C1)', async () => {
    await enqueue(item('a', 1));
    const hang = () => new Promise<never>(() => {});
    const t0 = Date.now();
    expect(await flushQueue(hang, 50)).toEqual({ uploaded: 0, remaining: 1 });
    expect(Date.now() - t0).toBeLessThan(1000);
    // A new flush runs (the guard was released) and can upload the same item.
    const ok = vi.fn(async () => ({ url: 'u' }));
    expect(await flushQueue(ok, 50)).toEqual({ uploaded: 1, remaining: 0 });
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('a 401 stops the queue until a new key is stored (I2)', async () => {
    const store: Record<string, string> = { 'booth-key': 'old' };
    stubStorage(store);
    await enqueue(item('a', 1));
    await enqueue(item('b', 2));
    const reject = vi.fn(async () => {
      throw new UploadAuthFailedError();
    });
    expect(await flushQueue(reject)).toEqual({ uploaded: 0, remaining: 2 });
    expect(reject).toHaveBeenCalledTimes(1);
    expect(keyStatus()).toBe('rejected');

    const ok = vi.fn(async () => ({ url: 'u' }));
    expect(await flushQueue(ok)).toEqual({ uploaded: 0, remaining: 2 });
    expect(ok).not.toHaveBeenCalled(); // same key: no retry

    store['booth-key'] = 'new';
    expect(keyStatus()).toBe('ok');
    expect(await flushQueue(ok)).toEqual({ uploaded: 2, remaining: 0 });
  });

  it('logs each flushed strip as uploaded in the persistent log (I3)', async () => {
    stubStorage({ 'booth-key': 'k' });
    await enqueue(item('a', 1));
    await flushQueue(async () => ({ url: 'u' }));
    expect(readStripLog()).toEqual([expect.objectContaining({ id: 'a', status: 'uploaded' })]);
  });
});

describe('localFilename', () => {
  it('formats local time and the short strip code', () => {
    expect(localFilename('aB3dE5fG7hJ9', new Date(2026, 11, 5, 14, 30, 5))).toBe('strip_20261205-143005_aB3dE5.jpg');
  });
});
