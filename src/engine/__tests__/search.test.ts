import { describe, expect, it } from 'vitest';
import type { GameState, TileColor } from '../../types/game';
import { chooseAIMove, getCoachSuggestion } from '../ai';
import { applyDraftMove, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { getLegalDraftMoves } from '../rules';
import { rankMoves, searchBestMove } from '../search';

const LIMITS = { maxNodes: 3_000 };

/** A round's last moves: only the center has tiles, and both boards are empty unless a test fills them. */
function endOfRound(center: TileColor[]): GameState {
  const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 3 });
  return { ...state, factories: state.factories.map(() => []), center, centerHasFirstMarker: false };
}

describe('Look-ahead search', () => {
  it('leaves the opponent the tiles that hurt them most', () => {
    // Every line of both players only takes blue, so whoever takes the 5 red tiles drops them all.
    // Taking blue first is right for both, whichever colors are listed first.
    const state = endOfRound(['red', 'red', 'red', 'red', 'red', 'blue']);
    for (const p of state.players) {
      p.patternLines = p.patternLines.map((l) => ({ ...l, color: 'blue', count: l.capacity - 1 }));
    }
    const best = searchBestMove(state, LIMITS)!;
    expect(best.move.color).toBe('blue');
    expect(best.move.target.kind).toBe('line');
  });

  it('gives the same move for the same position and leaves the game untouched', () => {
    const state = createNewGame({ mode: 'solo', variant: 'variant', playerCount: 3, seed: 21 });
    const before = JSON.stringify(state);
    expect(searchBestMove(state, LIMITS)).toEqual(searchBestMove(state, LIMITS));
    expect(JSON.stringify(state)).toBe(before);
  });

  it('never uses the hidden order or contents of the bag', () => {
    const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 8 });
    const shuffled = { ...state, bag: [...state.bag].reverse(), rngState: 1 };
    expect(searchBestMove(shuffled, LIMITS)).toEqual(searchBestMove(state, LIMITS));
  });

  it('ranks every legal move once, best first', () => {
    const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 5 });
    const ranked = rankMoves(state, LIMITS);
    const keys = (moves: unknown[]) => moves.map((m) => JSON.stringify(m)).sort();
    expect(keys(ranked.map((r) => r.move))).toEqual(keys(getLegalDraftMoves(state)));
    for (let i = 1; i < ranked.length; i++) expect(ranked[i].score).toBeLessThanOrEqual(ranked[i - 1].score);
  });

  it('gives the Coach the same move the Master would play', () => {
    const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 9 });
    expect(getCoachSuggestion(state)!.move).toEqual(chooseAIMove(state, 'master'));
  });

  it('lets the Master beat the Artisan clearly', () => {
    let wins = 0;
    for (let game = 0; game < 10; game++) {
      const seat = game % 2;
      let state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 500 + (game >> 1) });
      while (state.phase !== 'game_over') {
        if (state.phase === 'round_recap') {
          state = continueFromRoundRecap(state);
          continue;
        }
        const move =
          state.activePlayerIndex === seat ? searchBestMove(state, LIMITS)!.move : chooseAIMove(state, 'artisan')!;
        state = applyDraftMove(state, move);
      }
      if (state.winnerIndices.length === 1 && state.winnerIndices[0] === seat) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
  }, 30_000);
});
