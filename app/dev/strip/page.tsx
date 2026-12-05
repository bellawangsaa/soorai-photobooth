'use client';
import dynamic from 'next/dynamic';

const StripDev = dynamic(() => import('./StripDev'), { ssr: false });

export default function Page() {
  return <StripDev />;
}
