import { CONFIG } from '@/lib/config';
import { sanitizeName } from '@/lib/name';

export type Shot = { dataUrl: string };

export type State =
  | { screen: 'name'; sessionId: number }
  | { screen: 'shoot'; sessionId: number; name: string; running: boolean; shots: Shot[] }
  | { screen: 'uploading'; sessionId: number; name: string; shots: Shot[] }
  | { screen: 'qr'; sessionId: number; name: string; stripUrl: string; pageUrl: string; deadline: number }
  | { screen: 'offline'; sessionId: number; name: string; stripUrl: string; deadline: number };

export type Action =
  | { type: 'SUBMIT_NAME'; name: string }
  | { type: 'START_SEQUENCE' }
  | { type: 'SHOT_TAKEN'; sessionId: number; shot: Shot }
  /** The shot sequence broke mid-run: drop partial shots so the guest can pinch again. */
  | { type: 'SEQUENCE_FAILED'; sessionId: number }
  | { type: 'UPLOAD_OK'; sessionId: number; stripUrl: string; pageUrl: string; now: number }
  | { type: 'UPLOAD_OFFLINE'; sessionId: number; stripUrl: string; now: number }
  | { type: 'FINISH' };

export const initialState: State = { screen: 'name', sessionId: 0 };

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'SUBMIT_NAME': {
      if (s.screen !== 'name') return s;
      const name = sanitizeName(a.name);
      if (!name) return s;
      return { screen: 'shoot', sessionId: s.sessionId + 1, name, running: false, shots: [] };
    }
    case 'START_SEQUENCE':
      if (s.screen !== 'shoot' || s.running) return s;
      return { ...s, running: true };
    case 'SHOT_TAKEN': {
      if (s.screen !== 'shoot' || a.sessionId !== s.sessionId) return s;
      const shots = [...s.shots, a.shot];
      if (shots.length >= CONFIG.shots) {
        return { screen: 'uploading', sessionId: s.sessionId, name: s.name, shots };
      }
      return { ...s, shots };
    }
    case 'SEQUENCE_FAILED':
      if (s.screen !== 'shoot' || a.sessionId !== s.sessionId) return s;
      return { ...s, running: false, shots: [] };
    case 'UPLOAD_OK':
      if (s.screen !== 'uploading' || a.sessionId !== s.sessionId) return s;
      return {
        screen: 'qr',
        sessionId: s.sessionId,
        name: s.name,
        stripUrl: a.stripUrl,
        pageUrl: a.pageUrl,
        deadline: a.now + CONFIG.qrSeconds * 1000,
      };
    case 'UPLOAD_OFFLINE':
      if (s.screen !== 'uploading' || a.sessionId !== s.sessionId) return s;
      return {
        screen: 'offline',
        sessionId: s.sessionId,
        name: s.name,
        stripUrl: a.stripUrl,
        deadline: a.now + CONFIG.qrSeconds * 1000,
      };
    case 'FINISH':
      if (s.screen !== 'qr' && s.screen !== 'offline') return s;
      return { screen: 'name', sessionId: s.sessionId };
  }
}
