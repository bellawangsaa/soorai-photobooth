'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { Bezel } from './Bezel';
import styles from './screens.module.css';
import booth from './booth.module.css';

type CoverScreenProps = {
  /** Guest pressed Mulai: the camera turns on and the Shoot screen opens. */
  onBegin(): void;
  tray?: ReactNode;
};

/** Idle cover between guests. The camera is off here to save battery. */
export function CoverScreen({ onBegin, tray }: CoverScreenProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // Focused so Enter or Space on the booth keyboard also starts.
  useEffect(() => buttonRef.current?.focus(), []);

  return (
    <div className={booth.stage} data-cover-screen>
      <Bezel
        tray={tray}
        steady={
          <div className={styles.coverLogo}>
            <Logo variant="white" height={88} />
          </div>
        }
      >
        <div className={`${styles.desk} ${styles.coverDesk}`}>
          <div className={styles.coverLayout}>
            <h1 className={styles.heading}>Siap berfoto?</h1>
            <button ref={buttonRef} type="button" className={styles.coverButton} onClick={onBegin}>
              Mulai
            </button>
            <p className={styles.coverHint}>Tekan Mulai, lalu cubit &amp; tahan untuk foto 🤏</p>
          </div>
        </div>
      </Bezel>
    </div>
  );
}
