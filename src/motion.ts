import { useSyncExternalStore } from 'react';
import { usePreferences } from './preferences';

export interface MotionTiming {
  /** One tile travelling across the table */
  flight: number;
  /** Delay between tiles of the same group */
  stagger: number;
  /** One step of the end-of-round scoring */
  step: number;
}

const TIMING: Record<'normal' | 'fast', MotionTiming> = {
  normal: { flight: 420, stagger: 45, step: 620 },
  fast: { flight: 200, stagger: 20, step: 300 },
};

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(cb: () => void): () => void {
  const mql = window.matchMedia(REDUCED_QUERY);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
}

/** Timing for table animations, or null when the player or their device asks for reduced motion. */
export function useMotionTiming(): MotionTiming | null {
  const { motion } = usePreferences();
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(REDUCED_QUERY).matches, () => false);
  return motion === 'off' || reduced ? null : TIMING[motion];
}

/** Time for a drafted group to land, including the pause before the next thing happens. */
export function draftDuration(timing: MotionTiming, tileCount: number): number {
  return timing.flight + timing.stagger * tileCount + 120;
}
