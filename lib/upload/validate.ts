import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { CONFIG } from '@/lib/config';

export const STRIP_PATH_RE = /^strips\/[A-Za-z0-9_-]{12}\.jpg$/;

/** Thrown for a bad/absent booth key (route maps to 401). */
export class UploadAuthError extends Error {}
/** Thrown for server misconfiguration, e.g. missing BOOTH_KEY (route maps to 500). */
export class UploadConfigError extends Error {}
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
  if (!boothKey) throw new UploadConfigError('BOOTH_KEY is not configured');
  let key: unknown;
  try {
    key = (JSON.parse(clientPayload ?? '') as { key?: unknown } | null)?.key;
  } catch {
    throw new UploadRequestError('Malformed client payload');
  }
  // No stored key on the client (null/absent) is an auth failure, not a malformed request.
  if (key === null || key === undefined) throw new UploadAuthError('Missing booth key');
  if (typeof key !== 'string') throw new UploadRequestError('Malformed client payload');
  if (!keysEqual(key, boothKey)) throw new UploadAuthError('Invalid booth key');
  if (!STRIP_PATH_RE.test(pathname)) throw new UploadRequestError('Invalid pathname');
}

/**
 * Token options. allowOverwrite makes client retries idempotent: if an earlier
 * attempt committed but its response was lost/aborted, the retry must not fail
 * with "blob already exists". Safe: ids are 72-bit random and the route is key-gated.
 */
export function buildTokenOptions() {
  return {
    allowedContentTypes: ['image/jpeg'],
    maximumSizeInBytes: CONFIG.maxUploadBytes,
    addRandomSuffix: false,
    allowOverwrite: true,
  };
}
