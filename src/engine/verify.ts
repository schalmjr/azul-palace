import type { GameExpansions, GameState, Tile, WallVariant } from '../types/game';
import {
  applyDoubleChoice,
  applyDraftMove,
  applyFactorySplit,
  applyWallColumnChoice,
  continueFromRoundRecap,
  createNewGame,
} from './gameReducer';
import { getDistinctTiles, getDoubleMarkerColor, getLegalDraftMoves } from './rules';

/** The Table Log is display text with no effect on play, so its wording is not compared. */
const fingerprint = (state: GameState): string =>
  JSON.stringify({ ...state, log: null }, (_, value: unknown) =>
    // Another version of the app may list the same fields in another order
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value
  );

const CLAIM_FIELDS = ['source', 'color', 'withJokers', 'target', 'kind', 'index', 'row'];

function legalSuccessors(prev: GameState, next: GameState): GameState[] {
  switch (prev.phase) {
    case 'drafting': {
      // The claimed move says which successor to build; it still has to be a legal move
      const claimed = JSON.stringify(next.lastAction, CLAIM_FIELDS);
      return getLegalDraftMoves(prev)
        .filter((move) => JSON.stringify(move, CLAIM_FIELDS) === claimed)
        .map((move) => applyDraftMove(prev, move));
    }
    case 'factory_split': {
      const pending = prev.pendingFactorySplit;
      if (!pending) return [];
      const distinct = getDistinctTiles(pending.remaining);
      const out: GameState[] = [];
      const totalMasks = 1 << distinct.length;
      for (let mask = 0; mask < totalMasks; mask++) {
        const assignment: Partial<Record<Tile, 'left' | 'right'>> = {};
        for (let i = 0; i < distinct.length; i++) {
          assignment[distinct[i]] = (mask & (1 << i)) !== 0 ? 'right' : 'left';
        }
        out.push(applyFactorySplit(prev, assignment));
      }
      return out;
    }
    case 'double_choice': {
      const pending = prev.pendingDoubleChoice;
      if (!pending) return [];
      return [null, ...pending.options.map((o) => o.row)].map((row) => applyDoubleChoice(prev, row));
    }
    case 'wall_choice': {
      const pending = prev.pendingWallChoice;
      if (!pending) return [];
      const player = prev.players[pending.playerIndex];
      const out: GameState[] = [];
      for (const col of pending.legalCols) {
        out.push(applyWallColumnChoice(prev, col, false));
        if (!player.usedDoubleMarker && prev.doubleMarkers) {
          const mc = getDoubleMarkerColor(prev.variant, pending.row, col, pending.color);
          if (mc && prev.doubleMarkers.includes(mc)) {
            out.push(applyWallColumnChoice(prev, col, true));
          }
        }
      }
      return out;
    }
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
export function isLegalOnlineDeal(
  state: GameState,
  variant: WallVariant,
  playerNames: string[],
  expansions?: GameExpansions
): boolean {
  const playerCount = playerNames.length;
  if (playerCount !== 2 && playerCount !== 3 && playerCount !== 4) return false;
  const expected = createNewGame({
    mode: 'online',
    variant,
    ...(expansions && { expansions }),
    playerCount,
    playerNames,
    coachEnabled: false,
    gameId: state.gameId,
    seed: (state.rngState - DEAL_ADVANCE) | 0,
  });
  return fingerprint(JSON.parse(JSON.stringify(expected)) as GameState) === fingerprint(state);
}
