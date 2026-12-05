'use client';
import dynamic from 'next/dynamic';

const ShootDev = dynamic(() => import('./ShootDev'), { ssr: false });

export default function Page() {
  return <ShootDev />;
}
