/**
 * Calls onIdle once nothing has happened for idleMs. `lastActivity()` is polled when
 * the timer fires: recent activity (e.g. hands in frame) pushes the deadline out.
 * Returns a cancel function.
 */
export function startIdleTimer(opts: {
  idleMs: number;
  lastActivity: () => number;
  onIdle: () => void;
  now?: () => number;
}): () => void {
  const now = opts.now ?? Date.now;
  const started = now();
  let timer: ReturnType<typeof setTimeout>;
  const check = () => {
    const last = Math.max(started, opts.lastActivity());
    const left = opts.idleMs - (now() - last);
    if (left <= 0) opts.onIdle();
    else timer = setTimeout(check, left);
  };
  timer = setTimeout(check, opts.idleMs);
  return () => clearTimeout(timer);
}
