import type { SpBoardSide, SpBonusSpaceDef, SpSlotRef, SpStarId, SpTileColor } from './types';

/** Official 6 rounds wild color order: Purple → Green → Orange → Yellow → Blue → Red. */
export const SP_WILD_ORDER: readonly SpTileColor[] = [
  'purple',
  'green',
  'orange',
  'yellow',
  'blue',
  'red',
] as const;

export const SP_TILE_COLORS: readonly SpTileColor[] = SP_WILD_ORDER;

export const SP_TILES_PER_COLOR = 22; // 22 × 6 = 132 total tiles
export const SP_TOTAL_TILES = 132;
export const SP_SUPPLY_SIZE = 10;
export const SP_FACTORY_SIZE = 4;
export const SP_MAX_ROUNDS = 6;
export const SP_STARTING_SCORE = 5;
export const SP_MIN_SCORE = 1;
export const SP_MAX_CORNER_KEEP = 4;

export const SP_FACTORY_COUNT_BY_PLAYERS: Record<2 | 3 | 4, number> = {
  2: 5,
  3: 7,
  4: 9,
};

/** Official end-of-game bonuses for completed stars. */
export const SP_STAR_COMPLETE_BONUS: Record<'multicolor' | SpTileColor, number> = {
  multicolor: 12,
  red: 14,
  blue: 15,
  yellow: 16,
  orange: 17,
  green: 18,
  purple: 20,
};

/** Official end-of-game bonuses for covering all 7 spaces of value 1, 2, 3, or 4. */
export const SP_NUMBER_COMPLETE_BONUS: Record<1 | 2 | 3 | 4, number> = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
};

/** Clockwise order of the 6 outer stars on the printed board, starting at the upper right. */
export const SP_OUTER_STARS: readonly SpTileColor[] = [
  'red',    // j=0: upper right (-60°)
  'blue',   // j=1: right (0°)
  'yellow', // j=2: lower right (+60°)
  'green',  // j=3: lower left (+120°)
  'purple', // j=4: left (+180°)
  'orange', // j=5: upper left (+240°)
] as const;

export const SP_ALL_STARS: readonly SpStarId[] = ['center', ...SP_OUTER_STARS] as const;

/**
 * Geometric constants for the 7-star hexagonal rhombic tiling.
 * ViewBox: 0 0 540 540, Center: (270, 270), Rhombus edge length S = 44.
 */
export const BOARD_VIEWBOX_SIZE = 540;
export const BOARD_CX = 270;
export const BOARD_CY = 270;
export const RHOMBUS_SIDE = 44;

const DEG = Math.PI / 180;
const SQRT3 = Math.sqrt(3);

export interface SpStarGeometry {
  starId: SpStarId;
  /** Fixed color on Colored (A) side; 'multicolor' for center star. */
  coloredRequirement: 'multicolor' | SpTileColor;
  cx: number;
  cy: number;
  /** Slot angles in degrees (slotIndex 0..5). */
  slotAngles: readonly number[];
}

export interface SpDiamondGeometry {
  starId: SpStarId;
  slotIndex: number;
  /** SVG polygon points string for the 60°/120° diamond. */
  points: string;
  /** Centroid of the diamond (for number / motif / badge placement). */
  cx: number;
  cy: number;
  /** Angle in degrees pointing outward from the star center. */
  angleDeg: number;
}

/**
 * Every star has 6 diamond petals pointing along θ_k = -90° + k * 60° (k = 0..5).
 * Outer star j sits at distance 3 * S from center along φ_j = -60° + j * 60°.
 */
export const SP_STAR_GEOMETRIES: Record<SpStarId, SpStarGeometry> = (() => {
  const angles = [0, 1, 2, 3, 4, 5].map((k) => -90 + k * 60);
  const map = {} as Record<SpStarId, SpStarGeometry>;

  map.center = {
    starId: 'center',
    coloredRequirement: 'multicolor',
    cx: BOARD_CX,
    cy: BOARD_CY,
    slotAngles: angles,
  };

  SP_OUTER_STARS.forEach((color, j) => {
    const phi = (-60 + j * 60) * DEG;
    map[color] = {
      starId: color,
      coloredRequirement: color,
      cx: BOARD_CX + 3 * RHOMBUS_SIDE * Math.cos(phi),
      cy: BOARD_CY + 3 * RHOMBUS_SIDE * Math.sin(phi),
      slotAngles: angles,
    };
  });

  return map;
})();

