import type { CrystalVariant, TileColor } from '../types/game';

/** 5x5 board art: the color printed on each space, or null where any color may go. */
export type PrintedSpaces = readonly (readonly (TileColor | null)[])[];

/**
 * The spaces printed on each side of the Crystal Mosaic boards.
 * A null side has not been transcribed from the physical board yet, and cannot be played until it is.
 */
export const CRYSTAL_LAYOUTS: Record<CrystalVariant, PrintedSpaces | null> = {
  // The physical game's white tile is `teal` here
  crystal_double: [
    [null, null, null, 'black', null],
    ['teal', null, null, null, null],
    [null, null, 'yellow', null, null],
    [null, null, null, null, 'blue'],
    [null, 'red', null, null, null],
  ],
  // Photos so far show red at row 2 column 4, teal at row 3 column 3 and yellow at row 4 column 4.
  // Black and blue are hidden, somewhere in columns 1 and 2.
  crystal_bonus: null,
};
