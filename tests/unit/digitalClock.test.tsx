import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DigitalClock } from '@/components/booth/DigitalClock';

describe('DigitalClock', () => {
  it('is an image with an announced label', () => {
    const html = renderToStaticMarkup(<DigitalClock value="2/3" label="2 dari 3 foto" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="2 dari 3 foto"');
  });
  it('ghosts digits only, never separators', () => {
    const html = renderToStaticMarkup(<DigitalClock value="2/3" />);
    expect(html).toContain('>8/8<');
    expect(html).not.toContain('>888<');
  });
});
