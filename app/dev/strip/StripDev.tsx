'use client';
import { useEffect, useState } from 'react';
import { composeStrip } from '@/lib/strip/compose';

/** Dev harness: builds 3 synthetic 16:9 frames, composes the strip and shows it. */
function frames(): { dataUrl: string }[] {
  const hues = [10, 200, 40];
  return hues.map((h) => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 1280, 720);
    grad.addColorStop(0, `hsl(${h} 60% 35%)`);
    grad.addColorStop(1, `hsl(${h + 40} 50% 70%)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#F2F1EB';
    g.beginPath();
    g.arc(640, 330, 150, 0, Math.PI * 2);
    g.fill();
    g.fillRect(440, 500, 400, 220);
    return { dataUrl: c.toDataURL('image/png') };
  });
}

export default function StripDev() {
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<{ type: string; size: number } | null>(null);
  useEffect(() => {
    let revoke: string | null = null;
    composeStrip(frames(), 'Raka Dev', new Date()).then((blob) => {
      revoke = URL.createObjectURL(blob);
      setUrl(revoke);
      setInfo({ type: blob.type, size: blob.size });
    });
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, []);
  return (
    <main style={{ background: '#111114', minHeight: '100vh' }}>
      {url && info && (
        // eslint-disable-next-line @next/next/no-img-element
        <img data-strip src={url} alt="strip" data-type={info.type} data-size={info.size} style={{ width: 400 }} />
      )}
    </main>
  );
}
