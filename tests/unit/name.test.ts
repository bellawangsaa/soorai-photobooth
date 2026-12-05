import { describe, it, expect } from 'vitest';
import { sanitizeName, fileSafeName } from '@/lib/name';

describe('sanitizeName', () => {
  it('empties whitespace-only input', () => expect(sanitizeName('   ')).toBe(''));
  it('trims and collapses whitespace', () =>
    expect(sanitizeName('  Raff   Melvern ')).toBe('Raff Melvern'));
  it('strips forbidden characters', () => expect(sanitizeName('<script>x')).toBe('scriptx'));
  it('cuts to nameMax', () => expect(sanitizeName('a'.repeat(50)).length).toBe(20));
  it('keeps accents, removes emoji', () => expect(sanitizeName('Zoë 😀')).toBe('Zoë'));
  it('emoji-only with variation selector becomes empty', () => {
    expect(sanitizeName('\u2764\uFE0F')).toBe('');
    expect(sanitizeName('\u263A\uFE0F')).toBe('');
  });
  it('drops stray invisible chars in mixed names', () =>
    expect(sanitizeName('Zo\u00EB \u2764\uFE0F')).toBe('Zo\u00EB'));
  it('strips zero-width joiners', () => expect(sanitizeName('a\u200Db')).toBe('ab'));
  it('does not split surrogate pairs when cutting', () =>
    expect(sanitizeName('a'.repeat(19) + '\u{1D4D0}\u{1D4D1}')).not.toMatch(/\uD835$/));
});

describe('fileSafeName', () => {
  it('lowercases and underscores', () => expect(fileSafeName('Raff Melvern')).toBe('raff_melvern'));
  it('falls back to tamu', () => expect(fileSafeName('')).toBe('tamu'));
  it('removes path chars', () => expect(fileSafeName('../x')).toBe('x'));
});
