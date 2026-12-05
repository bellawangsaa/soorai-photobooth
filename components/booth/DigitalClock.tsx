import styles from './booth.module.css';

type DigitalClockProps = {
  value: string;
  size?: 'sm' | 'lg';
  label?: string;
};

/** LED-style readout: lit VT323 digits over the unlit "8" segments behind them. */
export function DigitalClock({ value, size = 'sm', label }: DigitalClockProps) {
  const ghost = value.replace(/[0-9]/g, '8').replace(/[^8:]/g, '8');
  return (
    <div className={`${styles.clock} ${size === 'lg' ? styles.clockLg : styles.clockSm}`} aria-label={label}>
      <span className={styles.clockGhost} aria-hidden="true">
        {ghost}
      </span>
      <span className={styles.clockLit}>{value}</span>
    </div>
  );
}
