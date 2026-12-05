/**
 * Append-only name -> strip id log in localStorage, for staff after an outage.
 * Never touched by the offline queue (its records are deleted once uploaded), so
 * a guest's name can always be mapped to strips/<id>.jpg or a Downloads file.
 * Read it in DevTools: see docs/operator.md.
 */
export const STRIP_LOG_KEY = 'booth-strip-log';
export const STRIP_LOG_MAX = 500;

export type StripLogEntry = { name: string; id: string; at: string; status: 'uploaded' | 'queued' };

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
export function logStrip(entry: { name: string; id: string; status: StripLogEntry['status'] }, date = new Date()): void {
  try {
    const next = [...readStripLog(), { name: entry.name, id: entry.id, at: date.toISOString(), status: entry.status }];
    localStorage.setItem(STRIP_LOG_KEY, JSON.stringify(next.slice(-STRIP_LOG_MAX)));
  } catch {
    /* storage unavailable or full: the queue and Downloads copy still exist */
  }
}
