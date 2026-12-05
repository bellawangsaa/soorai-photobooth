import { describe, it, expect } from 'vitest';
import { secondsLeft } from '@/lib/deadline';

describe('secondsLeft', () => {
  it('counts whole seconds up from the wall-clock deadline', () => {
    expect(secondsLeft(61000, 1000)).toBe(60);
    expect(secondsLeft(61000, 60500)).toBe(1);
  });
  it('never goes below zero', () => {
    expect(secondsLeft(61000, 90000)).toBe(0);
    expect(secondsLeft(61000, 61000)).toBe(0);
  });
});