/**
 * Compute the 4 vertices of a single 60°/120° diamond petal (slightly inset for tactile grout lines).
 */
export function buildDiamondGeometry(starId: SpStarId, slotIndex: number, inset = 2.4): SpDiamondGeometry {
  const star = SP_STAR_GEOMETRIES[starId];
  const angleDeg = star.slotAngles[slotIndex];
  const theta = angleDeg * DEG;
  const s = RHOMBUS_SIDE;

  // Raw vertices of exact tiling rhombus
  const v0x = star.cx;
  const v0y = star.cy;
  const v1x = star.cx + s * Math.cos(theta - 30 * DEG);
  const v1y = star.cy + s * Math.sin(theta - 30 * DEG);
  const v2x = star.cx + s * SQRT3 * Math.cos(theta);
  const v2y = star.cy + s * SQRT3 * Math.sin(theta);
  const v3x = star.cx + s * Math.cos(theta + 30 * DEG);
  const v3y = star.cy + s * Math.sin(theta + 30 * DEG);

  const cx = (v0x + v2x) / 2;
  const cy = (v0y + v2y) / 2;

  // Shrink slightly toward diamond centroid for clean mortar gaps
  const shrink = (x: number, y: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const factor = Math.max(0.5, (len - inset) / len);
    return [cx + dx * factor, cy + dy * factor];
  };

  const pts = [shrink(v0x, v0y), shrink(v1x, v1y), shrink(v2x, v2y), shrink(v3x, v3y)]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return { starId, slotIndex, points: pts, cx, cy, angleDeg };
}

/** Precomputed SVG diamond geometry for all 42 spaces (7 stars × 6 slots). */
export const SP_DIAMOND_GEOMETRIES: Record<SpStarId, readonly SpDiamondGeometry[]> = (() => {
  const result = {} as Record<SpStarId, readonly SpDiamondGeometry[]>;
  for (const starId of SP_ALL_STARS) {
    result[starId] = [0, 1, 2, 3, 4, 5].map((i) => buildDiamondGeometry(starId, i));
  }
  return result;
})();

/**
 * Printed space costs (1..6) for each star on A-side (Colored) and B-side (Monochrome).
 *
 * On A-side (Colored):
 * - Every star has 1..6 sequentially around the 6-petal ring.
 * - On every outer star j:
 *   - Window notch (slots j, j+1) has numbers 5 & 6
 *   - Pillar pocket (slots j+3, j+4) has numbers 2 & 3
 *   - Clockwise Statue pocket (slots j+2, j+3) has 1 & 2, meeting (3 & 4) of star j+1!
 *
 * On B-side (Monochrome):
 * - Every star still has all 6 numbers {1,2,3,4,5,6} (preserving all-7 sets of 1..4),
 *   but permuted per star so Pillars, Statues, and Windows require fresh cost combinations.
 *   The order within each star is our own: the printed numbers of this side are not confirmed yet.
 */
const COLORED_OUTER_OFFSETS: readonly number[] = [5, 6, 1, 2, 3, 4];

const MONOCHROME_STAR_NUMBERS: Record<SpStarId, readonly number[]> = {
  center: [1, 4, 2, 5, 3, 6],
  purple: [3, 6, 2, 5, 1, 4],
  green: [4, 2, 6, 1, 5, 3],
  orange: [2, 5, 3, 6, 4, 1],
  red: [6, 1, 4, 2, 3, 5],
  blue: [5, 3, 1, 4, 6, 2],
  yellow: [1, 5, 6, 3, 2, 4],
};

export function getSpaceCost(boardSide: SpBoardSide, starId: SpStarId, slotIndex: number): number {
  const idx = ((slotIndex % 6) + 6) % 6;
  if (boardSide === 'monochrome') {
    return MONOCHROME_STAR_NUMBERS[starId][idx];
  }
  if (starId === 'center') {
    return idx + 1; // 1, 2, 3, 4, 5, 6 clockwise from the top
  }
  const j = SP_OUTER_STARS.indexOf(starId);
  const offset = (idx - j + 6) % 6;
  return COLORED_OUTER_OFFSETS[offset];
}

/**
 * The 18 official bonus spaces on every Summer Pavilion player board:
 * - 6 Pillars (+1 bonus tile): between Center star and each Outer star (4 surrounding spaces)
 * - 6 Statues (+2 bonus tiles): between each adjacent pair of Outer stars (4 surrounding spaces)
 * - 6 Windows (+3 bonus tiles): at the outer rim notch of each Outer star (2 surrounding spaces)
 */
