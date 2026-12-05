'use client';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { CONFIG } from '@/lib/config';
import { initialState, reducer, type Shot } from '@/lib/session';
import { composeStrip } from '@/lib/strip/compose';
import { acquireCamera } from '@/lib/tracking/camera';
import { initHandLandmarker } from '@/lib/tracking/landmarker';
import { captureBoothKeyFromUrl } from '@/lib/upload/boothKey';
import { downloadLocally, enqueue, queueSize, startQueueWorker } from '@/lib/upload/offlineQueue';
import { newStripId, uploadWithRetry, UploadFailedError } from '@/lib/upload/uploadStrip';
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

export default function Booth() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [queued, setQueued] = useState(0);
  const savedSession = useRef(0);
  const stripUrlRef = useRef<string | null>(null);

  // Mount: booth key, background queue flush, and warm camera + model for the Shoot screen.
  useEffect(() => {
    captureBoothKeyFromUrl();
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
      await uploadWithRetry(blob, id);
      dispatch({
        type: 'UPLOAD_OK',
        sessionId,
        stripUrl,
        pageUrl: `${location.origin}/p/${id}`,
        now: Date.now(),
      });
      return;
    } catch (err) {
      if (!(err instanceof UploadFailedError)) console.error('upload failed unexpectedly', err);
    }

    try {
      await enqueue({ id, name, blob, createdAt: date.getTime() });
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
    await queueSize().then(setQueued, (err) => console.error('offline queue size failed', err));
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
  useEffect(() => {
    if (idleKey === null) return;
    const t = window.setTimeout(
      () => dispatch({ type: 'CANCEL_SHOOT', sessionId: idleKey }),
      CONFIG.shootIdleSec * 1000,
    );
    return () => window.clearTimeout(t);
  }, [idleKey]);

  const tray = <TrayIndicator size={queued} />;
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
