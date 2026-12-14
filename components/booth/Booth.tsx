'use client';
import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { CONFIG } from '@/lib/config';
import { startIdleTimer } from '@/lib/idleTimer';
import { initialState, reducer, type Shot } from '@/lib/session';
import { composeStrip } from '@/lib/strip/compose';
import { releaseCamera } from '@/lib/tracking/camera';
import { initHandLandmarker } from '@/lib/tracking/landmarker';
import { captureBoothKeyFromUrl } from '@/lib/upload/boothKey';
import {
  keyStatus,
  markKeyAccepted,
  markKeyRejected,
  refreshKeyStatus,
  subscribeKeyStatus,
} from '@/lib/upload/keyStatus';
import { downloadLocally, enqueue, queueSize, startQueueWorker } from '@/lib/upload/offlineQueue';
import { logStrip } from '@/lib/upload/stripLog';
import {
  newStripId,
  stripCode,
  uploadWithRetry,
  UploadAuthFailedError,
  UploadFailedError,
  withHardTimeout,
} from '@/lib/upload/uploadStrip';
import { CoverScreen } from './CoverScreen';
import { QrScreen } from './QrScreen';
import { SavingScreen } from './SavingScreen';
import { ShootScreen } from './ShootScreen';
import { TrayIndicator } from './TrayIndicator';

/**
 * If a running sequence produces no shot for this long, reset it so the guest can retry.
 * Generous on purpose: a busy main thread (tracking + GPU readback) stretches the
 * countdown timers, and a slow-but-alive sequence must never be wiped.
 */
const STALL_MS = Math.max(20_000, CONFIG.countdownSec * 1000 * 6);

/** Writing the strip to IndexedDB must not hold the offline screen either. */
const ENQUEUE_TIMEOUT_MS = 5_000;

