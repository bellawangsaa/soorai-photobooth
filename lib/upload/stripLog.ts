/**
 * Append-only strip log (id, time, status) in localStorage, for staff after an outage.
 * Never touched by the offline queue (its records are deleted once uploaded), so a
 * guest's strip code can always be mapped to strips/<id>.jpg or a Downloads file.
 * Read it in DevTools: see docs/operator.md.
 */
export const STRIP_LOG_KEY = 'booth-strip-log';
export const STRIP_LOG_MAX = 500;

export type StripLogEntry = { id: string; at: string; status: 'uploaded' | 'queued' };

export function readStripLog(): StripLogEntry[] {
  try {
    const raw = localStorage.getItem(STRIP_LOG_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as StripLogEntry[]) : [];
  } catch {
    return [];
  }
}

/** Never throws: logging must not break a save. Keeps the newest STRIP_LOG_MAX entries. */
export function logStrip(entry: { id: string; status: StripLogEntry['status'] }, date = new Date()): void {
  try {
    const next = [...readStripLog(), { id: entry.id, at: date.toISOString(), status: entry.status }];
    localStorage.setItem(STRIP_LOG_KEY, JSON.stringify(next.slice(-STRIP_LOG_MAX)));
  } catch {
    /* storage unavailable or full: the queue and Downloads copy still exist */
  }
}
