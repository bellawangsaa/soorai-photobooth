import { put as blobPut, type upload as blobUploadType } from '@vercel/blob/client';
import { CONFIG } from '@/lib/config';
import { getBoothKey } from './boothKey';

const BACKOFF_MS = [1000, 3000];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const HANDLE_UPLOAD_URL = '/api/upload';

export class UploadFailedError extends Error {
  constructor(cause?: unknown) {
    super('Upload failed', { cause });
    this.name = 'UploadFailedError';
  }
}

/**
 * The token route answered 401: the booth key is missing or rejected. Final, never retried.
 * Extends UploadFailedError so every caller still takes the offline path.
 */
export class UploadAuthFailedError extends UploadFailedError {
  constructor() {
    super();
    this.message = 'Booth key rejected';
    this.name = 'UploadAuthFailedError';
  }
}

/** One attempt ran past its share of the budget (it may still be pending in the background). */
class AttemptTimeoutError extends Error {
  constructor() {
    super('Upload attempt timed out');
    this.name = 'AttemptTimeoutError';
  }
}

export function newStripId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  // 64-char alphabet: mask is unbiased.
  return Array.from(bytes, (b) => ALPHABET[b & 63]).join('');
}

/** Short code printed on the strip and shown offline; staff match it to strips/<id>.jpg by prefix. */
export function stripCode(id: string): string {
  return id.slice(0, 6);
}

/**
 * What `upload()` from @vercel/blob/client does, but with the token request under our
 * control: 2.9.0's `upload()` does not pass `abortSignal` to the token fetch, and hides
 * the HTTP status (so a 401 looks like any other failure).
 */
const tokenThenPut: typeof blobUploadType = async (pathname, body, options) => {
  const res = await fetch(options.handleUploadUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'blob.generate-client-token',
      payload: { pathname, clientPayload: options.clientPayload ?? null, multipart: false },
    }),
    signal: options.abortSignal,
  });
  if (res.status === 401) throw new UploadAuthFailedError();
  if (!res.ok) throw new Error(`token request failed: HTTP ${res.status}`);
  const { clientToken } = (await res.json()) as { clientToken?: unknown };
  if (typeof clientToken !== 'string') throw new Error('token response without clientToken');
  return blobPut(pathname, body, {
    access: options.access,
    token: clientToken,
    contentType: options.contentType,
    abortSignal: options.abortSignal,
  });
};

interface Deps {
  upload?: typeof blobUploadType;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  budgetMs?: number;
  handleUploadUrl?: string;
}

/**
 * Runs `attempt` with an AbortSignal, but settles by `ms` no matter what: if the work
 * ignores the signal (or the library sleeps between its own retries), the hard timer wins.
 */
export function withHardTimeout<T>(attempt: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctl.abort(new AttemptTimeoutError());
      reject(new AttemptTimeoutError());
    }, Math.max(0, ms));
  });
  let work: Promise<T>;
  try {
    work = attempt(ctl.signal);
  } catch (e) {
    work = Promise.reject(e);
  }
  work.catch(() => {}); // a late rejection after the timer won must not go unhandled
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Up to CONFIG.uploadRetries attempts (1 s, 3 s backoff), always settled within the
 * budget. A 401 from the token route is final (UploadAuthFailedError, no retry).
 */
export async function uploadWithRetry(
  blob: Blob,
  id: string,
  deps: Deps = {},
): Promise<{ url: string }> {
  const upload = deps.upload ?? tokenThenPut;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const start = now();
  const budget = deps.budgetMs ?? CONFIG.uploadBudgetMs;
  const remaining = () => budget - (now() - start);
  let lastError: unknown;

  for (let attempt = 0; attempt < CONFIG.uploadRetries; attempt++) {
    if (attempt > 0) {
      const wait = BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)];
      if (remaining() <= wait) break; // no budget left for a sleep plus a meaningful attempt
      await sleep(wait);
    }
    const left = remaining();
    if (left <= 0) break;
    try {
      const res = await withHardTimeout(
        (signal) =>
          upload(`strips/${id}.jpg`, blob, {
            access: 'public',
            handleUploadUrl: deps.handleUploadUrl ?? HANDLE_UPLOAD_URL,
            clientPayload: JSON.stringify({ key: getBoothKey() }),
            contentType: 'image/jpeg',
            abortSignal: signal,
          }),
        left,
      );
      return { url: res.url };
    } catch (e) {
      if (e instanceof UploadAuthFailedError) throw e;
      lastError = e;
    }
  }
  throw new UploadFailedError(lastError);
}
