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

/** Noise frames at capture size: `amp` 255 = full-entropy RGB noise, small = sensor-like grain on a gradient. */
function noiseFrames(amp: number): { dataUrl: string }[] {
  return [0, 1, 2].map(() => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 720;
    const g = c.getContext('2d')!;
    const img = g.createImageData(1280, 720);
    for (let i = 0; i < img.data.length; i += 4) {
      const px = (i / 4) % 1280;
      const base = amp >= 255 ? 128 : 60 + (px / 1280) * 120;
      for (let k = 0; k < 3; k++) img.data[i + k] = base + (Math.random() - 0.5) * amp;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return { dataUrl: c.toDataURL('image/png') };
  });
}

function pickFrames() {
  const n = new URLSearchParams(location.search).get('noise');
  return n ? noiseFrames(n === 'full' ? 255 : 48) : frames();
}

export default function StripDev() {
  const [url, setUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<{ type: string; size: number } | null>(null);
  useEffect(() => {
    let revoke: string | null = null;
    composeStrip(pickFrames(), 'Raka Dev', new Date()).then((blob) => {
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