export const SP_BONUS_SPACES: readonly SpBonusSpaceDef[] = (() => {
  const list: SpBonusSpaceDef[] = [];

  // 6 Pillars (between center and outer star j)
  SP_OUTER_STARS.forEach((starId, j) => {
    const phi = (-60 + j * 60) * DEG;
    const x = BOARD_CX + 1.5 * RHOMBUS_SIDE * Math.cos(phi);
    const y = BOARD_CY + 1.5 * RHOMBUS_SIDE * Math.sin(phi);
    const adjacent: SpSlotRef[] = [
      { starId: 'center', slotIndex: j },
      { starId: 'center', slotIndex: (j + 1) % 6 },
      { starId, slotIndex: (j + 3) % 6 },
      { starId, slotIndex: (j + 4) % 6 },
    ];
    list.push({
      id: `pillar_${starId}`,
      kind: 'pillar',
      rewardCount: 1,
      adjacent,
      x,
      y,
    });
  });

  // 6 Statues (between outer star j and outer star (j+1)%6)
  SP_OUTER_STARS.forEach((starA, j) => {
    const starB = SP_OUTER_STARS[(j + 1) % 6];
    const gA = SP_STAR_GEOMETRIES[starA];
    const gB = SP_STAR_GEOMETRIES[starB];
    const x = (gA.cx + gB.cx) / 2;
    const y = (gA.cy + gB.cy) / 2;
    const adjacent: SpSlotRef[] = [
      { starId: starA, slotIndex: (j + 2) % 6 },
      { starId: starA, slotIndex: (j + 3) % 6 },
      { starId: starB, slotIndex: (j + 5) % 6 },
      { starId: starB, slotIndex: j },
    ];
    list.push({
      id: `statue_${starA}_${starB}`,
      kind: 'statue',
      rewardCount: 2,
      adjacent,
      x,
      y,
    });
  });

  // 6 Windows (outward notch of each outer star j)
  SP_OUTER_STARS.forEach((starId, j) => {
    const phi = (-60 + j * 60) * DEG;
    const x = BOARD_CX + 4.35 * RHOMBUS_SIDE * Math.cos(phi);
    const y = BOARD_CY + 4.35 * RHOMBUS_SIDE * Math.sin(phi);
    const adjacent: SpSlotRef[] = [
      { starId, slotIndex: j },
      { starId, slotIndex: (j + 1) % 6 },
    ];
    list.push({
      id: `window_${starId}`,
      kind: 'window',
      rewardCount: 3,
      adjacent,
      x,
      y,
    });
  });

  return list;
})();

/** Map from "starId:slotIndex" to all bonus spaces touching that diamond slot. */
export const SP_BONUSES_BY_SLOT: Record<string, readonly SpBonusSpaceDef[]> = (() => {
  const map: Record<string, SpBonusSpaceDef[]> = {};
  for (const bonus of SP_BONUS_SPACES) {
    for (const ref of bonus.adjacent) {
      const key = `${ref.starId}:${ref.slotIndex}`;
      if (!map[key]) map[key] = [];
      map[key].push(bonus);
    }
  }
  return map;
})();

export function getWildColorForRound(round: number): SpTileColor {
  const idx = Math.max(0, Math.min(SP_MAX_ROUNDS - 1, round - 1));
  return SP_WILD_ORDER[idx];
}

export function getNextRoundWildColor(round: number): SpTileColor | null {
  if (round >= SP_MAX_ROUNDS) return null;
  return SP_WILD_ORDER[round];
}

/** Create an empty 7-star board map. */
export function createEmptyStars(): Record<SpStarId, (SpTileColor | null)[]> {
  return {
    center: [null, null, null, null, null, null],
    purple: [null, null, null, null, null, null],
    green: [null, null, null, null, null, null],
    orange: [null, null, null, null, null, null],
    red: [null, null, null, null, null, null],
    blue: [null, null, null, null, null, null],
    yellow: [null, null, null, null, null, null],
  };
}

/** Create the full 132-tile Summer Pavilion bag (22 of each of the 6 colors). */
export function createFullSpBag(): SpTileColor[] {
  const bag: SpTileColor[] = [];
  for (const color of SP_TILE_COLORS) {
    for (let i = 0; i < SP_TILES_PER_COLOR; i++) {
      bag.push(color);
    }
  }
  return bag;
}
