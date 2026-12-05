import styles from './booth.module.css';

type DigitalClockProps = {
  value: string;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
};

/** LED-style readout: lit VT323 digits over the unlit "8" segments behind them. */
export function DigitalClock({ value, size = 'sm', label }: DigitalClockProps) {
  // Unlit segments sit behind digits only; separators like ":" and "/" have no ghost "8".
  const ghost = value.replace(/[0-9]/g, '8');
  return (
    <div
      className={`${styles.clock} ${{ sm: styles.clockSm, md: styles.clockMd, lg: styles.clockLg }[size]}`}
      role="img"
      aria-label={label ?? value}
    >
      <span className={styles.clockGhost} aria-hidden="true">
        {ghost}
      </span>
      <span className={styles.clockLit} aria-hidden="true">
        {value}
      </span>
    </div>
  );
}
