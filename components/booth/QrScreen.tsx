'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { BRAND } from '@/lib/brand';
import { secondsLeft } from '@/lib/deadline';
import { Bezel } from './Bezel';
import { DigitalClock } from './DigitalClock';
import { RetroWindow } from './RetroWindow';
import styles from './screens.module.css';
import booth from './booth.module.css';

type QrScreenProps = {
  /** Local object URL of the composed strip ('' if composing failed). */
  stripUrl: string;
  /** Download page URL; absent in offline mode. */
  pageUrl?: string;
  /** Short strip code shown offline so staff can find the photo later. */
  code?: string;
  /** Wall-clock ms when the screen returns to Shoot for the next guest. */
  deadline: number;
  onFinish(): void;
  tray?: ReactNode;
};

const TICK_MS = 250;

export function QrScreen({ stripUrl, pageUrl, code, deadline, onFinish, tray }: QrScreenProps) {
  const [now, setNow] = useState(() => Date.now());
  const [qr, setQr] = useState<{ url: string; data: string } | null>(null);
  const left = secondsLeft(deadline, now);

  // Re-render from the wall clock (not a decrementing counter) so throttled timers can't drift.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(t);
  }, []);

  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });
  useEffect(() => {
    if (left === 0) onFinishRef.current();
  }, [left]);

  useEffect(() => {
    if (!pageUrl) return;
    let cancelled = false;
    QRCode.toDataURL(pageUrl, {
      width: 680,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: BRAND.obsidian, light: BRAND.ivory },
    })
      .then((data) => {
        if (!cancelled) setQr({ url: pageUrl, data });
      })
      .catch((err) => console.error('QR generation failed', err));
    return () => {
      cancelled = true;
    };
  }, [pageUrl]);

  const offline = !pageUrl;

  return (
    <div className={booth.stage} data-qr-screen data-offline={offline || undefined}>
      <Bezel tray={tray}>
        <div className={styles.desk}>
          <div className={`${styles.qrLayout} ${offline ? styles.qrLayoutOffline : ''}`}>
            <div className={styles.stripFrame}>
              {stripUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL
                <img
                  className={styles.strip}
                  src={stripUrl}
                  alt="Strip foto kamu"
                  width={1200}
                  height={3600}
                />
              ) : (
                <div className={styles.stripEmpty} />
              )}
            </div>

            <div className={styles.qrSide}>
              <h1 className={styles.heading}>{offline ? 'Fotomu sudah jadi' : 'Scan untuk ambil fotomu'}</h1>

              {offline ? (
                <RetroWindow title="offline.txt" className={styles.offlineWin}>
                  <p className={styles.offlineText}>
                    Internet lagi bermasalah. Foto layar ini, atau minta fotomu ke panitia dengan kode{' '}
                    <strong translate="no">{code}</strong>
                  </p>
                </RetroWindow>
              ) : (
                <RetroWindow title="fotomu_qr.png" className={styles.qrWin} bodyClassName={styles.qrBody}>
                  {qr && qr.url === pageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- generated data URL
                    <img className={styles.qrImage} src={qr.data} alt="QR" width={340} height={340} />
                  ) : (
                    <div className={styles.qrPlaceholder} />
                  )}
                </RetroWindow>
              )}

              <div className={styles.finishRow}>
                <DigitalClock value={String(left).padStart(2, '0')} size="md" label={`${left} detik tersisa`} />
                <button type="button" className={`${styles.button} ${styles.buttonQuiet}`} onClick={onFinish}>
                  Selesai
                </button>
              </div>
            </div>
          </div>
        </div>
      </Bezel>
    </div>
  );
}
