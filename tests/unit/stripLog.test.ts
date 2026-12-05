import { describe, it, expect, afterEach, vi } from 'vitest';
import { logStrip, readStripLog, STRIP_LOG_KEY, STRIP_LOG_MAX } from '@/lib/upload/stripLog';

function stubStorage() {
  const store: Record<string, string> = {};
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
  });
  return store;
}

describe('stripLog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('appends name, id, ISO time and status', () => {
    stubStorage();
    logStrip({ name: 'Raff', id: 'abc', status: 'queued' }, new Date('2026-12-05T10:00:00Z'));
    logStrip({ name: 'Sari', id: 'def', status: 'uploaded' }, new Date('2026-12-05T10:01:00Z'));
    expect(readStripLog()).toEqual([
      { name: 'Raff', id: 'abc', at: '2026-12-05T10:00:00.000Z', status: 'queued' },
      { name: 'Sari', id: 'def', at: '2026-12-05T10:01:00.000Z', status: 'uploaded' },
    ]);
  });

  it(`keeps only the newest ${STRIP_LOG_MAX} entries`, () => {
    const store = stubStorage();
    for (let i = 0; i < STRIP_LOG_MAX + 7; i++) logStrip({ name: `n${i}`, id: `id${i}`, status: 'queued' });
    const log = readStripLog();
    expect(log).toHaveLength(STRIP_LOG_MAX);
    expect(log[0].id).toBe('id7');
    expect(log.at(-1)!.id).toBe(`id${STRIP_LOG_MAX + 6}`);
    expect(JSON.parse(store[STRIP_LOG_KEY])).toHaveLength(STRIP_LOG_MAX);
  });

  it('never throws when storage is unavailable or corrupt', () => {
    expect(() => logStrip({ name: 'x', id: 'y', status: 'queued' })).not.toThrow(); // no localStorage
    expect(readStripLog()).toEqual([]);
    const store = stubStorage();
    store[STRIP_LOG_KEY] = '{oops';
    expect(readStripLog()).toEqual([]);
    logStrip({ name: 'x', id: 'y', status: 'queued' });
    expect(readStripLog()).toHaveLength(1);
  });
});
