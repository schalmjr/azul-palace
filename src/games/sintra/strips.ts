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
export const SINTRA_WINDOW_VALUES: readonly number[] = [4, 2, 3, 1, 2, 3, 2, 1] as const;

/**
 * Official Broken Glass track cumulative penalties (indices 0..8).
 * Reaching past index 8 (-18) deducts 18 immediately and wraps back to 0.
 */
export const SINTRA_BROKEN_PENALTIES: readonly number[] = [0, 1, 2, 4, 6, 8, 11, 14, 18] as const;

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
 * Official-style set of 8 unique double-sided pattern strips per player.
 * - Balanced color frequencies across all 8 strips (16 total spaces per color on Side A + Side B combined,
 *   except the 2 gray wild spaces on strip #8's reverse Side B!).
 * - Strip #8 has 2 gray wild/joker spaces on `sideB`, so at setup `sideA` ALWAYS starts face-up!
 */
export const SINTRA_STRIP_SET: readonly SintraStripDef[] = [
  {
    id: 'strip-1',
    sideA: ['blue', 'blue', 'yellow', 'orange', 'white'],
    sideB: ['pink', 'pink', 'pink', 'blue', 'yellow'],
  },
  {
    id: 'strip-2',
    sideA: ['yellow', 'yellow', 'pink', 'blue', 'orange'],
    sideB: ['orange', 'orange', 'white', 'white', 'blue'],
  },
  {
    id: 'strip-3',
    sideA: ['pink', 'pink', 'orange', 'white', 'blue'],
    sideB: ['yellow', 'yellow', 'yellow', 'orange', 'pink'],
  },
  {
    id: 'strip-4',
    sideA: ['orange', 'orange', 'white', 'yellow', 'pink'],
    sideB: ['blue', 'blue', 'blue', 'white', 'orange'],
  },
  {
    id: 'strip-5',
    sideA: ['white', 'white', 'blue', 'pink', 'yellow'],
    sideB: ['white', 'white', 'white', 'pink', 'yellow'],
  },
  {
    id: 'strip-6',
    sideA: ['blue', 'blue', 'blue', 'orange', 'pink'],
    sideB: ['orange', 'orange', 'orange', 'yellow', 'blue'],
  },
  {
    id: 'strip-7',
    sideA: ['yellow', 'yellow', 'white', 'white', 'orange'],
    sideB: ['blue', 'yellow', 'pink', 'orange', 'white'],
  },
  {
    id: 'strip-8',
    sideA: ['pink', 'pink', 'white', 'yellow', 'orange'],
    // Official single joker strip per player: 2 gray wild spaces on the reverse side (never face-up at start)
    sideB: ['wild', 'blue', 'wild', 'pink', 'white'],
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
