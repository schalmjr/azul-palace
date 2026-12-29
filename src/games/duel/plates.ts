import type {
  DuelColor,
  DuelDomePlateDef,
  DuelPlacedDome,
  DuelPlacedTile,
  DuelPlayer,
  DuelRotation,
  DuelScoringTabletId,
  DuelSpaceType,
} from './types';

export const DUEL_COLORS: readonly DuelColor[] = ['blue', 'cyan', 'yellow', 'red', 'black'] as const;

export const DUEL_TILES_PER_COLOR = 13; // 13 × 5 = 65 colored tiles in the bag
export const DUEL_TOTAL_COLORED_TILES = 65;
export const DUEL_MAX_ROUNDS = 5;
export const DUEL_STARTING_SCORE = 5;
export const DUEL_PATTERN_LINES = 6;
export const DUEL_GRID_SIZE = 6;
export const DUEL_DOME_SLOTS = 9; // 3×3 Dome-Plates = 6×6 grid
export const DUEL_MAX_BROKEN_SLOTS = 4;
export const DUEL_BROKEN_SLOT_PENALTIES: readonly number[] = [1, 2, 3, 4] as const; // cumulative: 1, 3, 6, 10
export const DUEL_FIRST_PLAYER_PENALTY = 2;
export const DUEL_BONUS_CHIPS_PER_ROUND = 2;

/**
 * Corner Dome-Plates (by slot) on the Corner Domes tablet. The rulebook says "3 or 8 points (as shown)"
 * per filled corner; that the top corners give 3 and the harder bottom ones 8 is inferred.
 */
export const DUEL_CORNER_POINTS: Readonly<Record<number, number>> = { 0: 3, 2: 3, 6: 8, 8: 8 };

/** Points printed at the right end of each ceiling row, scored when a Special tile lands there. */
export const DUEL_SPECIAL_ROW_POINTS: readonly number[] = [1, 2, 3, 4, 5, 6] as const;

/**
 * 18 official-style 2×2 Dome-Plates:
 * - 9 'joker' plates (3 distinct colors + 1 rainbow joker space)
 * - 9 'special' plates (3 distinct colors + 1 auto-fill gold special space)
 * No color combination appears twice within a set.
 * Cells are [top left, top right, bottom left, bottom right]. Only the plates marked confirmed
 * were compared with photos of the real game; the order of cells on the other 7 is a guess.
 */
export const DUEL_DOME_PLATES: readonly DuelDomePlateDef[] = [
  // 9 Joker Dome-Plates
  { id: 'dome-j1', kind: 'joker', cells: ['joker', 'cyan', 'yellow', 'blue'] }, // confirmed
  { id: 'dome-j2', kind: 'joker', cells: ['cyan', 'yellow', 'red', 'joker'] },
  { id: 'dome-j3', kind: 'joker', cells: ['yellow', 'red', 'black', 'joker'] },
  { id: 'dome-j4', kind: 'joker', cells: ['joker', 'black', 'red', 'blue'] }, // confirmed
  { id: 'dome-j5', kind: 'joker', cells: ['joker', 'blue', 'cyan', 'black'] }, // confirmed
  { id: 'dome-j6', kind: 'joker', cells: ['red', 'blue', 'yellow', 'joker'] }, // confirmed
  { id: 'dome-j7', kind: 'joker', cells: ['cyan', 'red', 'black', 'joker'] },
  { id: 'dome-j8', kind: 'joker', cells: ['yellow', 'black', 'blue', 'joker'] },
  { id: 'dome-j9', kind: 'joker', cells: ['yellow', 'black', 'cyan', 'joker'] }, // confirmed
  // 9 Special Dome-Plates (auto-fills Special tile when all 3 colored spaces are filled)
  { id: 'dome-s1', kind: 'special', cells: ['cyan', 'red', 'blue', 'special'] }, // confirmed
  { id: 'dome-s2', kind: 'special', cells: ['cyan', 'yellow', 'special', 'black'] }, // confirmed
  { id: 'dome-s3', kind: 'special', cells: ['yellow', 'red', 'special', 'blue'] }, // confirmed
  { id: 'dome-s4', kind: 'special', cells: ['red', 'black', 'cyan', 'special'] },
  { id: 'dome-s5', kind: 'special', cells: ['black', 'blue', 'yellow', 'special'] },
  { id: 'dome-s6', kind: 'special', cells: ['special', 'black', 'red', 'blue'] }, // confirmed
  { id: 'dome-s7', kind: 'special', cells: ['cyan', 'black', 'blue', 'special'] },
  { id: 'dome-s8', kind: 'special', cells: ['yellow', 'special', 'blue', 'cyan'] }, // confirmed
  { id: 'dome-s9', kind: 'special', cells: ['black', 'yellow', 'red', 'special'] }, // confirmed
] as const;

