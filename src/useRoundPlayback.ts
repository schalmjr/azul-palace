import { useEffect, useState } from 'react';
import type { GameState } from './types/game';
import { buildRoundFrames, type PlaybackFrame } from './engine/roundPlayback';
import { draftDuration, type MotionTiming } from './motion';

interface Playback {
  source: GameState | null;
  frames: PlaybackFrame[];
  index: number;
}

/** Same moment of the same match, even when an online update re-parsed it into a new object. */
function isSameMoment(a: GameState | null, b: GameState | null): boolean {
  return Boolean(a && b && a.gameId === b.gameId && a.actionCounter === b.actionCounter && a.phase === b.phase);
}

/**
 * Shows the end of a round tile by tile. `shown` is what the table should display: the real state,
 * except while the scoring plays, when it is the current frame.
 */
export function useRoundPlayback(
  state: GameState | null,
  timing: MotionTiming | null
): { shown: GameState | null; frame: PlaybackFrame | null; skip: () => void } {
  const [playback, setPlayback] = useState<Playback>({ source: state, frames: [], index: 0 });

  let current = playback;
  if (playback.source !== state) {
    const prev = playback.source;
    const roundJustEnded =
      timing !== null &&
      state?.phase === 'round_recap' &&
      prev !== null &&
      prev.gameId === state.gameId &&
      prev.round === state.round &&
      (prev.phase === 'drafting' || prev.phase === 'wall_choice');
    current = isSameMoment(prev, state)
      ? { ...playback, source: state }
      : { source: state, frames: roundJustEnded ? buildRoundFrames(state, prev) : [], index: 0 };
    setPlayback(current);
  }

  const frame = (timing && current.frames[current.index]) || null;

  useEffect(() => {
    if (!frame || !timing) return;
    const wait =
      frame.kind === 'before' ? draftDuration(timing, frame.state.lastAction?.count ?? 0) : timing.step;
    const timer = window.setTimeout(
      () => setPlayback((p) => ({ ...p, index: p.index + 1 })),
      wait
    );
    return () => window.clearTimeout(timer);
  }, [frame, timing]);

  return {
    shown: frame ? frame.state : state,
    frame,
    skip: () => setPlayback((p) => ({ ...p, frames: [], index: 0 })),
  };
}
