import 'server-only';
import { findStripUrl } from '@/lib/blob/findStrip';
import styles from './download.module.css';

/** Looks up the strip and renders the download card, expired, or retry state. */
export async function StripResult({ id }: { id: string }) {
  let url: string | null;
  try {
    url = await findStripUrl(id);
  } catch (e) {
    // Lookup failure (Blob down / misconfigured) is not expiry: don't claim the photo is gone.
    console.error('findStripUrl failed', e);
    return (
      <p className={styles.message} role="status">
        Foto belum bisa dimuat. Coba lagi sebentar lagi.
      </p>
    );
  }

  if (!url) {
    return (
      <p className={styles.message} role="status">
        Foto sudah kedaluwarsa
      </p>
    );
  }

  return (
    <>
      {/* Plain <img>: remote Blob host needs no next.config image domains. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.strip} src={url} alt="Strip foto kamu" width={1200} height={3600} />
      <a className={styles.button} href={`${url}?download=1`} download>
        Download
      </a>
    </>
  );
}
