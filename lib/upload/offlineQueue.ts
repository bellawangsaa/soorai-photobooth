import { get, set, del, keys } from 'idb-keyval';
import { CONFIG } from '@/lib/config';
import { fileSafeName } from '@/lib/name';
import { isKeyRejected, markKeyAccepted, markKeyRejected } from './keyStatus';
import { logStrip } from './stripLog';
import { uploadWithRetry, UploadAuthFailedError, withHardTimeout } from './uploadStrip';

export interface QueueItem {
  id: string;
  name: string;
  blob: Blob;
  createdAt: number;
}

// Blobs are stored as bytes + type: structured-cloned Blobs are unreliable in
// some IndexedDB implementations (older Safari, fake-indexeddb under Node).
interface StoredItem {
  id: string;
  name: string;
  createdAt: number;
  bytes: ArrayBuffer;
  type: string;
}

const PREFIX = 'queue:';
const key = (id: string) => `${PREFIX}${id}`;

async function queueKeys(): Promise<string[]> {
  return (await keys()).filter((k): k is string => typeof k === 'string' && k.startsWith(PREFIX));
}

export async function enqueue(item: QueueItem): Promise<void> {
  const stored: StoredItem = {
    id: item.id,
    name: item.name,
    createdAt: item.createdAt,
    bytes: await item.blob.arrayBuffer(),
    type: item.blob.type,
  };
  await set(key(item.id), stored);
}

export async function queueSize(): Promise<number> {
  return (await queueKeys()).length;
}

let inFlight: Promise<{ uploaded: number; remaining: number }> | null = null;

type Uploader = (blob: Blob, id: string) => Promise<unknown>;

async function runFlush(upload: Uploader, itemTimeoutMs: number): Promise<{ uploaded: number; remaining: number }> {
  // A rejected key fails every item: wait for a reload or a new key instead of hammering the route.
  if (isKeyRejected()) return { uploaded: 0, remaining: await queueSize() };
  const items = (
    await Promise.all((await queueKeys()).map((k) => get<StoredItem>(k)))
  )
    .filter((i): i is StoredItem => !!i)
    .sort((a, b) => a.createdAt - b.createdAt);
  let uploaded = 0;
  for (const it of items) {
    try {
      // Hard cap per item so a hung request can never hold the in-flight guard.
      await withHardTimeout(() => upload(new Blob([it.bytes], { type: it.type }), it.id), itemTimeoutMs);
    } catch (e) {
      if (e instanceof UploadAuthFailedError) markKeyRejected();
      break;
    }
    markKeyAccepted();
    await del(key(it.id));
    logStrip({ name: it.name, id: it.id, status: 'uploaded' });
    uploaded++;
  }
  return { uploaded, remaining: await queueSize() };
}

/**
 * Uploads queued strips oldest first; stops at the first failure. Never overlaps itself.
 * Each item is capped at `itemTimeoutMs`. After a 401 it does nothing until the key changes.
 */
export function flushQueue(
  upload: Uploader = uploadWithRetry,
  itemTimeoutMs: number = CONFIG.saveDeadlineMs,
): Promise<{ uploaded: number; remaining: number }> {
  if (!inFlight) {
    inFlight = runFlush(upload, itemTimeoutMs).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

export function startQueueWorker(onChange: (size: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let stopped = false;
  const tick = async () => {
    try {
      await flushQueue();
    } catch {
      /* keep the worker alive */
    }
    if (!stopped) onChange(await queueSize().catch(() => 0));
  };
  window.addEventListener('online', tick);
  const timer = window.setInterval(tick, 60_000);
  void tick();
  return () => {
    stopped = true;
    window.removeEventListener('online', tick);
    window.clearInterval(timer);
  };
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function localFilename(name: string, d: Date): string {
  const date = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  const time = `${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  return `${fileSafeName(name)}_${date}-${time}.jpg`;
}

export function downloadLocally(blob: Blob, name: string, date: Date): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = localFilename(name, date);
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}
