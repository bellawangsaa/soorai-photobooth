import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  keyStatus,
  isKeyRejected,
  markKeyRejected,
  markKeyAccepted,
  subscribeKeyStatus,
  resetKeyStatusForTests,
} from '@/lib/upload/keyStatus';

function stubKey(store: Record<string, string>) {
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
  });
}

describe('keyStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetKeyStatusForTests();
  });

  it('is missing when no booth key is stored', () => {
    stubKey({});
    expect(keyStatus()).toBe('missing');
  });

  it('is rejected after a 401, until a different key is stored', () => {
    const store: Record<string, string> = { 'booth-key': 'a' };
    stubKey(store);
    expect(keyStatus()).toBe('ok');
    const l = vi.fn();
    subscribeKeyStatus(l);
    markKeyRejected();
    expect(l).toHaveBeenCalledTimes(1);
    expect(keyStatus()).toBe('rejected');
    expect(isKeyRejected()).toBe(true);
    store['booth-key'] = 'b';
    expect(keyStatus()).toBe('ok');
    expect(isKeyRejected()).toBe(false);
  });

  it('a missing key that got a 401 stays blocked; a later success clears it', () => {
    stubKey({});
    markKeyRejected();
    expect(keyStatus()).toBe('rejected');
    expect(isKeyRejected()).toBe(true);
    markKeyAccepted();
    expect(keyStatus()).toBe('missing');
    expect(isKeyRejected()).toBe(false);
  });
});
