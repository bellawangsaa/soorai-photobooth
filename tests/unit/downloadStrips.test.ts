import { describe, expect, it } from 'vitest';
import { fileNameFor, namesFromLog, safeName } from '../../scripts/download-strips.mjs';

describe('download-strips helpers', () => {
  it('safeName strips accents and unsafe characters', () => {
    expect(safeName('  Raff Mélvern / #1 ')).toBe('Raff-Melvern-1');
    expect(safeName('🤏')).toBe('');
  });

  it('namesFromLog maps id to the latest name and ignores junk', () => {
    const names = namesFromLog([
      { name: 'Bella', id: 'aaaaaaaaaaaa', at: '', status: 'queued' },
      { name: 'Bella R', id: 'aaaaaaaaaaaa', at: '', status: 'uploaded' },
      null,
      { id: 'bbbbbbbbbbbb' },
    ]);
    expect(names.get('aaaaaaaaaaaa')).toBe('Bella R');
    expect(names.has('bbbbbbbbbbbb')).toBe(false);
    expect(namesFromLog('nope').size).toBe(0);
  });

  it('fileNameFor uses date, optional guest name, and id', () => {
    const names = new Map([['aB3dE5fG7hJ9', 'Raff M']]);
    const at = new Date('2026-12-20T10:00:00Z');
    expect(fileNameFor('strips/aB3dE5fG7hJ9.jpg', at, names)).toBe('2026-12-20_Raff-M_aB3dE5fG7hJ9.jpg');
    expect(fileNameFor('strips/zzzzzzzzzzzz.jpg', at, names)).toBe('2026-12-20_zzzzzzzzzzzz.jpg');
    expect(fileNameFor('other/file.jpg', at, names)).toBeNull();
    expect(fileNameFor('strips/../../etc.jpg', at, names)).toBeNull();
  });
});
