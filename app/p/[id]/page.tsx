import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Logo } from '@/components/Logo';
import { StripResult } from '@/components/download/StripResult';
import styles from '@/components/download/download.module.css';

export const metadata: Metadata = {
  title: 'Foto kamu — Beyond The Visual',
  robots: { index: false, follow: false },
};

// cacheComponents is on, so `export const dynamic` is unsupported: the request-time
// params read inside <Suspense> is what makes the strip lookup dynamic.
async function Strip({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StripResult id={id} />;
}

export default function DownloadPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className={styles.page}>
      <div className={styles.logo}>
        <Logo variant="white" height={32} />
      </div>
      <h1 className={styles.heading}>Foto kamu</h1>
      <Suspense fallback={<div className={styles.skeleton} aria-hidden />}>
        <Strip params={params} />
      </Suspense>
    </main>
  );
}
