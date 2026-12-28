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
  it('keeps a broken line on the board until the row above it has blocked its last space', () => {
    // Blue on row 1 can only go in the last column, which is also the last one open to blue on row 2
    const s = createNewGame({ mode: 'pass_and_play', variant: 'variant', playerCount: 2, seed: 3 });
    s.factories = s.factories.map(() => []);
    s.center = ['red'];
    s.centerHasFirstMarker = false;
    s.activePlayerIndex = 1;
    const player = s.players[0];
    player.wall[2][0] = player.wall[3][1] = player.wall[4][2] = 'blue';
    player.wall[0][3] = player.wall[1][3] = 'black';
    player.patternLines[0] = { capacity: 1, color: 'blue', count: 1 };
    player.patternLines[1] = { capacity: 2, color: 'blue', count: 2 };
    player.floor = ['teal'];
    const recap = applyDraftMove(s, { source: { kind: 'center' }, color: 'red', target: { kind: 'floor' } });

    const shown = buildRoundFrames(recap, s).map(({ kind, state: { players: [p] } }) => ({
      kind,
      wall: p.wall[0][4],
      line: p.patternLines[1].count,
      floor: p.floor,
    }));
    expect(shown).toEqual([
      { kind: 'before', wall: null, line: 2, floor: ['teal'] },
      { kind: 'tiles', wall: 'blue', line: 2, floor: ['teal'] },
      { kind: 'tiles', wall: 'blue', line: 0, floor: ['teal', 'blue', 'blue'] },
      { kind: 'floor', wall: 'blue', line: 0, floor: ['teal', 'blue', 'blue'] },
    ]);
    expect(recap.log.some((e) => e.textEn.includes('fell to the Floor'))).toBe(true);
  });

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
        expect(last.players.map((p) => p.floor)).toEqual(summaries.map((s) => s.floorItems));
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
