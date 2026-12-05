import { upload as blobUpload } from '@vercel/blob/client';
import { CONFIG } from '@/lib/config';
import { getBoothKey } from './boothKey';

const BACKOFF_MS = [1000, 3000];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';

export class UploadFailedError extends Error {
  constructor(cause?: unknown) {
    super('Upload failed', { cause });
    this.name = 'UploadFailedError';
  }
}

export function newStripId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  // 64-char alphabet: mask is unbiased.
  return Array.from(bytes, (b) => ALPHABET[b & 63]).join('');
}

interface Deps {
  upload?: typeof blobUpload;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  budgetMs?: number;
}

export async function uploadWithRetry(
  blob: Blob,
  id: string,
  deps: Deps = {},
): Promise<{ url: string }> {
  const upload = deps.upload ?? blobUpload;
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
      const res = await upload(`strips/${id}.jpg`, blob, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: JSON.stringify({ key: getBoothKey() }),
        contentType: 'image/jpeg',
        abortSignal: AbortSignal.timeout(left),
      });
      return { url: res.url };
    } catch (e) {
      lastError = e;
    }
  }
  throw new UploadFailedError(lastError);
}
