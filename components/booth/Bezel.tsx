import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import styles from './booth.module.css';

type BezelProps = {
  /** The screen: video, overlay and on-screen UI. */
  children: ReactNode;
  /** Hardware strip under the screen, right of the logo plate (slots, status). */
  controls?: ReactNode;
  /** Lights the recording lamp on the top panel. */
  live?: boolean;
  /** Corner tray indicator (offline upload queue). */
  tray?: ReactNode;
  /**
   * On-screen layer that is NOT part of the CRT power-on (no scale, no filter).
   * Brand rule: the logo is never stretched or given effects, so it goes here.
   */
  steady?: ReactNode;
};

function Screw({ className }: { className: string }) {
  return <span className={`${styles.screw} ${className}`} aria-hidden="true" />;
}

/** Brushed-silver kiosk housing around an Obsidian CRT screen. */
export function Bezel({ children, controls, live = false, tray, steady }: BezelProps) {
  return (
    <div className={styles.housing}>
      <Screw className={styles.screwTL} />
      <Screw className={styles.screwTR} />
      <Screw className={styles.screwBL} />
      <Screw className={styles.screwBR} />
      {tray}

      <div className={styles.topPanel} aria-hidden="true">
        <span className={styles.vent} />
        <span className={styles.lensWell}>
          <span className={styles.lens} />
          <span className={`${styles.lamp} ${live ? styles.lampOn : ''}`} />
        </span>
        <span className={styles.vent} />
      </div>

      <div className={styles.screenWell}>
        <div className={styles.screen}>
          {/* Each screen mounts its own Bezel, so this plays the CRT power-on per screen change. */}
          <div className={styles.crt}>{children}</div>
          {steady ? <div className={styles.steady}>{steady}</div> : null}
        </div>
      </div>

      <div className={styles.bottomPanel}>
        <div className={styles.logoPlate}>
          <Logo variant="white" height={32} />
        </div>
        <span className={styles.grille} aria-hidden="true" />
        <div className={styles.controls}>{controls}</div>
      </div>
    </div>
  );
}
