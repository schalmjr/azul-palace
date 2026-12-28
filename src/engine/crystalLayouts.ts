import type { CrystalVariant, TileColor } from '../types/game';

/** 5x5 board art: the color printed on each space, or null where any color may go. */
export type PrintedSpaces = readonly (readonly (TileColor | null)[])[];

/**
 * The spaces printed on each side of the Crystal Mosaic boards.
 * A null side has not been transcribed from the physical board yet, and cannot be played until it is.
 */
export const CRYSTAL_LAYOUTS: Record<CrystalVariant, PrintedSpaces | null> = {
  crystal_double: null,
  crystal_bonus: null,
};
