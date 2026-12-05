import { describe, it, expect } from 'vitest';
import { runShotSequence } from '@/lib/shotSequence';

describe('runShotSequence', () => {
  it('ticks 3-2-1 then shoots, three times, sleeping 1000 ms per tick', async () => {
    const events: string[] = [];
    const sleeps: number[] = [];
    await runShotSequence({
      shots: 3,
      countdownSec: 3,
      onTick: (n) => events.push(`t${n}`),
      onShot: (i) => events.push(`s${i}`),
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(events).toEqual(['t3', 't2', 't1', 's0', 't3', 't2', 't1', 's1', 't3', 't2', 't1', 's2']);
    expect(sleeps).toEqual(Array(9).fill(1000));
  });
});
