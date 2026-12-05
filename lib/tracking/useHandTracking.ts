'use client';
import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { initHandLandmarker } from './landmarker';
import { pinchRatio, type Pt } from './pinch';

export type TrackingStatus = 'loading' | 'ready' | 'no-camera' | 'error';

/**
 * tips: mirrored index fingertips (landmark 8), one per hand.
 * ratios: pinch ratio per hand, same order as tips. `null` means the ratio is
 * not finite (e.g. degenerate palm) and must be treated as "no pinch".
 */
export type HandsData = { tips: Pt[]; ratios: (number | null)[] };

export function useHandTracking(videoRef: RefObject<HTMLVideoElement | null>): {
  status: TrackingStatus;
  handsRef: MutableRefObject<HandsData>;
} {
  const [status, setStatus] = useState<TrackingStatus>('loading');
  const handsRef = useRef<HandsData>({ tips: [], ratios: [] });

  useEffect(() => {
    document.body.dataset.tracking = status;
  }, [status]);
  useEffect(() => () => {
    delete document.body.dataset.tracking;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    const videoEl = videoRef.current;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (err) {
        if (cancelled) return;
        // NotAllowed / NotFound / NotSupported / NotReadable etc.: the camera is unusable.
        console.warn('getUserMedia failed', err);
        setStatus('no-camera');
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      try {
        const video = videoRef.current;
        if (!video) throw new Error('video element missing');
        video.srcObject = stream;
        await video.play();
        const landmarker = await initHandLandmarker();
        if (cancelled) return;
        setStatus('ready');

        let lastTime = -1;
        let lastTs = 0;
        let detectErrorLogged = false;
        const loop = () => {
          if (cancelled) return;
          if (video.readyState >= 2 && video.currentTime !== lastTime) {
            lastTime = video.currentTime;
            // Timestamps must strictly increase.
            const ts = Math.max(performance.now(), lastTs + 1);
            lastTs = ts;
            try {
              const res = landmarker.detectForVideo(video, ts);
              const tips: Pt[] = [];
              const ratios: (number | null)[] = [];
              for (const hand of res.landmarks) {
                const lm = hand.map((p) => ({ x: 1 - p.x, y: p.y }));
                tips.push(lm[8]);
                const r = pinchRatio(lm);
                ratios.push(Number.isFinite(r) ? r : null);
              }
              handsRef.current = { tips, ratios };
            } catch (e) {
              // A persistent failure would otherwise log every frame.
              if (!detectErrorLogged) {
                detectErrorLogged = true;
                console.error('detectForVideo failed', e);
              }
            }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (err) {
        // Stream started but play() or landmarker init failed: release the camera now.
        stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) videoRef.current.srcObject = null;
        if (cancelled) return;
        console.error(err);
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoEl) videoEl.srcObject = null;
      handsRef.current = { tips: [], ratios: [] };
    };
  }, [videoRef]);

  return { status, handsRef };
}
