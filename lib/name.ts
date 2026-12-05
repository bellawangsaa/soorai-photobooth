import { CONFIG } from '@/lib/config';

export function sanitizeName(raw: string): string {
  const cleaned = raw
    .replace(/[\uFE00-\uFE0F\u{E0100}-\u{E01EF}\p{Cf}\p{Me}]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}\s.\-_']/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, CONFIG.nameMax).join('').trim();
}

export function fileSafeName(name: string): string {
  const out = name
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return out || 'tamu';
}
