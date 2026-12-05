'use client';
import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { acquireCamera, releaseCamera } from './camera';
import { initHandLandmarker } from './landmarker';
import { pinchRatio, type Pt } from './pinch';
import { startTracking, type TrackingStatus } from './startTracking';

export type { TrackingStatus };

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
    const videoEl = videoRef.current;

    void startTracking({
      acquireCamera,
      releaseCamera,
      initModel: initHandLandmarker,
      getVideo: () => videoRef.current,
      isCancelled: () => cancelled,
      setStatus,
    }).then((started) => {
      if (!started || cancelled) return;
      const { video, landmarker } = started;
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
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      // Detach only: the shared stream keeps running for the next guest.
      if (videoEl) videoEl.srcObject = null;
      handsRef.current = { tips: [], ratios: [] };
    };
  }, [videoRef]);

  return { status, handsRef };
}
