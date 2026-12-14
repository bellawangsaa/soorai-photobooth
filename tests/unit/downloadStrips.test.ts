import { describe, expect, it } from 'vitest';
import { fileNameFor } from '../../scripts/download-strips.mjs';

describe('download-strips helpers', () => {
  it('fileNameFor uses upload date and the strip id', () => {
    const at = new Date('2026-12-20T10:00:00Z');
    expect(fileNameFor('strips/aB3dE5fG7hJ9.jpg', at)).toBe('2026-12-20_aB3dE5fG7hJ9.jpg');
  });
  it('fileNameFor ignores anything that is not a strip', () => {
    const at = new Date('2026-12-20T10:00:00Z');
    expect(fileNameFor('other/file.jpg', at)).toBeNull();
    expect(fileNameFor('strips/../../etc.jpg', at)).toBeNull();
  });
});
