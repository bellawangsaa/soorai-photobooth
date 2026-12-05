export type ShotSequenceOptions = {
  shots: number;
  countdownSec: number;
  onTick(n: number): void;
  onShot(index: number): void;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Per shot: onTick(countdownSec) .. onTick(1), one second apart, then onShot(i). */
export async function runShotSequence({
  shots,
  countdownSec,
  onTick,
  onShot,
  sleep = defaultSleep,
}: ShotSequenceOptions): Promise<void> {
  for (let i = 0; i < shots; i++) {
    for (let n = countdownSec; n >= 1; n--) {
      onTick(n);
      await sleep(1000);
    }
    onShot(i);
  }
}
