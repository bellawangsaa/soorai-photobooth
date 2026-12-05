'use client';
import dynamic from 'next/dynamic';

// Camera, MediaPipe and IndexedDB are browser-only: skip the server render.
const Booth = dynamic(() => import('@/components/booth/Booth'), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: 'var(--obsidian)' }} />,
});

export function BoothLoader() {
  return <Booth />;
}
