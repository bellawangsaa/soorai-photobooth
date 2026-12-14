'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CONFIG } from '@/lib/config';
import type { Shot } from '@/lib/session';
import { runShotSequence } from '@/lib/shotSequence';
import { canStartWithSpace } from '@/lib/tracking/spaceGate';
import { useHandTracking } from '@/lib/tracking/useHandTracking';
import { Bezel } from './Bezel';
import { DigitalClock } from './DigitalClock';
import { captureOrPlaceholder } from '@/lib/strip/capture';
import { captureFrame, placeholderFrame, useShootOverlay } from './useShootOverlay';
import styles from './booth.module.css';

type ShootScreenProps = {
  sessionId: number;
  running: boolean;
  onStart(): void;
  onShot(shot: Shot): void;
  /** The sequence rejected mid-run; the parent should reset so the guest can retry. */
  onSequenceError?(): void;
  /** Short note shown in place of the pinch hint (e.g. after a failed save). */
  notice?: string;
  /** Offline-queue tray, passed through to the Bezel. */
  tray?: ReactNode;
  /** Hands are in frame (polled): the guest is still here, so the idle timer resets. */
  onActivity?(): void;
};

/** How often hand presence is reported as activity. */
const ACTIVITY_POLL_MS = 500;

export function ShootScreen({
  sessionId,
  running,
  onStart,
  onShot,
  onSequenceError,
  notice,
  tray,
  onActivity,
}: ShootScreenProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const { status, handsRef } = useHandTracking(videoRef);

  const [count, setCount] = useState<number | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  // The video has frames (the hand model may still be loading).
  const [videoReady, setVideoReady] = useState(false);

  // Latest props for the rAF loop, key handler and sequence, without re-subscribing.
  const runningRef = useRef(running);
  const onStartRef = useRef(onStart);
  const onShotRef = useRef(onShot);
  const onErrorRef = useRef(onSequenceError);
  const statusRef = useRef(status);
  const onActivityRef = useRef(onActivity);
  useEffect(() => {
    statusRef.current = status;
    onActivityRef.current = onActivity;
    runningRef.current = running;
    onStartRef.current = onStart;
    onShotRef.current = onShot;
    onErrorRef.current = onSequenceError;
  });

  const startRef = useRef(() => {
    if (!runningRef.current) onStartRef.current();
  });

  const windowRef = useShootOverlay({ videoRef, canvasRef, handsRef, runningRef, onPinchRef: startRef });

  // Clear the slots for a new guest or a new run (state reset during render, not in an effect).
  const [prev, setPrev] = useState({ sessionId, running });
  if (prev.sessionId !== sessionId || prev.running !== running) {
    if (prev.sessionId !== sessionId || (running && !prev.running)) setThumbs([]);
    setPrev({ sessionId, running });
  }

  // Hands in frame count as activity (the overlay loop already reads handsRef every frame).
  useEffect(() => {
    const t = window.setInterval(() => {
      if (handsRef.current.tips.length > 0) onActivityRef.current?.();
    }, ACTIVITY_POLL_MS);
    return () => window.clearInterval(t);
  }, [handsRef]);

  // Space is the fallback trigger.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      e.preventDefault();
      if (e.repeat) return;
      // Never capture blank frames while the camera is still starting.
      if (!canStartWithSpace(statusRef.current, videoRef.current)) return;
      startRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let captureErrorLogged = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          timers.delete(t);
          resolve();
        }, ms);
        timers.add(t);
      });

    runShotSequence({
      shots: CONFIG.shots,
      countdownSec: CONFIG.countdownSec,
      sleep,
      onTick: (n) => {
        if (!cancelled) setCount(n);
      },
      onShot: () => {
        if (cancelled) return;
        setCount(null);
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        flashRef.current?.animate([{ opacity: calm ? 0.4 : 0.95 }, { opacity: 0 }], {
          duration: calm ? 250 : 420,
          easing: 'ease-out',
        });
        const video = videoRef.current;
        // Aspect of the box the video is shown in (object-fit: cover); 16:9 by design.
        const aspect = video && video.clientHeight > 0 ? video.clientWidth / video.clientHeight : 16 / 9;
        const dataUrl = captureOrPlaceholder(
          () => captureFrame(video, windowRef.current, aspect),
          () => placeholderFrame(aspect),
          (err) => {
            if (captureErrorLogged) return;
            captureErrorLogged = true;
            console.error('capture failed, using a placeholder shot', err);
          },
        );
        setThumbs((t) => [...t, dataUrl]);
        onShotRef.current({ dataUrl });
      },
    })
      .catch((err) => {
        console.error('shot sequence failed', err);
        if (!cancelled) onErrorRef.current?.();
      })
      .finally(() => {
        if (!cancelled) setCount(null);
      });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      timers.clear();
      setCount(null);
    };
  }, [running, windowRef]);

  const noCamera = status === 'no-camera';
  const slots = Array.from({ length: CONFIG.shots }, (_, i) => thumbs[i]);

  // The hand model is running or still loading, so a pinch can (soon) take the photos.
  const canPinch = status === 'ready' || status === 'loading';

  return (
    <div className={styles.stage} data-shoot-screen data-running={running || undefined}>
      <Bezel
        live={running}
        tray={tray}
        controls={
          <>
            <ol className={styles.slots} aria-label="Foto">
              {slots.map((src, i) => (
                <li
                  key={i}
                  className={`${styles.slot} ${src ? styles.slotFilled : ''}`}
                  data-slot-filled={src ? '' : undefined}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URL thumbnail */}
                  {src ? <img src={src} alt={`Foto ${i + 1}`} width={160} height={90} /> : null}
                  <span className={styles.slotNum}>{i + 1}</span>
                </li>
              ))}
            </ol>
            <DigitalClock value={`${thumbs.length}/${CONFIG.shots}`} label={`${thumbs.length} dari ${CONFIG.shots} foto`} />
          </>
        }
      >
        <video
          ref={videoRef}
          className={styles.video}
          muted
          playsInline
          onLoadedData={() => setVideoReady(true)}
          onPlaying={() => setVideoReady(true)}
        />
        <canvas ref={canvasRef} className={styles.overlay} aria-hidden="true" />
        <div className={styles.scanlines} aria-hidden="true" />

        {noCamera ? (
          <div className={styles.notice} role="alert">
            <p className={styles.noticeTitle}>Kamera tidak bisa diakses</p>
            <p className={styles.noticeBody}>Tekan Spasi untuk tetap memotret.</p>
          </div>
        ) : null}

        {count !== null ? (
          <div className={styles.countdown} aria-live="assertive">
            <DigitalClock value={String(count)} size="md" label={`${count}`} />
          </div>
        ) : !running && !videoReady && !noCamera ? (
          <p className={styles.hint}>Menyalakan kamera…</p>
        ) : !running && canPinch ? (
          <p className={styles.hint}>{notice ?? 'Cubit & tahan untuk foto 🤏'}</p>
        ) : !running ? (
          // No hand tracking (model or camera failed): a pinch can't happen, so a button takes the photos.
          <div className={styles.startArea}>
            {notice ? <p className={styles.hint}>{notice}</p> : null}
            <button
              type="button"
              className={styles.startButton}
              onClick={() => {
                if (canStartWithSpace(statusRef.current, videoRef.current)) startRef.current();
              }}
            >
              Ambil foto
            </button>
          </div>
        ) : null}

        <div ref={flashRef} className={styles.flash} aria-hidden="true" />
      </Bezel>
    </div>
  );
}
