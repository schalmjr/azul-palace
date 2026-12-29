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
  'lavender',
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
  fountain: 1,
  statue: 2,
  bench: 2,
  pavilion: 3,
};

export const QG_MAX_ROUNDS = 4;
export const QG_STARTING_SCORE = 15;
export const QG_STARTING_JOKERS = 3;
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
 * Scoring wheel, standard side of the scoring board: every color is worth 1 point per hexagon,
 * patterns 1, 1, 2, 2, 3 and 3. Read from the setup picture in the 2025 rulebook.
 */
export const QG_ROUND_WHEEL: Record<number, readonly QgWheelTarget[]> = {
  1: [
    { kind: 'color', color: 'green', pointsPerHex: 1 },
    { kind: 'pattern', pattern: 'tree', pointsPerHex: 1 },
    { kind: 'color', color: 'blue', pointsPerHex: 1 },
  ],
  2: [
    { kind: 'pattern', pattern: 'bird', pointsPerHex: 1 },
    { kind: 'color', color: 'purple', pointsPerHex: 1 },
    { kind: 'pattern', pattern: 'butterfly', pointsPerHex: 2 },
  ],
  3: [
    { kind: 'color', color: 'lavender', pointsPerHex: 1 },
    { kind: 'pattern', pattern: 'flower', pointsPerHex: 2 },
    { kind: 'color', color: 'yellow', pointsPerHex: 1 },
  ],
  4: [
    { kind: 'pattern', pattern: 'star', pointsPerHex: 3 },
    { kind: 'color', color: 'lime', pointsPerHex: 1 },
    { kind: 'pattern', pattern: 'mosaic', pointsPerHex: 3 },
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
 * The 6 areas around the fountain board that can each hold one 7-hexagon garden expansion,
 * clockwise from the right.
 */
export const QG_FLOWER_CENTERS: Record<number, readonly [number, number]> = {
  1: [3, 0],
  2: [0, 3],
  3: [-3, 3],
  4: [-3, 0],
  5: [0, -3],
  6: [3, -3],
};

export const QG_UNLOCKABLE_DOCKS: readonly number[] = [1, 2, 3, 4, 5, 6] as const;

/** Benches and statues on the 6 points of the fountain board, clockwise from the top. */
export const QG_FOUNTAIN_BOARD_POINTS: ReadonlyArray<readonly [number, number, QgFeature]> = [
  [1, -2, 'bench'],
  [2, -1, 'statue'],
  [1, 1, 'bench'],
  [-1, 2, 'statue'],
  [-2, 1, 'bench'],
  [-1, -1, 'statue'],
];

/** Build the 7 axial coordinates (center + 6 petals) of the expansion on dock `dockIndex`. */
export function getFlowerCoords(dockIndex: number): Array<{ q: number; r: number; isCenter: boolean; petalIndex: number }> {
  const [cq, cr] = QG_FLOWER_CENTERS[dockIndex];
  const coords = [{ q: cq, r: cr, isCenter: true, petalIndex: -1 }];
  HEX_DIRS.forEach(([dq, dr], idx) => {
    coords.push({ q: cq + dq, r: cr + dr, isCenter: false, petalIndex: idx });
  });
  return coords;
}

/** The fountain board: a fountain, the 6 spaces around it, and 3 benches and 3 statues at its points. */
export function createStarterGardenCells(): Record<string, QgGardenCell> {
  const cells: Record<string, QgGardenCell> = {};
  const add = (q: number, r: number, feature?: QgFeature) => {
    const key = hexKey(q, r);
    cells[key] = { key, q, r, dockIndex: 0, ...(feature ? { feature, featureScored: false } : {}), tile: null };
  };
  add(0, 0, 'fountain');
  for (const [dq, dr] of HEX_DIRS) add(dq, dr);
  for (const [q, r, feature] of QG_FOUNTAIN_BOARD_POINTS) add(q, r, feature);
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