export default function Booth() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [queued, setQueued] = useState(0);
  const savedSession = useRef(0);
  const stripUrlRef = useRef<string | null>(null);
  const lastActivity = useRef(0);
  const markActivity = useCallback(() => {
    lastActivity.current = Date.now();
  }, []);
  // Operator marker only (bezel corner); guest copy never changes.
  const key = useSyncExternalStore(subscribeKeyStatus, keyStatus, () => 'ok' as const);

  // Mount: booth key, background queue flush, and warm the hand model. The camera is
  // NOT opened here: it only runs on the Shoot screen (battery).
  useEffect(() => {
    captureBoothKeyFromUrl();
    refreshKeyStatus();
    initHandLandmarker().catch((err) => console.warn('hand model preload failed', err));
    return startQueueWorker(setQueued);
  }, []);

  // Camera off on every screen except Shoot (cover, saving, QR): saves battery.
  useEffect(() => {
    if (state.screen !== 'shoot') releaseCamera();
  }, [state.screen]);

  const save = useCallback(async (sessionId: number, shots: Shot[]) => {
    const date = new Date();
    const id = newStripId();
    const code = stripCode(id);
    let blob: Blob;
    try {
      blob = await composeStrip(shots, code, date);
    } catch (err) {
      // Nothing was saved: send the same guest back to Shoot to retake.
      console.error('strip compose failed', err);
      savedSession.current = 0; // the retake re-enters 'uploading' with the same sessionId
      dispatch({ type: 'SAVE_FAILED', sessionId });
      return;
    }
    if (stripUrlRef.current) URL.revokeObjectURL(stripUrlRef.current);
    const stripUrl = URL.createObjectURL(blob);
    stripUrlRef.current = stripUrl;

    try {
      // Hard deadline over the whole upload: whatever is still pending, go offline.
      await withHardTimeout(() => uploadWithRetry(blob, id), CONFIG.saveDeadlineMs);
      markKeyAccepted();
      logStrip({ id, status: 'uploaded' }, date);
      dispatch({
        type: 'UPLOAD_OK',
        sessionId,
        stripUrl,
        pageUrl: `${location.origin}/p/${id}`,
        now: Date.now(),
      });
      return;
    } catch (err) {
      if (err instanceof UploadAuthFailedError) {
        console.error('booth key missing or rejected (401): strips are queued until a new key is set');
        markKeyRejected();
      } else if (!(err instanceof UploadFailedError)) console.warn('upload did not finish', err);
    }

    logStrip({ id, status: 'queued' }, date);
    try {
      await withHardTimeout(() => enqueue({ id, blob, createdAt: date.getTime() }), ENQUEUE_TIMEOUT_MS);
    } catch (err) {
      console.error('offline queue failed', err);
    }
    try {
      downloadLocally(blob, id, date);
    } catch (err) {
      console.error('local download failed', err);
    }
    // sessionId captured at upload start: the reducer drops it if the guest has moved on.
    dispatch({ type: 'UPLOAD_OFFLINE', sessionId, stripUrl, code, now: Date.now() });
    // Keep the last known count if the queue can't be read.
    await withHardTimeout(() => queueSize(), ENQUEUE_TIMEOUT_MS).then(setQueued, (err) =>
      console.error('offline queue size failed', err),
    );
  }, []);

  // Start saving once per session (guarded against effect re-runs, e.g. StrictMode).
  useEffect(() => {
    if (state.screen !== 'uploading' || savedSession.current === state.sessionId) return;
    savedSession.current = state.sessionId;
    void save(state.sessionId, state.shots);
  }, [state, save]);

  // Release the previous guest's strip preview once back on the cover.
  useEffect(() => {
    if (state.screen === 'start' && stripUrlRef.current) {
      URL.revokeObjectURL(stripUrlRef.current);
      stripUrlRef.current = null;
    }
  }, [state.screen]);

  // Watchdog: a running sequence that stops producing shots must not strand the booth.
  const stallKey = state.screen === 'shoot' && state.running ? `${state.sessionId}:${state.shots.length}` : null;
  const stallSession = state.sessionId;
  useEffect(() => {
    if (!stallKey) return;
    const t = window.setTimeout(() => {
      console.error('shot sequence stalled; resetting');
      dispatch({ type: 'SEQUENCE_FAILED', sessionId: stallSession });
    }, STALL_MS);
    return () => window.clearTimeout(t);
  }, [stallKey, stallSession]);

  // A guest who pressed Mulai and walked away: back to the cover (camera off).
  // Hands in frame (reported by ShootScreen) keep an active guest from being sent back.
  const idleKey = state.screen === 'shoot' && !state.running ? state.sessionId : null;
  useEffect(() => {
    if (idleKey === null) return;
    return startIdleTimer({
      idleMs: CONFIG.shootIdleSec * 1000,
      lastActivity: () => lastActivity.current,
      onIdle: () => dispatch({ type: 'CANCEL_SHOOT', sessionId: idleKey }),
    });
  }, [idleKey]);

  const tray = <TrayIndicator size={queued} keyStatus={key} />;
  const finish = useCallback(() => dispatch({ type: 'FINISH' }), []);

  switch (state.screen) {
    case 'start':
      return <CoverScreen tray={tray} onBegin={() => dispatch({ type: 'BEGIN' })} />;
    case 'shoot': {
      const { sessionId } = state;
      return (
        <ShootScreen
          sessionId={sessionId}
          running={state.running}
          tray={tray}
          onStart={() => dispatch({ type: 'START_SEQUENCE' })}
          onShot={(shot) => dispatch({ type: 'SHOT_TAKEN', sessionId, shot })}
          onSequenceError={() => dispatch({ type: 'SEQUENCE_FAILED', sessionId })}
          onActivity={markActivity}
          notice={state.notice === 'save-failed' ? 'Gagal menyimpan, coba lagi 🤏' : undefined}
        />
      );
    }
    case 'uploading':
      return <SavingScreen tray={tray} shots={state.shots} />;
    case 'qr':
      return (
        <QrScreen
          key={state.sessionId}
          tray={tray}
          stripUrl={state.stripUrl}
          pageUrl={state.pageUrl}
          deadline={state.deadline}
          onFinish={finish}
        />
      );
    case 'offline':
      return (
        <QrScreen
          key={state.sessionId}
          tray={tray}
          stripUrl={state.stripUrl}
          code={state.code}
          deadline={state.deadline}
          onFinish={finish}
        />
      );
  }
}
