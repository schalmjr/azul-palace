import type { SintraColor, SintraPatternSlot, SintraStripDef, SintraStripState } from './types';

export const SINTRA_COLORS: readonly SintraColor[] = [
  'blue',
  'yellow',
  'pink',
  'orange',
  'white',
] as const;

export const SINTRA_PANES_PER_COLOR = 20; // 20 × 5 = 100 total panes
export const SINTRA_TOTAL_PANES = 100;
export const SINTRA_FACTORY_SIZE = 4;
export const SINTRA_MAX_ROUNDS = 6;
export const SINTRA_COLUMNS = 8;
export const SINTRA_STRIP_LENGTH = 5;

export const SINTRA_FACTORY_COUNT_BY_PLAYERS: Record<2 | 3 | 4, number> = {
  2: 5,
  3: 7,
  4: 9,
};

/**
 * Printed point value beneath each of the 8 Palace Windows (left to right).
 * Completing window `c` scores `SINTRA_WINDOW_VALUES[c]` plus every window `k > c` with ≥1 pane!
 */
export const SINTRA_WINDOW_VALUES: readonly number[] = [4, 3, 3, 2, 2, 1, 1, 2] as const;

/**
 * Broken Glass track: points lost on each of its 10 spaces, top to bottom. The last one is never
 * kept: whoever reaches it loses 18 points at once and starts again from the top.
 * Spaces 1, 2 and 7 are covered in every picture of the rulebook, so 1, 2 and 12 are inferred.
 */
export const SINTRA_BROKEN_PENALTIES: readonly number[] = [0, 1, 2, 4, 5, 8, 10, 12, 15, 18] as const;

/** Side A: 4 Ornaments sitting between adjacent pairs of Palace Windows. */
export const SINTRA_ORNAMENT_PAIRS: readonly (readonly [number, number])[] = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
] as const;

/** Side A Ornament points by count of filled surrounding frame spaces (0..4). */
export const SINTRA_ORNAMENT_POINTS: readonly number[] = [0, 0, 3, 6, 10] as const;

/**
 * The 8 double-sided pattern strips each player gets, from the rulebook's component pictures.
 * The reverse of strip 6 has the 2 gray joker spaces, so it always starts with `sideA` up.
 */
export const SINTRA_STRIP_SET: readonly SintraStripDef[] = [
  {
    id: 'strip-1',
    sideA: ['orange', 'orange', 'orange', 'orange', 'orange'],
    sideB: ['orange', 'orange', 'blue', 'blue', 'blue'],
  },
  {
    id: 'strip-2',
    sideA: ['orange', 'white', 'white', 'white', 'white'],
    sideB: ['orange', 'orange', 'orange', 'orange', 'pink'],
  },
  {
    id: 'strip-3',
    sideA: ['blue', 'yellow', 'yellow', 'yellow', 'yellow'],
    sideB: ['blue', 'blue', 'blue', 'blue', 'white'],
  },
  {
    id: 'strip-4',
    sideA: ['yellow', 'yellow', 'orange', 'orange', 'orange'],
    sideB: ['yellow', 'yellow', 'yellow', 'yellow', 'yellow'],
  },
  {
    id: 'strip-5',
    sideA: ['pink', 'pink', 'pink', 'pink', 'pink'],
    sideB: ['pink', 'pink', 'white', 'white', 'white'],
  },
  {
    id: 'strip-6',
    sideA: ['yellow', 'pink', 'pink', 'pink', 'pink'],
    sideB: ['blue', 'wild', 'white', 'wild', 'orange'],
  },
  {
    id: 'strip-7',
    sideA: ['blue', 'blue', 'blue', 'blue', 'blue'],
    sideB: ['blue', 'blue', 'pink', 'pink', 'pink'],
  },
  {
    id: 'strip-8',
    sideA: ['white', 'white', 'white', 'white', 'white'],
    sideB: ['white', 'white', 'yellow', 'yellow', 'yellow'],
  },
] as const;

export function getActivePattern(strip: SintraStripState): readonly SintraPatternSlot[] {
  return strip.activeSide === 'A' ? strip.sideA : strip.sideB;
}

export function getReversePattern(strip: SintraStripState): readonly SintraPatternSlot[] {
  return strip.activeSide === 'A' ? strip.sideB : strip.sideA;
}

export function createFullSintraBag(): SintraColor[] {
  const bag: SintraColor[] = [];
  for (const color of SINTRA_COLORS) {
    for (let i = 0; i < SINTRA_PANES_PER_COLOR; i++) {
      bag.push(color);
    }
  }
  return bag;
}
