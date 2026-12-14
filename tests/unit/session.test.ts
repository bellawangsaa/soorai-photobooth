import { CONFIG } from '@/lib/config';
import { describe, it, expect } from 'vitest';
import { reducer, initialState, type State } from '@/lib/session';

const shot = { dataUrl: 'data:x' };
const shooting = (): State => reducer(initialState, { type: 'BEGIN' });
const uploading = (): State => {
  let s: State = reducer(shooting(), { type: 'START_SEQUENCE' });
  for (let i = 0; i < 3; i++) s = reducer(s, { type: 'SHOT_TAKEN', sessionId: 1, shot });
  return s;
};

describe('reducer', () => {
  it('starts on the cover (camera off); BEGIN opens a fresh shoot', () => {
    expect(initialState).toEqual({ screen: 'start', sessionId: 0 });
    expect(shooting()).toEqual({ screen: 'shoot', sessionId: 1, running: false, shots: [] });
    const s = shooting();
    expect(reducer(s, { type: 'BEGIN' })).toBe(s);
  });
  it('START_SEQUENCE on the cover is ignored', () => {
    expect(reducer(initialState, { type: 'START_SEQUENCE' })).toBe(initialState);
  });
  it('CANCEL_SHOOT on an idle shoot returns to the cover; ignored while running or stale', () => {
    expect(reducer(shooting(), { type: 'CANCEL_SHOOT', sessionId: 1 })).toEqual({ screen: 'start', sessionId: 1 });
    const r = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(reducer(r, { type: 'CANCEL_SHOOT', sessionId: 1 })).toBe(r);
    const s = shooting();
    expect(reducer(s, { type: 'CANCEL_SHOOT', sessionId: 0 })).toBe(s);
  });
  it('shoot idle timeout is 60 s', () => {
    expect(CONFIG.shootIdleSec).toBe(60);
  });
  it('START_SEQUENCE sets running, second is no-op', () => {
    const s = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(s).toMatchObject({ screen: 'shoot', running: true });
    expect(reducer(s, { type: 'START_SEQUENCE' })).toBe(s);
  });
  it('START_SEQUENCE elsewhere is unchanged', () => {
    const u = uploading();
    expect(reducer(u, { type: 'START_SEQUENCE' })).toBe(u);
    const q = reducer(u, { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 1000 });
    expect(reducer(q, { type: 'START_SEQUENCE' })).toBe(q);
  });
  it('three shots move to uploading; stale ignored', () => {
    const u = uploading();
    expect(u).toMatchObject({ screen: 'uploading' });
    expect((u as { shots: unknown[] }).shots).toHaveLength(3);
    const s = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(reducer(s, { type: 'SHOT_TAKEN', sessionId: 0, shot })).toBe(s);
  });
  it('UPLOAD_OK moves to qr with deadline', () => {
    const q = reducer(uploading(), { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 1000 });
    expect(q).toMatchObject({ screen: 'qr', deadline: 61000, pageUrl: 'p' });
  });
  it('UPLOAD_OFFLINE moves to offline with deadline', () => {
    const o = reducer(uploading(), { type: 'UPLOAD_OFFLINE', sessionId: 1, stripUrl: 's', code: 'aB3dE5', now: 1000 });
    expect(o).toMatchObject({ screen: 'offline', deadline: 61000, code: 'aB3dE5' });
  });
  it('FINISH returns to the cover for the next guest; old upload ignored', () => {
    const q = reducer(uploading(), { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 1000 });
    const n = reducer(q, { type: 'FINISH' });
    expect(n).toEqual({ screen: 'start', sessionId: 1 });
    expect(reducer(n, { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 5 })).toBe(n);
    expect(reducer(n, { type: 'SHOT_TAKEN', sessionId: 1, shot })).toBe(n);
    const o = reducer(uploading(), { type: 'UPLOAD_OFFLINE', sessionId: 1, stripUrl: 's', code: 'c', now: 1 });
    expect(reducer(o, { type: 'FINISH' })).toEqual({ screen: 'start', sessionId: 1 });
  });
  it('FINISH elsewhere is unchanged', () => {
    const s = shooting();
    expect(reducer(s, { type: 'FINISH' })).toBe(s);
  });
  it('SEQUENCE_FAILED clears shots and stops running so the guest can retry', () => {
    let s: State = reducer(shooting(), { type: 'START_SEQUENCE' });
    s = reducer(s, { type: 'SHOT_TAKEN', sessionId: 1, shot });
    const f = reducer(s, { type: 'SEQUENCE_FAILED', sessionId: 1 });
    expect(f).toMatchObject({ screen: 'shoot', running: false, shots: [] });
    expect(reducer(f, { type: 'START_SEQUENCE' })).toMatchObject({ running: true });
  });
  it('SEQUENCE_FAILED from another session or screen is ignored', () => {
    const s = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(reducer(s, { type: 'SEQUENCE_FAILED', sessionId: 0 })).toBe(s);
    const u = uploading();
    expect(reducer(u, { type: 'SEQUENCE_FAILED', sessionId: 1 })).toBe(u);
  });
  it('SAVE_FAILED returns to shoot with the same session, shots cleared, notice set', () => {
    const f = reducer(uploading(), { type: 'SAVE_FAILED', sessionId: 1 });
    expect(f).toEqual({ screen: 'shoot', sessionId: 1, running: false, shots: [], notice: 'save-failed' });
    const r = reducer(f, { type: 'START_SEQUENCE' });
    expect(r).toMatchObject({ screen: 'shoot', running: true });
    expect(r).not.toHaveProperty('notice');
  });
  it('SAVE_FAILED for a stale session or off uploading is ignored', () => {
    const u = uploading();
    expect(reducer(u, { type: 'SAVE_FAILED', sessionId: 0 })).toBe(u);
    const s = shooting();
    expect(reducer(s, { type: 'SAVE_FAILED', sessionId: 1 })).toBe(s);
  });
});
