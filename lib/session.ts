import { CONFIG } from '@/lib/config';

export type Shot = { dataUrl: string };

export type State =
  /** Cover screen: camera off until the guest presses Mulai. */
  | { screen: 'start'; sessionId: number }
  | {
      screen: 'shoot';
      sessionId: number;
      running: boolean;
      shots: Shot[];
      /** Set when saving failed and the guest was sent back to retry. */
      notice?: 'save-failed';
    }
  | { screen: 'uploading'; sessionId: number; shots: Shot[] }
  | { screen: 'qr'; sessionId: number; stripUrl: string; pageUrl: string; deadline: number }
  | { screen: 'offline'; sessionId: number; stripUrl: string; code: string; deadline: number };

export type Action =
  /** Mulai on the cover: camera on, a new guest session begins. */
  | { type: 'BEGIN' }
  | { type: 'START_SEQUENCE' }
  | { type: 'SHOT_TAKEN'; sessionId: number; shot: Shot }
  /** The shot sequence broke mid-run: drop partial shots so the guest can pinch again. */
  | { type: 'SEQUENCE_FAILED'; sessionId: number }
  /** Nobody started a sequence for a while (guest walked away): back to the cover. */
  | { type: 'CANCEL_SHOOT'; sessionId: number }
  /** The strip could not be composed: back to Shoot to retake, same guest. */
  | { type: 'SAVE_FAILED'; sessionId: number }
  | { type: 'UPLOAD_OK'; sessionId: number; stripUrl: string; pageUrl: string; now: number }
  /** `code` is the short strip code staff use to find the photo later. */
  | { type: 'UPLOAD_OFFLINE'; sessionId: number; stripUrl: string; code: string; now: number }
  | { type: 'FINISH' };

export const initialState: State = { screen: 'start', sessionId: 0 };

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'BEGIN':
      if (s.screen !== 'start') return s;
      return { screen: 'shoot', sessionId: s.sessionId + 1, running: false, shots: [] };
    case 'START_SEQUENCE': {
      if (s.screen !== 'shoot' || s.running) return s;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop the retry notice
      const { notice, ...rest } = s;
      return { ...rest, running: true };
    }
    case 'SHOT_TAKEN': {
      if (s.screen !== 'shoot' || a.sessionId !== s.sessionId) return s;
      const shots = [...s.shots, a.shot];
      if (shots.length >= CONFIG.shots) {
        return { screen: 'uploading', sessionId: s.sessionId, shots };
      }
      return { ...s, shots };
    }
    case 'SEQUENCE_FAILED':
      if (s.screen !== 'shoot' || a.sessionId !== s.sessionId) return s;
      return { ...s, running: false, shots: [] };
    case 'CANCEL_SHOOT':
      if (s.screen !== 'shoot' || s.running || a.sessionId !== s.sessionId) return s;
      return { screen: 'start', sessionId: s.sessionId };
    case 'SAVE_FAILED':
      if (s.screen !== 'uploading' || a.sessionId !== s.sessionId) return s;
      return { screen: 'shoot', sessionId: s.sessionId, running: false, shots: [], notice: 'save-failed' };
    case 'UPLOAD_OK':
      if (s.screen !== 'uploading' || a.sessionId !== s.sessionId) return s;
      return {
        screen: 'qr',
        sessionId: s.sessionId,
        stripUrl: a.stripUrl,
        pageUrl: a.pageUrl,
        deadline: a.now + CONFIG.qrSeconds * 1000,
      };
    case 'UPLOAD_OFFLINE':
      if (s.screen !== 'uploading' || a.sessionId !== s.sessionId) return s;
      return {
        screen: 'offline',
        sessionId: s.sessionId,
        stripUrl: a.stripUrl,
        code: a.code,
        deadline: a.now + CONFIG.qrSeconds * 1000,
      };
    case 'FINISH':
      if (s.screen !== 'qr' && s.screen !== 'offline') return s;
      return { screen: 'start', sessionId: s.sessionId };
  }
}