export interface DuelScoringTabletMeta {
  id: DuelScoringTabletId;
  icon: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
}

export const DUEL_SCORING_TABLETS: Record<DuelScoringTabletId, DuelScoringTabletMeta> = {
  complete_columns: {
    id: 'complete_columns',
    icon: '║',
    titleEn: 'Complete Columns',
    titlePt: 'Colunas Completas',
    descEn: '+7 pts for each full column of 6 tiles',
    descPt: '+7 pts por coluna completa de 6 peças',
  },
  complete_rows: {
    id: 'complete_rows',
    icon: '═',
    titleEn: 'Complete Rows',
    titlePt: 'Linhas Completas',
    descEn: '+3 pts for each full row of 6 tiles',
    descPt: '+3 pts por linha completa de 6 peças',
  },
  complete_diagonals: {
    id: 'complete_diagonals',
    icon: '╳',
    titleEn: 'Grand Diagonals',
    titlePt: 'Diagonais',
    descEn: '+10 pts for each complete 6-tile diagonal',
    descPt: '+10 pts por diagonal completa de 6 peças',
  },
  corner_domes: {
    id: 'corner_domes',
    icon: '◰',
    titleEn: 'Corner Domes',
    titlePt: 'Cúpulas de Canto',
    descEn: '+3 pts for each fully tiled top corner Dome-Plate, +8 for each bottom one',
    descPt: '+3 pts por placa de canto superior completa, +8 por placa de canto inferior',
  },
  all_jokers: {
    id: 'all_jokers',
    icon: '🌈',
    titleEn: 'All Multicolor Filled',
    titlePt: 'Todos os Curingas',
    descEn: '+2 pts per rainbow space if ALL of yours are filled',
    descPt: '+2 pts por espaço arco-íris se TODOS estiverem preenchidos',
  },
  empty_specials: {
    id: 'empty_specials',
    icon: '✦',
    titleEn: 'Special Mastery',
    titlePt: 'Maestria Especial',
    descEn: '-3 pts for each empty Special space left unfilled',
    descPt: '-3 pts por espaço Especial deixado vazio no fim',
  },
  outer_ring: {
    id: 'outer_ring',
    icon: '▢',
    titleEn: 'Royal Border',
    titlePt: 'Borda Real',
    descEn: '+1 pt for every tile on the outer ring of the 6×6 ceiling',
    descPt: '+1 pt por peça na borda externa do teto 6×6',
  },
  diverse_rows: {
    id: 'diverse_rows',
    icon: '🎨',
    titleEn: 'Color Harmony',
    titlePt: 'Harmonia de Cores',
    descEn: '+4 pts per row with 5+ distinct tile types',
    descPt: '+4 pts por linha com 5+ tipos diferentes de peças',
  },
};

export const DUEL_STARTER_TABLETS: readonly DuelScoringTabletId[] = [
  'complete_columns',
  'complete_rows',
  'outer_ring',
] as const;

export const DUEL_ALL_TABLET_IDS: readonly DuelScoringTabletId[] = Object.keys(
  DUEL_SCORING_TABLETS
) as DuelScoringTabletId[];

/** Rotate a 2×2 tuple [TL, TR, BL, BR] clockwise by `rotation` quarter-turns (0..3). */
export function rotateDomeCells(
  cells: readonly [DuelSpaceType, DuelSpaceType, DuelSpaceType, DuelSpaceType],
  rotation: DuelRotation
): [DuelSpaceType, DuelSpaceType, DuelSpaceType, DuelSpaceType] {
  const [tl, tr, bl, br] = cells;
  switch (rotation) {
    case 0:
      return [tl, tr, bl, br];
    case 1:
      // 90° CW: BL -> TL, TL -> TR, BR -> BL, TR -> BR
      return [bl, tl, br, tr];
    case 2:
      // 180°
      return [br, bl, tr, tl];
    case 3:
      // 270° CW (90° CCW): TR -> TL, BR -> TR, TL -> BL, BL -> BR
      return [tr, br, tl, bl];
  }
}

export function createPlacedDome(plate: DuelDomePlateDef, rotation: DuelRotation): DuelPlacedDome {
  return {
    plateId: plate.id,
    kind: plate.kind,
    rotation,
    spaces: rotateDomeCells(plate.cells, rotation),
    tiles: [null, null, null, null],
  };
}

/** Map 6×6 ceiling coordinates (row 0..5, col 0..5) -> (domeIndex 0..8, localCell 0..3). */
export function gridToDomeCoord(row: number, col: number): { domeIndex: number; cellIndex: 0 | 1 | 2 | 3 } {
  const domeRow = Math.floor(row / 2);
  const domeCol = Math.floor(col / 2);
  const domeIndex = domeRow * 3 + domeCol;
  const localRow = row % 2;
  const localCol = col % 2;
  const cellIndex = (localRow * 2 + localCol) as 0 | 1 | 2 | 3;
  return { domeIndex, cellIndex };
}

