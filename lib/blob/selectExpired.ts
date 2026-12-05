import { CONFIG } from '@/lib/config';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Urls of blobs uploaded more than `days` days before `now`. */
export function selectExpired(
  blobs: { url: string; uploadedAt: Date }[],
  now: Date,
  days: number = CONFIG.retentionDays,
): string[] {
  const cutoff = now.getTime() - days * DAY_MS;
  return blobs.filter((b) => b.uploadedAt.getTime() < cutoff).map((b) => b.url);
}
