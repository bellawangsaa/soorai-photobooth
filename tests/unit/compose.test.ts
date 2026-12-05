import { describe, expect, it } from 'vitest';
import { formatDate, titleText } from '@/lib/strip/compose';

describe('compose helpers', () => {
  it('formats DD.MM.YYYY with zero padding', () => {
    expect(formatDate(new Date(2026, 0, 5))).toBe('05.01.2026');
    expect(formatDate(new Date(2026, 11, 25))).toBe('25.12.2026');
  });
  it('builds title bar file names', () => {
    expect(titleText('Raka Dev', 1)).toBe('raka_dev_01.jpeg');
    expect(titleText('!!!', 3)).toBe('tamu_03.jpeg');
  });
});
