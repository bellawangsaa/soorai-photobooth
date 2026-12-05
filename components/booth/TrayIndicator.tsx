import type { KeyStatus } from '@/lib/upload/keyStatus';
import styles from './booth.module.css';

const KEY_LABEL: Record<Exclude<KeyStatus, 'ok'>, string> = {
  missing: 'Kunci booth belum diatur (buka dengan ?key=)',
  rejected: 'Kunci booth ditolak server',
};

/**
 * Retro system-tray area in the bezel corner: strips waiting to upload (hidden at 0),
 * plus an operator-only "KEY ✗" marker when the booth key is missing or rejected.
 */
export function TrayIndicator({ size, keyStatus = 'ok' }: { size: number; keyStatus?: KeyStatus }) {
  const showKey = keyStatus !== 'ok';
  if (size <= 0 && !showKey) return null;
  const label = `${size} foto menunggu diunggah`;
  return (
    <div className={styles.trayArea}>
      {size > 0 ? (
        <div className={styles.tray} role="status" aria-label={label} title={label}>
          <svg className={styles.trayIcon} viewBox="0 0 12 12" aria-hidden="true">
            <path d="M6 1v6M3 4.5 6 7.5l3-3M1.5 8.5v2h9v-2" fill="none" stroke="currentColor" strokeWidth="1.4" shapeRendering="crispEdges" />
          </svg>
          <span aria-hidden="true">{size}</span>
        </div>
      ) : null}
      {showKey ? (
        <div
          className={`${styles.tray} ${styles.keyMarker}`}
          role="status"
          aria-label={KEY_LABEL[keyStatus]}
          title={KEY_LABEL[keyStatus]}
          data-key-status={keyStatus}
        >
          <span aria-hidden="true">KEY ✗</span>
        </div>
      ) : null}
    </div>
  );
}
