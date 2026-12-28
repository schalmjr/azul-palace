import type { TileColor, WallVariant } from '../types/game';
import {
  BONUS_COMPLETE_COL,
  BONUS_COMPLETE_COLOR,
  BONUS_COMPLETE_ROW,
  FLOOR_PENALTIES,
  STANDARD_WALL,
} from './constants';
import { CRYSTAL_LAYOUTS, type PrintedSpaces } from './crystalLayouts';

/** Everything that differs between player boards. */
export interface BoardRules {
  printed: PrintedSpaces | null;
  /** Points multiplier for a tile placed on a printed space. */
  printedMultiplier: 1 | 2;
  floorPenalties: readonly number[];
  rowBonus: number;
  colBonus: number;
  colorBonus: number;
}

const CLASSIC = {
  printedMultiplier: 1,
  floorPenalties: FLOOR_PENALTIES,
  rowBonus: BONUS_COMPLETE_ROW,
  colBonus: BONUS_COMPLETE_COL,
  colorBonus: BONUS_COMPLETE_COLOR,
} as const;

const CRYSTAL_FLOOR_PENALTIES: readonly number[] = [-1, 0, -1, -2, -1, -2, -3];

const BOARDS: Record<WallVariant, BoardRules> = {
  standard: { ...CLASSIC, printed: STANDARD_WALL },
  variant: { ...CLASSIC, printed: null },
  crystal_double: {
    ...CLASSIC,
    printed: CRYSTAL_LAYOUTS.crystal_double,
    printedMultiplier: 2,
    floorPenalties: CRYSTAL_FLOOR_PENALTIES,
  },
  crystal_bonus: {
    printed: CRYSTAL_LAYOUTS.crystal_bonus,
    printedMultiplier: 1,
    floorPenalties: CRYSTAL_FLOOR_PENALTIES,
    rowBonus: 3,
    colBonus: 10,
    colorBonus: 12,
  },
};

export function getBoard(variant: WallVariant): BoardRules {
  return BOARDS[variant];
}

export function getPrintedColor(variant: WallVariant, row: number, col: number): TileColor | null {
  return BOARDS[variant].printed?.[row][col] ?? null;
}

export function isCrystalVariant(variant: WallVariant): boolean {
  return variant === 'crystal_double' || variant === 'crystal_bonus';
}

/** Boards that can be played now: a Crystal Mosaic side needs its printed layout first. */
export const PLAYABLE_VARIANTS: readonly WallVariant[] = (Object.keys(BOARDS) as WallVariant[]).filter(
  (v) => !isCrystalVariant(v) || BOARDS[v].printed !== null
);
