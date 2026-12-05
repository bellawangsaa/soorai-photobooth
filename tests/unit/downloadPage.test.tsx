import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const { findStripUrl } = vi.hoisted(() => ({ findStripUrl: vi.fn() }));
vi.mock('@/lib/blob/findStrip', () => ({ findStripUrl }));

import { StripResult } from '@/components/download/StripResult';
import { metadata } from '@/app/p/[id]/page';

const html = async (id: string) => renderToStaticMarkup(await StripResult({ id }));

describe('StripResult', () => {
  beforeEach(() => {
    findStripUrl.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('renders image and download link when found', async () => {
    findStripUrl.mockResolvedValue('https://blob.example/strips/abc.jpg');
    const out = await html('abcdefghijkl');
    expect(out).toContain('<img');
    expect(out).toContain('src="https://blob.example/strips/abc.jpg"');
    expect(out).toContain('href="https://blob.example/strips/abc.jpg?download=1"');
    expect(out).toContain('download');
    expect(out).not.toContain('kedaluwarsa');
  });

  it('says expired when not found', async () => {
    findStripUrl.mockResolvedValue(null);
    const out = await html('expired-id');
    expect(out).toContain('Foto sudah kedaluwarsa');
  });

  it('says retry (not expired) when lookup throws', async () => {
    findStripUrl.mockRejectedValue(new Error('no token'));
    const out = await html('abcdefghijkl');
    expect(out).toContain('Foto belum bisa dimuat. Coba lagi sebentar lagi.');
    expect(out).not.toContain('kedaluwarsa');
    expect(console.error).toHaveBeenCalled();
  });
});

describe('metadata', () => {
  it('is noindex with a title', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.title).toBe('Foto kamu — Beyond The Visual');
  });
});
