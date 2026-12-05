import { describe, it, expect } from 'vitest';
import { BRAND } from '@/lib/brand';
import { CONFIG } from '@/lib/config';

describe('BRAND', () => {
  it('matches the brand book palette', () => {
    expect(BRAND.obsidian).toBe('#111114');
    expect(BRAND.oxblood).toBe('#5E1B10');
    expect(BRAND.vermilion).toBe('#C72B08');
    expect(BRAND.cocoa).toBe('#38291D');
    expect(BRAND.cloudMist).toBe('#C0D0DE');
    expect(BRAND.ivory).toBe('#F2F1EB');
  });
});

describe('CONFIG', () => {
  it('has the agreed booth constants', () => {
    expect(CONFIG.shots).toBe(3);
    expect(CONFIG.qrSeconds).toBe(60);
    expect(CONFIG.pinchHoldMs).toBe(500);
  });
});
