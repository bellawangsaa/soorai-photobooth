import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Logo } from '@/components/Logo';

describe('Logo', () => {
  it('clamps height to at least 24 and keeps aspect ratio', () => {
    const html = renderToStaticMarkup(<Logo variant="black" height={10} />);
    expect(html).toContain('height:24px');
    expect(html).toContain(`width:${Math.round((24 * 2050) / 522)}px`);
  });

  it('black variant is a solid Obsidian mask with the accessible name', () => {
    const html = renderToStaticMarkup(<Logo variant="black" height={64} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Beyond The Visual by Soorai"');
    expect(html).toContain('background-color:var(--obsidian)');
    expect(html).toContain('btv-logo-white.png');
  });

  it('white variant is an img with alt text', () => {
    const html = renderToStaticMarkup(<Logo variant="white" height={64} />);
    expect(html).toContain('alt="Beyond The Visual by Soorai"');
  });
});
