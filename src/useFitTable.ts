import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/** The smallest slots, in pixels, that are still readable and, on your own board, easy to tap */
const MIN_CELL = 18;
const MIN_CELL_WITH_OPPONENT = 21;
const MIN_OPPONENT_CELL = 15;

/**
 * Keeps the whole table on screen on phones. The table gets exactly the visible height, and when
 * its content needs more, first the bars and cards get slimmer (`data-tight`) and then the boards'
 * slots shrink (`--fit-cell`, `--fit-opponent-cell`) until nothing is cut off. If your own board
 * would get too small next to an opponent's, the opponent's is left out (`data-one-board`).
 *
 * Returns whether an opponent's board is on screen.
 */
export function useFitTable(
  screenRef: RefObject<HTMLElement | null>,
  tableRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  withOpponent: boolean
): boolean {
  const [showsOpponent, setShowsOpponent] = useState(false);

  const fit = () => {
    const screen = screenRef.current;
    const table = tableRef.current;
    if (!screen) return;

    const clearSizes = () => {
      screen.style.removeProperty('--fit-cell');
      screen.style.removeProperty('--fit-opponent-cell');
    };
    delete screen.dataset.tight;
    delete screen.dataset.oneBoard;
    clearSizes();
    if (!enabled || !table) {
      screen.style.removeProperty('height');
      setShowsOpponent(false);
      return;
    }

    // Measured rather than 100dvh, which some phone browsers report without their own toolbars
    screen.style.height = `${window.innerHeight}px`;
    const isCut = () => table.scrollHeight > table.clientHeight;
    const widthOf = (selector: string) => table.querySelector(selector)?.getBoundingClientRect().width ?? 0;

    const shrinkBoards = (min: number) => {
      let cell = widthOf('.board-fit .board-cell');
      const opponentCell = widthOf('.opponent-board .board-cell');
      const ratio = cell > 0 ? opponentCell / cell : 0;
      while (isCut() && cell > min) {
        cell = Math.max(min, cell - 1);
        screen.style.setProperty('--fit-cell', `${cell}px`);
        screen.style.setProperty('--fit-opponent-cell', `${Math.max(MIN_OPPONENT_CELL, cell * ratio)}px`);
      }
    };

    if (isCut()) {
      screen.dataset.tight = '';
      // A longer hint must not make a board that is already showing disappear
      shrinkBoards(withOpponent && !showsOpponent ? MIN_CELL_WITH_OPPONENT : MIN_CELL);
      if (withOpponent && isCut()) {
        screen.dataset.oneBoard = '';
        clearSizes();
        shrinkBoards(MIN_CELL);
      }
    }
    setShowsOpponent(withOpponent && screen.dataset.oneBoard === undefined);
  };

  // Any change on the table can change its height, so measure after every update
  useLayoutEffect(fit);

  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  return showsOpponent;
}
