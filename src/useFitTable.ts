import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** The smallest slots, in pixels, that are still readable and, on your own board, easy to tap */
const MIN_CELL = 18;
const MIN_CELL_WITH_OPPONENT = 21;
const MIN_OPPONENT_CELL = 15;

/** Tiles in flight float above the table, so they come and go without changing its height. */
const changesHeight = (records: MutationRecord[]) =>
  records.some(({ target }) => !(target instanceof Element && target.closest('[data-flights]')));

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
  const showedOpponent = useRef(false);
  const changes = useRef<MutationObserver | null>(null);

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
      showedOpponent.current = false;
      setShowsOpponent(false);
      return;
    }

    // Measured rather than 100dvh, which some phone browsers report without their own toolbars
    screen.style.height = `${window.innerHeight}px`;
    const isCut = () => table.scrollHeight > table.clientHeight;
    const widthOf = (selector: string) => table.querySelector(selector)?.getBoundingClientRect().width ?? 0;

    const shrinkBoards = (min: number) => {
      const full = widthOf('.board-fit .board-cell');
      const ratio = full > 0 ? widthOf('.opponent-board .board-cell') / full : 0;
      const setCell = (cell: number) => {
        screen.style.setProperty('--fit-cell', `${cell}px`);
        screen.style.setProperty('--fit-opponent-cell', `${Math.max(MIN_OPPONENT_CELL, cell * ratio)}px`);
      };
      // Bisect for the fewest pixels to take off, since every try makes the browser lay out the page again
      let tooFew = 0;
      let enough = Math.ceil(full - min);
      if (enough <= 0 || !isCut()) return;
      while (enough - tooFew > 1) {
        const less = Math.floor((tooFew + enough) / 2);
        setCell(full - less);
        if (isCut()) tooFew = less;
        else enough = less;
      }
      setCell(Math.max(min, full - enough));
    };

    if (isCut()) {
      screen.dataset.tight = '';
      // A longer hint must not make a board that is already showing disappear
      shrinkBoards(withOpponent && !showedOpponent.current ? MIN_CELL_WITH_OPPONENT : MIN_CELL);
      if (withOpponent && isCut()) {
        screen.dataset.oneBoard = '';
        clearSizes();
        shrinkBoards(MIN_CELL);
      }
    }
    showedOpponent.current = withOpponent && screen.dataset.oneBoard === undefined;
    setShowsOpponent(showedOpponent.current);
  };

  useLayoutEffect(() => {
    fit();
    const table = tableRef.current;
    if (!enabled || !table) return;
    // Whatever changes the table's content can change its height, so measure again exactly then
    const content = new MutationObserver((records) => {
      if (changesHeight(records)) fit();
    });
    content.observe(table, { subtree: true, childList: true, characterData: true, attributes: true });
    changes.current = content;
    // The table also gets shorter or taller when the bar above it does
    const size = new ResizeObserver(fit);
    size.observe(table);
    window.addEventListener('resize', fit);
    return () => {
      changes.current = null;
      content.disconnect();
      size.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [enabled, withOpponent]);

  // After an update, fit before anything else measures the table instead of waiting for the observer
  useLayoutEffect(() => {
    if (changes.current && changesHeight(changes.current.takeRecords())) fit();
  });

  return showsOpponent;
}
