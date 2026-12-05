import { describe, it, expect } from 'vitest';
import { sanitizeName, fileSafeName } from '@/lib/name';

describe('sanitizeName', () => {
  it('empties whitespace-only input', () => expect(sanitizeName('   ')).toBe(''));
  it('trims and collapses whitespace', () =>
    expect(sanitizeName('  Raff   Melvern ')).toBe('Raff Melvern'));
  it('strips forbidden characters', () => expect(sanitizeName('<script>x')).toBe('scriptx'));
  it('cuts to nameMax', () => expect(sanitizeName('a'.repeat(50)).length).toBe(20));
  it('keeps accents, removes emoji', () => expect(sanitizeName('Zoë 😀')).toBe('Zoë'));
});

describe('fileSafeName', () => {
  it('lowercases and underscores', () => expect(fileSafeName('Raff Melvern')).toBe('raff_melvern'));
  it('falls back to tamu', () => expect(fileSafeName('')).toBe('tamu'));
  it('removes path chars', () => expect(fileSafeName('../x')).toBe('x'));
});
