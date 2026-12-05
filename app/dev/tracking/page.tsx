'use client';
import dynamic from 'next/dynamic';

const TrackingView = dynamic(() => import('./TrackingView'), { ssr: false });

export default function Page() {
  return <TrackingView />;
}
