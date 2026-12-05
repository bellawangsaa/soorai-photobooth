import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TrayIndicator } from '@/components/booth/TrayIndicator';

describe('TrayIndicator', () => {
  it('renders nothing at 0', () => {
    expect(renderToStaticMarkup(<TrayIndicator size={0} />)).toBe('');
  });
  it('shows an accessible count', () => {
    const html = renderToStaticMarkup(<TrayIndicator size={3} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('3 foto menunggu diunggah');
  });
});
