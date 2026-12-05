'use client';
import type { HandLandmarker } from '@mediapipe/tasks-vision';

let instance: Promise<HandLandmarker> | null = null;

/** Singleton: loads WASM + model once per page. Client-only (dynamic import). */
export function initHandLandmarker(): Promise<HandLandmarker> {
  if (!instance) {
    instance = create().catch((err) => {
      instance = null; // allow a later retry
      throw err;
    });
  }
  return instance;
}

async function create(): Promise<HandLandmarker> {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  const make = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    });
  try {
    return await make('GPU');
  } catch (err) {
    console.warn('HandLandmarker GPU init failed, retrying with CPU', err);
    return await make('CPU');
  }
}
