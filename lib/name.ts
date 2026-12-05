import { CONFIG } from '@/lib/config';

export function sanitizeName(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{M}\p{N}\s.\-_']/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CONFIG.nameMax)
    .trim();
}

export function fileSafeName(name: string): string {
  const out = name
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return out || 'tamu';
}
