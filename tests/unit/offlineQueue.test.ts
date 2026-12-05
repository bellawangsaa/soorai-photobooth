import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { clear } from 'idb-keyval';
import { enqueue, queueSize, flushQueue, localFilename } from '@/lib/upload/offlineQueue';

const item = (id: string, createdAt: number) => ({
  id,
  name: 'Raff',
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

describe('localFilename', () => {
  it('formats local time', () => {
    expect(localFilename('Raff', new Date(2026, 11, 5, 14, 30, 5))).toBe('raff_20261205-143005.jpg');
  });
});
