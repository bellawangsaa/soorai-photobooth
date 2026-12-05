import { describe, it, expect, vi } from 'vitest';
import { validateUploadRequest, buildTokenOptions, UploadAuthError, UploadConfigError } from '@/lib/upload/validate';

const ok = 'strips/abcDEF123_-x.jpg';
const payload = (key: unknown) => JSON.stringify({ key });

describe('validateUploadRequest', () => {
  it('passes a valid request', () => {
    expect(() => validateUploadRequest(ok, payload('secret'), 'secret')).not.toThrow();
  });
  it('rejects a wrong key (401-class)', () => {
    expect(() => validateUploadRequest(ok, payload('nope'), 'secret')).toThrow(UploadAuthError);
    expect(() => validateUploadRequest(ok, payload('secre'), 'secret')).toThrow(UploadAuthError);
  });
  it('rejects a missing or empty BOOTH_KEY env', () => {
    expect(() => validateUploadRequest(ok, payload('x'), undefined)).toThrow(UploadConfigError);
    expect(() => validateUploadRequest(ok, payload(''), '')).toThrow(UploadConfigError);
  });
  it('rejects bad pathnames', () => {
    for (const p of ['strips/../x.jpg', 'strips/short.jpg', 'other/abcDEF123_-x.jpg', 'strips/abcDEF123_-x.png', 'strips/abcDEF123_-xy.jpg'])
      expect(() => validateUploadRequest(p, payload('secret'), 'secret')).toThrow();
  });
  it('rejects malformed, absent or non-string-key payloads with an Error', () => {
    for (const p of [null, '', '{not json', '123', 'null', payload(42)])
      expect(() => validateUploadRequest(ok, p, 'secret')).toThrow(Error);
  });
});

describe('missing client key', () => {
  it('is an auth failure', () => {
    expect(() => validateUploadRequest(ok, payload(null), 'secret')).toThrow(UploadAuthError);
    expect(() => validateUploadRequest(ok, '{}', 'secret')).toThrow(UploadAuthError);
  });
});

describe('buildTokenOptions', () => {
  it('allows overwrite so retries are idempotent', () => {
    expect(buildTokenOptions()).toMatchObject({
      allowedContentTypes: ['image/jpeg'],
      maximumSizeInBytes: 3_000_000,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  });
});

describe('findStripUrl', () => {
  it('returns null for invalid ids without calling list', async () => {
    const list = vi.fn();
    vi.resetModules();
    vi.doMock('@vercel/blob', () => ({ list }));
    const { findStripUrl } = await import('@/lib/blob/findStrip');
    expect(await findStripUrl('../etc')).toBeNull();
    expect(await findStripUrl('short')).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });
  it('returns the first url or null', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ blobs: [{ pathname: 'strips/abcDEF123_-x.jpg', url: 'https://b/x.jpg' }] })
      .mockResolvedValueOnce({ blobs: [] });
    vi.resetModules();
    vi.doMock('@vercel/blob', () => ({ list }));
    const { findStripUrl } = await import('@/lib/blob/findStrip');
    expect(await findStripUrl('abcDEF123_-x')).toBe('https://b/x.jpg');
    expect(list).toHaveBeenCalledWith({ prefix: 'strips/abcDEF123_-x.jpg', limit: 1 });
    expect(await findStripUrl('abcDEF123_-x')).toBeNull();
  });
});
