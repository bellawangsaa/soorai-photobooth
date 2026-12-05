import { describe, it, expect } from 'vitest';
import { CONFIG } from '@/lib/config';
import { reducer, initialState, type State } from '@/lib/session';

const shot = { dataUrl: 'data:x' };
const shooting = (): State => reducer(initialState, { type: 'SUBMIT_NAME', name: 'Raff' });
const uploading = (): State => {
  let s: State = reducer(shooting(), { type: 'START_SEQUENCE' });
  for (let i = 0; i < 3; i++) s = reducer(s, { type: 'SHOT_TAKEN', sessionId: 1, shot });
  return s;
};

describe('reducer', () => {
  it('blank name stays on name', () => {
    const s = reducer(initialState, { type: 'SUBMIT_NAME', name: '  ' });
    expect(s).toBe(initialState);
  });
  it('emoji-only name stays on name', () => {
    expect(reducer(initialState, { type: 'SUBMIT_NAME', name: '\u2764\uFE0F' })).toBe(initialState);
  });
  it('valid name moves to shoot', () => {
    expect(shooting()).toMatchObject({ screen: 'shoot', sessionId: 1, name: 'Raff', running: false });
  });
  it('START_SEQUENCE sets running, second is no-op', () => {
    const s = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(s).toMatchObject({ screen: 'shoot', running: true });
    expect(reducer(s, { type: 'START_SEQUENCE' })).toBe(s);
  });
  it('START_SEQUENCE elsewhere is unchanged', () => {
    expect(reducer(initialState, { type: 'START_SEQUENCE' })).toBe(initialState);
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
    const o = reducer(uploading(), { type: 'UPLOAD_OFFLINE', sessionId: 1, stripUrl: 's', now: 1000 });
    expect(o).toMatchObject({ screen: 'offline', deadline: 61000 });
  });
  it('FINISH returns to name keeping id; old upload ignored', () => {
    const q = reducer(uploading(), { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 1000 });
    const n = reducer(q, { type: 'FINISH' });
    expect(n).toEqual({ screen: 'name', sessionId: 1 });
    expect(reducer(n, { type: 'UPLOAD_OK', sessionId: 1, stripUrl: 's', pageUrl: 'p', now: 5 })).toBe(n);
    const o = reducer(uploading(), { type: 'UPLOAD_OFFLINE', sessionId: 1, stripUrl: 's', now: 1 });
    expect(reducer(o, { type: 'FINISH' })).toEqual({ screen: 'name', sessionId: 1 });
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
  it('CANCEL_SHOOT on an idle shoot returns to name keeping the id', () => {
    expect(reducer(shooting(), { type: 'CANCEL_SHOOT', sessionId: 1 })).toEqual({ screen: 'name', sessionId: 1 });
  });
  it('CANCEL_SHOOT is ignored while running, for a stale session, or off shoot', () => {
    const r = reducer(shooting(), { type: 'START_SEQUENCE' });
    expect(reducer(r, { type: 'CANCEL_SHOOT', sessionId: 1 })).toBe(r);
    const s = shooting();
    expect(reducer(s, { type: 'CANCEL_SHOOT', sessionId: 0 })).toBe(s);
    const u = uploading();
    expect(reducer(u, { type: 'CANCEL_SHOOT', sessionId: 1 })).toBe(u);
  });
  it('shoot idle timeout is 60 s', () => {
    expect(CONFIG.shootIdleSec).toBe(60);
  });
  it('SAVE_FAILED returns to shoot with the same name and session, shots cleared, notice set', () => {
    const f = reducer(uploading(), { type: 'SAVE_FAILED', sessionId: 1 });
    expect(f).toEqual({ screen: 'shoot', sessionId: 1, name: 'Raff', running: false, shots: [], notice: 'save-failed' });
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
