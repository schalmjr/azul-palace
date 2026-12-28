import type { PlayerCount, TileColor } from '../types/game';

export const TILE_COLORS: readonly TileColor[] = ['blue', 'yellow', 'red', 'black', 'teal'] as const;

export const WALL_SIZE = 5;
export const TILES_PER_COLOR = 20;
export const FACTORY_SIZE = 4;
export const MAX_FLOOR_SLOTS = 7;

export const FLOOR_PENALTIES: readonly number[] = [-1, -1, -2, -2, -2, -3, -3] as const;

export const FACTORY_COUNT_BY_PLAYERS: Record<PlayerCount, number> = {
  2: 5,
  3: 7,
  4: 9,
};

export const BONUS_COMPLETE_ROW = 2;
export const BONUS_COMPLETE_COL = 7;
export const BONUS_COMPLETE_COLOR = 10;

/**
 * Official Classic Azul 5x5 Standard Wall pattern (each row shifts right by 1).
 */
export const STANDARD_WALL: readonly (readonly TileColor[])[] = [
  ['blue', 'yellow', 'red', 'black', 'teal'],
  ['teal', 'blue', 'yellow', 'red', 'black'],
  ['black', 'teal', 'blue', 'yellow', 'red'],
  ['red', 'black', 'teal', 'blue', 'yellow'],
  ['yellow', 'red', 'black', 'teal', 'blue'],
] as const;

/** Deterministic Mulberry32 PRNG step returning [0..1) and next integer state. */
export function nextRand(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) | 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, nextState];
}

/** Deterministic Fisher-Yates shuffle returning shuffled copy and next PRNG state. */
export function shuffleSeeded<T>(items: readonly T[], rngState: number): { items: T[]; rngState: number } {
  const arr = [...items];
  let s = rngState;
  for (let i = arr.length - 1; i > 0; i--) {
    const [r, nextS] = nextRand(s);
    s = nextS;
    const j = Math.floor(r * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { items: arr, rngState: s };
}

/** Stable 32-bit FNV-1a hash for daily seeds and save IDs. */
export function hashStringToSeed(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

/** Full 100-tile bag (20 of each of the 5 colors). */
export function createFullBag(): TileColor[] {
  const bag: TileColor[] = [];
  for (const color of TILE_COLORS) {
    for (let i = 0; i < TILES_PER_COLOR; i++) {
      bag.push(color);
    }
  }
  return bag;
}
