import { describe, expect, it } from 'vitest';
import { formatDate, titleText } from '@/lib/strip/compose';

describe('compose helpers', () => {
  it('formats DD.MM.YYYY with zero padding', () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe('05.01.2026');
    expect(formatDate(new Date(2026, 11, 25))).toBe('25.12.2026');
  });
  it('builds title bar file names without a guest name', () => {
    expect(titleText(1)).toBe('foto_01.jpeg');
    expect(titleText(3)).toBe('foto_03.jpeg');
  });
});

describe('detection box label', () => {
  it('is local time HH:MM:SS, zero padded', async () => {
    const { boxLabel } = await import('@/lib/strip/drawWindow');
    expect(boxLabel(new Date(2026, 11, 12, 9, 5, 7))).toBe('09:05:07');
    expect(boxLabel(new Date(2026, 11, 12, 19, 9, 49))).toBe('19:09:49');
  });
});
