import { describe, expect, it } from 'vitest';
import { stripLayout, TASKBAR_STRIPE, type Rect } from '@/lib/strip/layout';

const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const gap = (a: Rect, b: Rect) => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));

describe('stripLayout', () => {
  const L = stripLayout();
  const canvas: Rect = { x: 0, y: 0, w: 1200, h: 3600 };

  it('has the fixed size and every rect inside it', () => {
    expect([L.width, L.height]).toEqual([1200, 3600]);
    for (const r of [...L.photos, ...L.titleBars, L.taskbar, L.logo]) expect(inside(r, canvas)).toBe(true);
  });
  it('has 3 non-overlapping 4:3 photos', () => {
    expect(L.photos).toHaveLength(3);
    L.photos.forEach((p) => expect(Math.abs(p.w / p.h - 4 / 3)).toBeLessThan(0.01));
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(overlap(L.photos[i], L.photos[j])).toBe(false);
  });
  it('puts a title bar directly above each photo', () => {
    expect(L.titleBars).toHaveLength(3);
    L.titleBars.forEach((t, i) => {
      expect(t.y + t.h).toBe(L.photos[i].y);
      expect(t.x).toBe(L.photos[i].x);
      expect(t.w).toBe(L.photos[i].w);
    });
  });
  it('puts the taskbar at the bottom, clear of photos', () => {
    expect(L.taskbar.y).toBeGreaterThan(L.photos[2].y + L.photos[2].h);
    expect(3600 - (L.taskbar.y + L.taskbar.h)).toBeLessThan(L.taskbar.y - (L.photos[2].y + L.photos[2].h) + 1);
  });
  it('keeps >= 40 px clear space between the Vermilion taskbar stripe and the logo (M8)', () => {
    const stripeBottom = L.taskbar.y + TASKBAR_STRIPE.inset + TASKBAR_STRIPE.h;
    expect(L.logo.y - stripeBottom).toBeGreaterThanOrEqual(40);
  });
  it('keeps code and date rows inside the taskbar and the canvas after the logo moved down', () => {
    for (const r of [L.code, L.date]) {
      expect(r.h).toBeGreaterThanOrEqual(120);
      expect(inside(r, canvas)).toBe(true);
      expect(r.y).toBeGreaterThanOrEqual(L.logo.y + L.logo.h + 40);
    }
  });
  it('keeps the logo >= 48 px tall, inside the taskbar, 16 px from other content', () => {
    expect(L.logo.h).toBeGreaterThanOrEqual(48);
    expect(inside(L.logo, L.taskbar)).toBe(true);
    for (const r of [L.code, L.date]) {
      expect(inside(r, L.taskbar)).toBe(true);
      expect(gap(L.logo, r)).toBeGreaterThanOrEqual(16);
    }
  });
});
