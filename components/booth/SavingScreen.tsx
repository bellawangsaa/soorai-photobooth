import type { ReactNode } from 'react';
import { fileSafeName } from '@/lib/name';
import type { Shot } from '@/lib/session';
import { Bezel } from './Bezel';
import { RetroWindow } from './RetroWindow';
import styles from './screens.module.css';
import booth from './booth.module.css';

type SavingScreenProps = {
  name: string;
  shots: Shot[];
  tray?: ReactNode;
};

/** "Menyimpan…" while the strip is composed and uploaded (up to ~10 s with retries). */
export function SavingScreen({ name, shots, tray }: SavingScreenProps) {
  return (
    <div className={booth.stage} data-saving-screen>
      <Bezel
        tray={tray}
        controls={
          <ol className={booth.slots} aria-label="Foto">
            {shots.map((s, i) => (
              <li key={i} className={`${booth.slot} ${booth.slotFilled}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL thumbnail */}
                <img src={s.dataUrl} alt={`Foto ${i + 1}`} width={160} height={90} />
                <span className={booth.slotNum}>{i + 1}</span>
              </li>
            ))}
          </ol>
        }
      >
        <div className={styles.desk}>
          <RetroWindow title="menyimpan.exe" className={styles.saveWin}>
            <div className={styles.saveBody}>
              <h1 className={styles.saveHeading}>Menyimpan…</h1>
              <div>
                <div className={styles.progressLabel} aria-hidden="true">
                  <span translate="no">{`${fileSafeName(name)}_strip.jpg`}</span>
                </div>
                <div className={styles.progress} role="progressbar" aria-label="Menyimpan foto">
                  <div className={styles.progressBlocks} />
                </div>
              </div>
            </div>
          </RetroWindow>
        </div>
      </Bezel>
    </div>
  );
}
