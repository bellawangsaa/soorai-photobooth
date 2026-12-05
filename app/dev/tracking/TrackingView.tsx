'use client';
import { useEffect, useRef } from 'react';
import { useHandTracking } from '@/lib/tracking/useHandTracking';

export default function TrackingView() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { status, handsRef } = useHandTracking(videoRef);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#ff3b6b';
        for (const t of handsRef.current.tips) {
          ctx.beginPath();
          ctx.arc(t.x * c.width, t.y * c.height, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [handsRef]);

  return (
    <main style={{ position: 'relative', width: 640, height: 360 }}>
      <video ref={videoRef} muted playsInline style={{ width: 640, height: 360, transform: 'scaleX(-1)' }} />
      <canvas ref={canvasRef} width={640} height={360} style={{ position: 'absolute', inset: 0 }} />
      <p>Status: {status}</p>
      {status === 'no-camera' && <p>Kamera tidak bisa diakses</p>}
    </main>
  );
}
