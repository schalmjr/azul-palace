import type {
  QgColor,
  QgExpansionDef,
  QgFeature,
  QgGardenCell,
  QgHexTile,
  QgPattern,
  QgWheelTarget,
} from './types';

export const QG_COLORS: readonly QgColor[] = [
  'purple',
  'blue',
  'green',
  'lime',
  'yellow',
  'red',
] as const;

export const QG_PATTERNS: readonly QgPattern[] = [
  'tree',
  'bird',
  'butterfly',
  'flower',
  'star',
  'mosaic',
] as const;

export const QG_PATTERN_VALUE: Record<QgPattern, number> = {
  tree: 1,
  bird: 2,
  butterfly: 3,
  flower: 4,
  star: 5,
  mosaic: 6,
};

export const QG_FEATURE_JOKERS: Record<QgFeature, number> = {
  bench: 1,
  fountain: 2,
  statue: 2,
  pavilion: 3,
};

export const QG_MAX_ROUNDS = 4;
export const QG_STARTING_SCORE = 15;
export const QG_STARTING_JOKERS = 3;
export const QG_TOTAL_JOKERS = 24;
export const QG_STORAGE_TILE_LIMIT = 12; // includes jokers!
export const QG_STORAGE_EXPANSION_LIMIT = 2;
export const QG_FACEDOWN_EXPANSION_COST = 6;
export const QG_TOTAL_TILES = 108; // 6 colors × 6 patterns × 3 copies

export const QG_STACK_SIZE_BY_PLAYERS: Record<2 | 3 | 4, number> = {
  2: 5,
  3: 7,
  4: 8,
};

/**
 * 4-Round Rotary Scoring Wheel quadrants (each round evaluates 3 targets + +1 pt per Pavilion).
 */
export const QG_ROUND_WHEEL: Record<number, readonly QgWheelTarget[]> = {
  1: [
    { kind: 'color', color: 'green', pointsPerHex: 2 },
    { kind: 'pattern', pattern: 'tree', pointsPerHex: 1 },
    { kind: 'color', color: 'blue', pointsPerHex: 2 },
  ],
  2: [
    { kind: 'pattern', pattern: 'bird', pointsPerHex: 2 },
    { kind: 'color', color: 'purple', pointsPerHex: 2 },
    { kind: 'pattern', pattern: 'butterfly', pointsPerHex: 3 },
  ],
  3: [
    { kind: 'color', color: 'red', pointsPerHex: 2 },
    { kind: 'pattern', pattern: 'flower', pointsPerHex: 4 },
    { kind: 'color', color: 'yellow', pointsPerHex: 2 },
  ],
  4: [
    { kind: 'pattern', pattern: 'star', pointsPerHex: 5 },
    { kind: 'color', color: 'lime', pointsPerHex: 2 },
    { kind: 'pattern', pattern: 'mosaic', pointsPerHex: 6 },
  ],
};

/** The 6 axial neighbor direction vectors. */
export const HEX_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const;

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function getHexNeighbors(q: number, r: number): Array<{ q: number; r: number; key: string }> {
  return HEX_DIRS.map(([dq, dr]) => ({
    q: q + dq,
    r: r + dr,
    key: hexKey(q + dq, r + dr),
  }));
}

/**
 * Exact non-overlapping 7-hex flower (Gosper / heptiamond) centers!
 * - Center (-1): (0, 0) -> Fountain (+2 Jokers) + 6 surrounding spaces
 * - Dock 0 (pre-installed Starter Garden): (2, 1) -> Statue (+2 Jokers) + 6 surrounding spaces
 * - Docks 1..5 (5 unlockable Expansion Docks): exact 60° rotations of (2, 1), all pairwise distance >= 3 -> ZERO overlaps!
 */
export const QG_FLOWER_CENTERS: Record<number, readonly [number, number]> = {
  [-1]: [0, 0],
  0: [2, 1],
  1: [-1, 3],
  2: [-3, 2],
  3: [-2, -1],
  4: [1, -3],
  5: [3, -2],
};

export const QG_UNLOCKABLE_DOCKS: readonly number[] = [1, 2, 3, 4, 5] as const;

/** Build the 7 axial coordinates (center + 6 petals) of flower `dockIndex`. */
export function getFlowerCoords(dockIndex: number): Array<{ q: number; r: number; isCenter: boolean; petalIndex: number }> {
  const [cq, cr] = QG_FLOWER_CENTERS[dockIndex];
  const coords = [{ q: cq, r: cr, isCenter: true, petalIndex: -1 }];
  HEX_DIRS.forEach(([dq, dr], idx) => {
    coords.push({ q: cq + dq, r: cr + dr, isCenter: false, petalIndex: idx });
  });
  return coords;
}

/** Create a player's starting 14-hex garden (Center Fountain flower + Dock 0 Statue flower = 12 playable hexes + 2 features). */
export function createStarterGardenCells(): Record<string, QgGardenCell> {
  const cells: Record<string, QgGardenCell> = {};

  for (const { q, r, isCenter } of getFlowerCoords(-1)) {
    const key = hexKey(q, r);
    cells[key] = {
      key,
      q,
      r,
      dockIndex: -1,
      ...(isCenter ? { feature: 'fountain' as QgFeature, featureScored: false } : {}),
      tile: null,
    };
  }

  for (const { q, r, isCenter } of getFlowerCoords(0)) {
    const key = hexKey(q, r);
    cells[key] = {
      key,
      q,
      r,
      dockIndex: 0,
      ...(isCenter ? { feature: 'statue' as QgFeature, featureScored: false } : {}),
      tile: null,
    };
  }

  return cells;
}

/** Build the full 108-tile bag (6 colors × 6 patterns × 3 copies). */
export function createFullQgBag(): QgHexTile[] {
  const bag: QgHexTile[] = [];
  let seq = 1;
  for (const color of QG_COLORS) {
    for (const pattern of QG_PATTERNS) {
      for (let copy = 0; copy < 3; copy++) {
        bag.push({ id: `qg-t${seq++}`, color, pattern });
      }
    }
  }
  return bag;
}

/** Build the full 36 Garden Expansions (one for every (color, pattern) pair). */
export function createFullQgExpansions(): QgExpansionDef[] {
  const list: QgExpansionDef[] = [];
  let seq = 1;
  for (const color of QG_COLORS) {
    for (const pattern of QG_PATTERNS) {
      list.push({ id: `qg-e${seq++}`, color, pattern });
    }
  }
  return list;
}

/** Convert pointy-top axial (q, r) to SVG pixel coordinates (x, y) for radius `size`. */
export function axialToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const y = size * ((3 / 2) * r);
  return { x, y };
}
