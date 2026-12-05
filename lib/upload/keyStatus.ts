import { getBoothKey } from './boothKey';

/**
 * Operator-facing booth-key state (not shown to guests as copy):
 * - missing: no key in localStorage (kiosk opened without ?key=, profile reset, guest window)
 * - rejected: the upload route answered 401 for the key that is stored now
 */
export type KeyStatus = 'ok' | 'missing' | 'rejected';

// The key that got a 401 (null = "no key" was rejected). undefined = nothing rejected yet.
let rejectedKey: string | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function keyStatus(): KeyStatus {
  const key = getBoothKey();
  if (rejectedKey !== undefined && rejectedKey === key) return 'rejected';
  return key ? 'ok' : 'missing';
}

/** True after a 401, until a reload (module state resets) or a different key is stored. */
export function isKeyRejected(): boolean {
  return rejectedKey !== undefined && rejectedKey === getBoothKey();
}

export function markKeyRejected(): void {
  rejectedKey = getBoothKey();
  emit();
}

/** An upload succeeded: whatever was rejected before is accepted now. */
export function markKeyAccepted(): void {
  if (rejectedKey === undefined) return;
  rejectedKey = undefined;
  emit();
}

/** Re-read the stored key (e.g. after ?key= was captured) and notify subscribers. */
export function refreshKeyStatus(): void {
  emit();
}

export function subscribeKeyStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Test helper. */
export function resetKeyStatusForTests(): void {
  rejectedKey = undefined;
  listeners.clear();
}
