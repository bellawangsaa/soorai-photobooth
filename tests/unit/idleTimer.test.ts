import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { startIdleTimer } from '@/lib/idleTimer';

describe('startIdleTimer (M4)', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('fires after idleMs with nobody in frame', () => {
    const onIdle = vi.fn();
    startIdleTimer({ idleMs: 60_000, lastActivity: () => 0, onIdle });
    vi.advanceTimersByTime(59_999);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('hand activity pushes the deadline out; fires 60 s after the last activity', () => {
    const onIdle = vi.fn();
    let last = 0;
    startIdleTimer({ idleMs: 60_000, lastActivity: () => last, onIdle });
    // Guest plays with the window for 2 minutes.
    for (let t = 0; t < 120_000; t += 500) {
      vi.advanceTimersByTime(500);
      last = Date.now();
    }
    expect(onIdle).not.toHaveBeenCalled();
    // Guest walks away.
    vi.advanceTimersByTime(59_999);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('activity from before the timer started does not shorten it', () => {
    vi.setSystemTime(100_000);
    const onIdle = vi.fn();
    startIdleTimer({ idleMs: 60_000, lastActivity: () => 10_000, onIdle });
    vi.advanceTimersByTime(59_000);
    expect(onIdle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('cancel stops it', () => {
    const onIdle = vi.fn();
    const cancel = startIdleTimer({ idleMs: 1000, lastActivity: () => 0, onIdle });
    cancel();
    vi.advanceTimersByTime(5000);
    expect(onIdle).not.toHaveBeenCalled();
  });
});
