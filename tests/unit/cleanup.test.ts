import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { list, del } = vi.hoisted(() => ({ list: vi.fn(), del: vi.fn() }));
vi.mock('@vercel/blob', () => ({ list, del }));

import { selectExpired } from '@/lib/blob/selectExpired';
import { GET } from '@/app/api/cleanup/route';

const NOW = new Date('2026-12-10T12:00:00Z');
const ago = (h: number) => new Date(NOW.getTime() - h * 3600_000);

describe('selectExpired', () => {
  it('keeps 6d23h and selects 7d1h', () => {
    const blobs = [
      { url: 'keep', uploadedAt: ago(6 * 24 + 23) },
      { url: 'drop', uploadedAt: ago(7 * 24 + 1) },
    ];
    expect(selectExpired(blobs, NOW)).toEqual(['drop']);
  });
  it('honours a custom days value', () => {
    expect(selectExpired([{ url: 'a', uploadedAt: ago(30) }], NOW, 1)).toEqual(['a']);
  });
});

describe('GET /api/cleanup', () => {
  const req = (auth?: string) =>
    new Request('http://x/api/cleanup', { headers: auth ? { authorization: auth } : {} });

  beforeEach(() => {
    list.mockReset();
    del.mockReset();
    vi.stubEnv('CRON_SECRET', 's3cret');
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('401 without header, with wrong secret', async () => {
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req('Bearer nope'))).status).toBe(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('401 when CRON_SECRET is unset or empty, even for "Bearer undefined"', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await GET(req('Bearer '))).status).toBe(401);
    expect((await GET(req('Bearer undefined'))).status).toBe(401);
    vi.unstubAllEnvs();
    delete process.env.CRON_SECRET;
    expect((await GET(req('Bearer undefined'))).status).toBe(401);
    expect(list).not.toHaveBeenCalled();
  });

  it('pages through all results and deletes only expired urls', async () => {
    list
      .mockResolvedValueOnce({
        blobs: [
          { url: 'old1', uploadedAt: ago(8 * 24) },
          { url: 'new1', uploadedAt: ago(1) },
        ],
        hasMore: true,
        cursor: 'c1',
      })
      .mockResolvedValueOnce({
        blobs: [{ url: 'old2', uploadedAt: ago(9 * 24) }],
        hasMore: false,
      });
    const res = await GET(req('Bearer s3cret'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 2 });
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenNthCalledWith(1, { prefix: 'strips/', cursor: undefined });
    expect(list).toHaveBeenNthCalledWith(2, { prefix: 'strips/', cursor: 'c1' });
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith(['old1', 'old2']);
  });

  it('skips del when nothing is expired', async () => {
    list.mockResolvedValueOnce({ blobs: [{ url: 'n', uploadedAt: ago(1) }], hasMore: false });
    const res = await GET(req('Bearer s3cret'));
    expect(await res.json()).toEqual({ deleted: 0 });
    expect(del).not.toHaveBeenCalled();
  });
});
