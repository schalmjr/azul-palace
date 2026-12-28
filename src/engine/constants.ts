import type { ExpansionKey, GameExpansions, PlayerCount, SpecialFactory, Tile, TileColor } from '../types/game';

export const TILE_COLORS: readonly TileColor[] = ['blue', 'yellow', 'red', 'black', 'teal'] as const;
export const ALL_TILES: readonly Tile[] = ['blue', 'yellow', 'red', 'black', 'teal', 'joker'] as const;

export const EXPANSION_KEYS: readonly ExpansionKey[] = [
  'joker_tiles',
  'special_factories',
  'double_markers',
] as const;

/**
 * The 9 official Master Chocolatier Special Factory backs:
 * 1× +1 Tile, 5× Color Magnet (one per tile color), 1× Keep Leftovers, 1× Split to Neighbors, 1× 0-Penalty Floor Shield.
 */
export const SPECIAL_FACTORY_DECK: readonly SpecialFactory[] = [
  { kind: 'extra_tile' },
  { kind: 'magnet', color: 'blue' },
  { kind: 'magnet', color: 'yellow' },
  { kind: 'magnet', color: 'red' },
  { kind: 'magnet', color: 'black' },
  { kind: 'magnet', color: 'teal' },
  { kind: 'keep' },
  { kind: 'split' },
  { kind: 'floor_shield' },
] as const;

/** Normalize expansion flags; returns undefined when none are active so classic states stay unchanged. */
export function normalizeExpansions(exp?: GameExpansions): GameExpansions | undefined {
  if (!exp) return undefined;
  const out: GameExpansions = {};
  if (exp.jokerTiles) out.jokerTiles = true;
  if (exp.specialFactories) out.specialFactories = true;
  if (exp.doubleScoreMarkers) out.doubleScoreMarkers = true;
  return Object.keys(out).length > 0 ? out : undefined;
}

export function expansionsToKeys(exp?: GameExpansions): ExpansionKey[] {
  const keys: ExpansionKey[] = [];
  if (exp?.jokerTiles) keys.push('joker_tiles');
  if (exp?.specialFactories) keys.push('special_factories');
  if (exp?.doubleScoreMarkers) keys.push('double_markers');
  return keys;
}

export function keysToExpansions(keys?: readonly ExpansionKey[]): GameExpansions | undefined {
  if (!keys || keys.length === 0) return undefined;
  return normalizeExpansions({
    jokerTiles: keys.includes('joker_tiles'),
    specialFactories: keys.includes('special_factories'),
    doubleScoreMarkers: keys.includes('double_markers'),
  });
}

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

/**
 * Full 100-tile bag.
 * With Joker Tiles enabled: 5 jokers (19 of each color) for 2 players, or 10 jokers (18 of each color) for 3-4 players.
 */
export function createFullBag(playerCount: PlayerCount = 2, jokerTiles = false): Tile[] {
  const removedPerColor = jokerTiles ? (playerCount === 2 ? 1 : 2) : 0;
  const perColor = TILES_PER_COLOR - removedPerColor;
  const bag: Tile[] = [];
  for (const color of TILE_COLORS) {
    for (let i = 0; i < perColor; i++) {
      bag.push(color);
    }
  }
  const jokers = removedPerColor * TILE_COLORS.length;
  for (let i = 0; i < jokers; i++) {
    bag.push('joker');
  }
  return bag;
}
