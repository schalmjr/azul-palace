import type { GameState, WallVariant } from '../types/game';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from './gameReducer';
import { getLegalDraftMoves } from './rules';

/** The Table Log is display text with no effect on play, so its wording is not compared. */
const fingerprint = (state: GameState): string =>
  JSON.stringify({ ...state, log: null }, (_, value: unknown) =>
    // Another version of the app may list the same fields in another order
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value
  );

function legalSuccessors(prev: GameState, next: GameState): GameState[] {
  switch (prev.phase) {
    case 'drafting': {
      // The claimed move says which successor to build; it still has to be a legal move
      const claimed = JSON.stringify(next.lastAction, ['source', 'color', 'target', 'kind', 'index', 'row']);
      return getLegalDraftMoves(prev)
        .filter((move) => JSON.stringify(move, ['source', 'color', 'target', 'kind', 'index', 'row']) === claimed)
        .map((move) => applyDraftMove(prev, move));
    }
    case 'wall_choice':
      return (prev.pendingWallChoice?.legalCols ?? []).map((col) => applyWallColumnChoice(prev, col));
    case 'round_recap':
      return [continueFromRoundRecap(prev)];
    default:
      return [];
  }
}

/** Whether one legal action takes `prev` to `next`. The engine is deterministic, so the boards must match exactly. */
export function isLegalTransition(prev: GameState, next: GameState): boolean {
  const target = fingerprint(next);
  return legalSuccessors(prev, next).some((s) => fingerprint(JSON.parse(JSON.stringify(s)) as GameState) === target);
}

/** Dealing shuffles 100 tiles, which advances the generator by a fixed step 99 times. */
const DEAL_ADVANCE = Math.imul(99, 0x6d2b79f5);

/** Whether an online game's opening board is a fresh shuffled deal for exactly this table. */
export function isLegalOnlineDeal(state: GameState, variant: WallVariant, playerNames: string[]): boolean {
  const playerCount = playerNames.length;
  if (playerCount !== 2 && playerCount !== 3 && playerCount !== 4) return false;
  const expected = createNewGame({
    mode: 'online',
    variant,
    playerCount,
    playerNames,
    coachEnabled: false,
    gameId: state.gameId,
    seed: (state.rngState - DEAL_ADVANCE) | 0,
  });
  return fingerprint(JSON.parse(JSON.stringify(expected)) as GameState) === fingerprint(state);
}
