import { describe, expect, it } from 'vitest';
import type { GameState, WallVariant } from '../../types/game';
import { chooseAIMove } from '../ai';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { buildRoundFrames } from '../roundPlayback';

/** Play whole matches and return each move into a round recap, with the state just before it. */
function collectRoundEnds(variant: WallVariant, seed: number): { prev: GameState; recap: GameState }[] {
  let state = createNewGame({ mode: 'pass_and_play', variant, playerCount: 3, seed });
  const ends: { prev: GameState; recap: GameState }[] = [];
  while (state.phase !== 'game_over') {
    const prev = state;
    if (state.phase === 'drafting') state = applyDraftMove(state, chooseAIMove(state, 'apprentice')!);
    else if (state.phase === 'wall_choice') state = applyWallColumnChoice(state, state.pendingWallChoice!.legalCols[0]);
    else state = continueFromRoundRecap(state);
    if (state.phase === 'round_recap') ends.push({ prev, recap: state });
  }
  return ends;
}

describe('round playback', () => {
  for (const variant of ['standard', 'variant', 'crystal_double', 'crystal_bonus'] as const) {
    it(`replays every tile and score on the ${variant} wall`, () => {
      const ends = [1, 2, 3].flatMap((seed) => collectRoundEnds(variant, seed));
      expect(ends.length).toBeGreaterThan(6);

      for (const { prev, recap } of ends) {
        const summaries = recap.lastRoundRecap!.summaries;
        const frames = buildRoundFrames(recap, prev);
        const last = frames[frames.length - 1].state;

        // It starts from what was on the table and finishes on the real walls and scores
        expect(frames[0].state.players.map((p) => p.wall)).toEqual(prev.players.map((p) => p.wall));
        expect(frames[0].state.players.map((p) => p.score)).toEqual(prev.players.map((p) => p.score));
        expect(last.players.map((p) => p.wall)).toEqual(recap.players.map((p) => p.wall));
        expect(last.players.map((p) => p.score)).toEqual(summaries.map((s) => s.endScore));

        // Each frame adds exactly the tiles and points it announces
        for (let i = 1; i < frames.length; i++) {
          if (frames[i].kind !== 'tiles') continue;
          for (const pl of frames[i].placements) {
            const before = frames[i - 1].state.players[pl.playerIndex];
            const after = frames[i].state.players[pl.playerIndex];
            expect(before.wall[pl.row][pl.col]).toBeNull();
            expect(before.patternLines[pl.row]).toMatchObject({ color: pl.color, count: pl.row + 1 });
            expect(after.wall[pl.row][pl.col]).toBe(pl.color);
            expect(after.score - before.score).toBe(pl.points);
          }
        }
      }
    });
  }
});
