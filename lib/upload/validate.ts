import 'server-only';
import { timingSafeEqual } from 'node:crypto';

export const STRIP_PATH_RE = /^strips\/[A-Za-z0-9_-]{12}\.jpg$/;

/** Thrown for a bad/absent booth key (route maps to 401). */
export class UploadAuthError extends Error {}
/** Thrown for a malformed request (route maps to 400). */
export class UploadRequestError extends Error {}

function keysEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function validateUploadRequest(
  pathname: string,
  clientPayload: string | null,
  boothKey: string | undefined,
): void {
  if (!boothKey) throw new Error('BOOTH_KEY is not configured');
  let key: unknown;
  try {
    key = (JSON.parse(clientPayload ?? '') as { key?: unknown } | null)?.key;
  } catch {
    throw new UploadRequestError('Malformed client payload');
  }
  if (typeof key !== 'string') throw new UploadRequestError('Malformed client payload');
  if (!keysEqual(key, boothKey)) throw new UploadAuthError('Invalid booth key');
  if (!STRIP_PATH_RE.test(pathname)) throw new UploadRequestError('Invalid pathname');
}
