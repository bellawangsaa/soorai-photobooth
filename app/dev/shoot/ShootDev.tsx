'use client';
import { useReducer } from 'react';
import { ShootScreen } from '@/components/booth/ShootScreen';
import { initialState, reducer } from '@/lib/session';

// Dev harness: the real session reducer, pre-filled with a guest name.
const start = reducer(initialState, { type: 'SUBMIT_NAME', name: 'Raka Dev' });

export default function ShootDev() {
  const [state, dispatch] = useReducer(reducer, start);
  if (state.screen !== 'shoot' && state.screen !== 'uploading') return null;
  const running = state.screen === 'shoot' && state.running;
  return (
    <>
      <ShootScreen
        name={state.name}
        sessionId={state.sessionId}
        running={running}
        onStart={() => dispatch({ type: 'START_SEQUENCE' })}
        onShot={(shot) => dispatch({ type: 'SHOT_TAKEN', sessionId: state.sessionId, shot })}
      />
      <output data-shot-count={state.shots.length} hidden>
        {state.screen}
      </output>
    </>
  );
}
