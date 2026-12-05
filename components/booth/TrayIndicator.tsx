import styles from './booth.module.css';

/** Retro system-tray icon showing strips waiting to upload. Hidden at 0. */
export function TrayIndicator({ size }: { size: number }) {
  if (size <= 0) return null;
  const label = `${size} foto menunggu diunggah`;
  return (
    <div className={styles.tray} role="status" aria-label={label} title={label}>
      <svg className={styles.trayIcon} viewBox="0 0 12 12" aria-hidden="true">
        <path d="M6 1v6M3 4.5 6 7.5l3-3M1.5 8.5v2h9v-2" fill="none" stroke="currentColor" strokeWidth="1.4" shapeRendering="crispEdges" />
      </svg>
      <span aria-hidden="true">{size}</span>
    </div>
  );
}