export function getCeilingSpace(player: DuelPlayer, row: number, col: number): DuelSpaceType | null {
  const { domeIndex, cellIndex } = gridToDomeCoord(row, col);
  const dome = player.domes[domeIndex];
  return dome ? dome.spaces[cellIndex] : null;
}

export function getCeilingTile(player: DuelPlayer, row: number, col: number): DuelPlacedTile | null {
  const { domeIndex, cellIndex } = gridToDomeCoord(row, col);
  const dome = player.domes[domeIndex];
  return dome ? dome.tiles[cellIndex] : null;
}

export function createFullDuelBag(): DuelColor[] {
  const bag: DuelColor[] = [];
  for (const color of DUEL_COLORS) {
    for (let i = 0; i < DUEL_TILES_PER_COLOR; i++) {
      bag.push(color);
    }
  }
  return bag;
}

/** 20 Bonus Chips: 4 of each of the 5 colors. */
export function createFullBonusChipDeck(): DuelColor[] {
  const chips: DuelColor[] = [];
  for (const color of DUEL_COLORS) {
    for (let i = 0; i < 4; i++) {
      chips.push(color);
    }
  }
  return chips;
}

/** Evaluate one Scoring Tablet against a player's 6×6 ceiling. */
export function evaluateScoringTablet(player: DuelPlayer, tabletId: DuelScoringTabletId): number {
  switch (tabletId) {
    case 'complete_columns': {
      let cols = 0;
      for (let c = 0; c < DUEL_GRID_SIZE; c++) {
        let full = true;
        for (let r = 0; r < DUEL_GRID_SIZE; r++) {
          if (!getCeilingTile(player, r, c)) {
            full = false;
            break;
          }
        }
        if (full) cols++;
      }
      return cols * 7;
    }

    case 'complete_rows': {
      let rows = 0;
      for (let r = 0; r < DUEL_GRID_SIZE; r++) {
        let full = true;
        for (let c = 0; c < DUEL_GRID_SIZE; c++) {
          if (!getCeilingTile(player, r, c)) {
            full = false;
            break;
          }
        }
        if (full) rows++;
      }
      return rows * 3;
    }

    case 'complete_diagonals': {
      let d1 = true;
      let d2 = true;
      for (let i = 0; i < DUEL_GRID_SIZE; i++) {
        if (!getCeilingTile(player, i, i)) d1 = false;
        if (!getCeilingTile(player, i, DUEL_GRID_SIZE - 1 - i)) d2 = false;
      }
      return (d1 ? 10 : 0) + (d2 ? 10 : 0);
    }

    case 'corner_domes': {
      let points = 0;
      for (const [slot, value] of Object.entries(DUEL_CORNER_POINTS)) {
        const dome = player.domes[Number(slot)];
        if (dome && dome.tiles.every((t) => t !== null)) points += value;
      }
      return points;
    }

    case 'all_jokers': {
      let totalJokers = 0;
      let filledJokers = 0;
      for (const dome of player.domes) {
        if (!dome) continue;
        for (let i = 0; i < 4; i++) {
          if (dome.spaces[i] === 'joker') {
            totalJokers++;
            if (dome.tiles[i] !== null) filledJokers++;
          }
        }
      }
      return totalJokers > 0 && totalJokers === filledJokers ? totalJokers * 2 : 0;
    }

    case 'empty_specials': {
      let emptySpecs = 0;
      for (const dome of player.domes) {
        if (!dome) continue;
        for (let i = 0; i < 4; i++) {
          if (dome.spaces[i] === 'special' && dome.tiles[i] === null) {
            emptySpecs++;
          }
        }
      }
      return emptySpecs * -3;
    }

    case 'outer_ring': {
      let count = 0;
      for (let r = 0; r < DUEL_GRID_SIZE; r++) {
        for (let c = 0; c < DUEL_GRID_SIZE; c++) {
          if (r === 0 || r === DUEL_GRID_SIZE - 1 || c === 0 || c === DUEL_GRID_SIZE - 1) {
            if (getCeilingTile(player, r, c) !== null) count++;
          }
        }
      }
      return count;
    }

    case 'diverse_rows': {
      let count = 0;
      for (let r = 0; r < DUEL_GRID_SIZE; r++) {
        const kinds = new Set<DuelPlacedTile>();
        for (let c = 0; c < DUEL_GRID_SIZE; c++) {
          const t = getCeilingTile(player, r, c);
          if (t) kinds.add(t);
        }
        if (kinds.size >= 5) count++;
      }
      return count * 4;
    }
  }
}
