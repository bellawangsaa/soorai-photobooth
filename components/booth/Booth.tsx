'use client';
import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { CONFIG } from '@/lib/config';
import { startIdleTimer } from '@/lib/idleTimer';
import { initialState, reducer, type Shot } from '@/lib/session';
import { composeStrip } from '@/lib/strip/compose';
import { acquireCamera } from '@/lib/tracking/camera';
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
  uploadWithRetry,
  UploadAuthFailedError,
  UploadFailedError,
  withHardTimeout,
} from '@/lib/upload/uploadStrip';
import { NameScreen } from './NameScreen';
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

  // Mount: booth key, background queue flush, and warm camera + model for the Shoot screen.
  useEffect(() => {
    captureBoothKeyFromUrl();
    refreshKeyStatus();
    initHandLandmarker().catch((err) => console.warn('hand model preload failed', err));
    acquireCamera().catch(() => {
      /* the Shoot screen reports "Kamera tidak bisa diakses" */
    });
    return startQueueWorker(setQueued);
  }, []);

  const save = useCallback(async (sessionId: number, name: string, shots: Shot[]) => {
    const date = new Date();
    let blob: Blob;
    try {
      blob = await composeStrip(shots, name, date);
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

    const id = newStripId();
    try {
      // Hard deadline over the whole upload: whatever is still pending, go offline.
      await withHardTimeout(() => uploadWithRetry(blob, id), CONFIG.saveDeadlineMs);
      markKeyAccepted();
      logStrip({ name, id, status: 'uploaded' }, date);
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

    logStrip({ name, id, status: 'queued' }, date);
    try {
      await withHardTimeout(() => enqueue({ id, name, blob, createdAt: date.getTime() }), ENQUEUE_TIMEOUT_MS);
    } catch (err) {
      console.error('offline queue failed', err);
    }
    try {
      downloadLocally(blob, name, date);
    } catch (err) {
      console.error('local download failed', err);
    }
    // sessionId captured at upload start: the reducer drops it if the guest has moved on.
    dispatch({ type: 'UPLOAD_OFFLINE', sessionId, stripUrl, now: Date.now() });
    // Keep the last known count if the queue can't be read.
    await withHardTimeout(() => queueSize(), ENQUEUE_TIMEOUT_MS).then(setQueued, (err) =>
      console.error('offline queue size failed', err),
    );
  }, []);

  // Start saving once per session (guarded against effect re-runs, e.g. StrictMode).
  useEffect(() => {
    if (state.screen !== 'uploading' || savedSession.current === state.sessionId) return;
    savedSession.current = state.sessionId;
    void save(state.sessionId, state.name, state.shots);
  }, [state, save]);

  // Release the previous guest's strip preview on return to Name.
  useEffect(() => {
    if (state.screen === 'name' && stripUrlRef.current) {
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

  // A guest who entered a name and walked away must not leave it for the next guest.
  const idleKey = state.screen === 'shoot' && !state.running ? state.sessionId : null;
  // Hands in frame (reported by ShootScreen) keep an active guest from being sent back.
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
    case 'name':
      return <NameScreen tray={tray} onSubmit={(name) => dispatch({ type: 'SUBMIT_NAME', name })} />;
    case 'shoot': {
      const { sessionId } = state;
      return (
        <ShootScreen
          name={state.name}
          sessionId={sessionId}
          running={state.running}
          tray={tray}
          onStart={() => dispatch({ type: 'START_SEQUENCE' })}
          onShot={(shot) => dispatch({ type: 'SHOT_TAKEN', sessionId, shot })}
          onSequenceError={() => dispatch({ type: 'SEQUENCE_FAILED', sessionId })}
          onCancel={() => dispatch({ type: 'CANCEL_SHOOT', sessionId })}
          onActivity={markActivity}
          notice={state.notice === 'save-failed' ? 'Gagal menyimpan, coba lagi 🤏' : undefined}
        />
      );
    }
    case 'uploading':
      return <SavingScreen tray={tray} name={state.name} shots={state.shots} />;
    case 'qr':
      return (
        <QrScreen
          key={state.sessionId}
          tray={tray}
          name={state.name}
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
          name={state.name}
          stripUrl={state.stripUrl}
          deadline={state.deadline}
          onFinish={finish}
        />
      );
  }
}
