import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TrayIndicator } from '@/components/booth/TrayIndicator';

describe('TrayIndicator', () => {
  it('renders nothing at 0 with a good key', () => {
    expect(renderToStaticMarkup(<TrayIndicator size={0} />)).toBe('');
    expect(renderToStaticMarkup(<TrayIndicator size={0} keyStatus="ok" />)).toBe('');
  });
  it('shows an accessible count', () => {
    const html = renderToStaticMarkup(<TrayIndicator size={3} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('3 foto menunggu diunggah');
    expect(html).not.toContain('KEY');
  });
  it('shows the operator KEY ✗ marker when the key is missing, even with an empty queue (I2)', () => {
    const html = renderToStaticMarkup(<TrayIndicator size={0} keyStatus="missing" />);
    expect(html).toContain('KEY ✗');
    expect(html).toContain('data-key-status="missing"');
    expect(html).not.toContain('menunggu diunggah');
  });
  it('shows the marker next to the count after a 401 (I2)', () => {
    const html = renderToStaticMarkup(<TrayIndicator size={2} keyStatus="rejected" />);
    expect(html).toContain('KEY ✗');
    expect(html).toContain('data-key-status="rejected"');
    expect(html).toContain('2 foto menunggu diunggah');
  });
});
