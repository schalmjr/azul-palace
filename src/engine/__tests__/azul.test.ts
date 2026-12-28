import { describe, expect, it } from 'vitest';
import {
  applyDraftMove,
  applyWallColumnChoice,
  continueFromRoundRecap,
  createNewGame,
  createTutorialGame,
  FUN_BOT_NAMES,
  pickBotNames,
} from '../gameReducer';
import { chooseAIMove, getCoachSuggestion } from '../ai';
import {
  calculateFinalBonuses,
  calculateFloorPenalty,
  checkPatternLineLegality,
  determineWinners,
  getLegalDraftMoves,
  previewDraftMove,
  rankFinalScores,
  scoreWallPlacement,
} from '../rules';
import { FACTORY_COUNT_BY_PLAYERS, STANDARD_WALL } from '../constants';
import type { TileColor } from '../../types/game';

describe('Azul Palace Rules & Engine', () => {
  it('deals exact factory counts for 2, 3, and 4 players from a 100-tile bag', () => {
    for (const playerCount of [2, 3, 4] as const) {
      const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount, seed: 42 });
      const expectedFactories = FACTORY_COUNT_BY_PLAYERS[playerCount];
      expect(state.factories).toHaveLength(expectedFactories);
      expect(state.factories.every((f) => f.length === 4)).toBe(true);
      expect(state.bag.length).toBe(100 - expectedFactories * 4);
      expect(state.centerHasFirstMarker).toBe(true);
    }
  });

  it('spills leftover factory tiles to the Center and awards First Player Marker to first Center drafter', () => {
    const state = createTutorialGame();
    // Factory 0 is ['blue', 'blue', 'yellow', 'red']
    const afterFactory = applyDraftMove(state, {
      source: { kind: 'factory', index: 0 },
      color: 'blue',
      target: { kind: 'line', row: 1 }, // capacity 2 -> exact fit!
    });

    expect(afterFactory.factories[0]).toHaveLength(0);
    expect(afterFactory.center.sort()).toEqual(['red', 'yellow']);
    expect(afterFactory.players[0].patternLines[1]).toEqual({ capacity: 2, color: 'blue', count: 2 });
    expect(afterFactory.players[0].floor).toHaveLength(0);

    // Player 2 drafts 'red' from Center -> must receive First Player Marker!
    const afterCenter = applyDraftMove(afterFactory, {
      source: { kind: 'center' },
      color: 'red',
      target: { kind: 'line', row: 0 },
    });

    expect(afterCenter.centerHasFirstMarker).toBe(false);
    expect(afterCenter.players[1].hasFirstMarker).toBe(true);
    expect(afterCenter.players[1].floor).toEqual(['first']);
    expect(afterCenter.center).toEqual(['yellow']);
  });

  it('handles pattern line overflow onto Floor Line and calculates exact penalties', () => {
    expect(calculateFloorPenalty(0, 'standard')).toBe(0);
    expect(calculateFloorPenalty(1, 'standard')).toBe(1);
    expect(calculateFloorPenalty(2, 'standard')).toBe(2);
    expect(calculateFloorPenalty(3, 'standard')).toBe(4);
    expect(calculateFloorPenalty(5, 'standard')).toBe(8);
    expect(calculateFloorPenalty(7, 'standard')).toBe(14);
    expect(calculateFloorPenalty(9, 'standard')).toBe(14); // capped at 7 slots

    const state = createTutorialGame();
    // Factory 2 has 3 yellow tiles; place on Row 0 (capacity 1) -> 1 placed, 2 overflow to Floor
    const preview = previewDraftMove(state, 0, {
      source: { kind: 'factory', index: 2 },
      color: 'yellow',
      target: { kind: 'line', row: 0 },
    });
    expect(preview.legal).toBe(true);
    expect(preview.placedOnLine).toBe(1);
    expect(preview.overflowToFloor).toBe(2);
    expect(preview.floorPenaltyDelta).toBe(2);

    const next = applyDraftMove(state, {
      source: { kind: 'factory', index: 2 },
      color: 'yellow',
      target: { kind: 'line', row: 0 },
    });
    expect(next.players[0].patternLines[0].count).toBe(1);
    expect(next.players[0].floor).toEqual(['yellow', 'yellow']);
  });

  it('scores isolated, single-axis, and cross-intersection wall placements accurately', () => {
    const wall: (TileColor | null)[][] = Array.from({ length: 5 }, () => Array(5).fill(null));
    // Isolated tile at (2,2) -> 1 pt
    wall[2][2] = 'blue';
    expect(scoreWallPlacement(wall, 2, 2, 'standard').points).toBe(1);

    // Horizontal neighbor at (2,3) -> 2 pts
    wall[2][3] = 'yellow';
    expect(scoreWallPlacement(wall, 2, 3, 'standard').points).toBe(2);

    // Vertical neighbor at (1,2) -> 2 pts
    wall[1][2] = 'blue';
    expect(scoreWallPlacement(wall, 1, 2, 'standard').points).toBe(2);

    // Intersection at (1,3): touches (1,2) horizontally (run=2) AND (2,3) vertically (run=2) -> 2 + 2 = 4 pts!
    wall[1][3] = 'red';
    const cross = scoreWallPlacement(wall, 1, 3, 'standard');
    expect(cross.horizontalRun).toBe(2);
    expect(cross.verticalRun).toBe(2);
    expect(cross.points).toBe(4);
  });

  it('lets a player whose Floor is full take the First Player marker and start the next round', () => {
    const state = createNewGame({ mode: 'pass_and_play', variant: 'standard', playerCount: 2, seed: 4 });
    state.factories = state.factories.map(() => []);
    state.center = ['red'];
    state.activePlayerIndex = 1;
    state.players[1].floor = Array(7).fill('blue');
    const recap = applyDraftMove(state, { source: { kind: 'center' }, color: 'red', target: { kind: 'line', row: 0 } });
    expect(recap.lastRoundRecap).toMatchObject({ nextFirstPlayerIndex: 1 });
    expect(recap.lastRoundRecap!.summaries[1]).toMatchObject({ tookFirstMarker: true, floorPenalty: 14 });
    expect(recap.lastRoundRecap!.summaries[1].floorItems).not.toContain('first');
    expect(continueFromRoundRecap(recap).activePlayerIndex).toBe(1);
  });

  it('blocks placing a color on a pattern line if that color is already tiled on that wall row', () => {
    const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 7 });
    state.players[0].wall[0][0] = STANDARD_WALL[0][0]; // 'blue'
    const check = checkPatternLineLegality(state.players[0], 'standard', 0, 'blue');
    expect(check.legal).toBe(false);
    if (!check.legal) expect(check.reason).toBe('wall_has_color');
  });

  it('completes a full AI vs AI match cleanly without losing tiles or breaking invariants', () => {
    let state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 12345 });
    let safety = 0;

    while (state.phase !== 'game_over' && safety < 500) {
      safety++;
      if (state.phase === 'drafting') {
        const legal = getLegalDraftMoves(state, state.activePlayerIndex);
        expect(legal.length).toBeGreaterThan(0);
        const advice = getCoachSuggestion(state);
        expect(advice).not.toBeNull();
        const move = chooseAIMove(state, 'master');
        expect(move).not.toBeNull();
        state = applyDraftMove(state, move!);
      } else if (state.phase === 'round_recap') {
        state = continueFromRoundRecap(state);
      } else if (state.phase === 'wall_choice' && state.pendingWallChoice) {
        state = applyWallColumnChoice(state, state.pendingWallChoice.legalCols[0]);
      }
    }

    expect(state.phase).toBe('game_over');
    expect(state.finalBonuses).toHaveLength(2);
    expect(state.winnerIndices.length).toBeGreaterThanOrEqual(1);
    // Total tile conservation across wall + pattern lines + bag + lid + factories + center == 100
    let totalTiles = state.bag.length + state.lid.length + state.center.length;
    for (const f of state.factories) totalTiles += f.length;
    for (const p of state.players) {
      for (const l of p.patternLines) totalTiles += l.count;
      for (const row of p.wall) for (const cell of row) if (cell) totalTiles++;
      for (const fl of p.floor) if (fl !== 'first') totalTiles++;
    }
    expect(totalTiles).toBe(100);
  }, 30_000);

  it('computes end-game bonuses (+2 row, +7 col, +10 color) and breaks ties by completed rows', () => {
    const state = createNewGame({ mode: 'pass_and_play', variant: 'standard', playerCount: 2, seed: 99 });
    // Give Player 0 one complete row (+2) and one complete col (+7)
    for (let c = 0; c < 5; c++) state.players[0].wall[0][c] = STANDARD_WALL[0][c];
    for (let r = 0; r < 5; r++) state.players[0].wall[r][0] = STANDARD_WALL[r][0];
    state.players[0].score = 20;

    const bonus0 = calculateFinalBonuses(state.players[0], 0, 'standard');
    expect(bonus0.completedRows).toBe(1);
    expect(bonus0.completedCols).toBe(1);
    expect(bonus0.rowBonus).toBe(2);
    expect(bonus0.colBonus).toBe(7);
    expect(bonus0.totalScore).toBe(29);

    // Tie-breaker test: same score (50), Player 1 has 2 complete rows vs Player 0's 1 complete row
    state.players[0].score = 50;
    state.players[1].score = 50;
    for (let c = 0; c < 5; c++) {
      state.players[1].wall[0][c] = STANDARD_WALL[0][c];
      state.players[1].wall[1][c] = STANDARD_WALL[1][c];
    }
    expect(determineWinners(state.players)).toEqual([1]);
  });

  it('ranks final scores the way it picks the winner', () => {
    const state = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 3, seed: 1 });
    const scores = [
      [50, 1],
      [50, 2],
      [61, 0],
    ].map(([totalScore, completedRows], idx) => ({
      ...calculateFinalBonuses(state.players[idx], idx, 'standard'),
      totalScore,
      completedRows,
    }));
    expect(rankFinalScores(scores).map((b) => b.playerIndex)).toEqual([2, 1, 0]);
  });

  it('supports Gray Artisan Variant wall with freeform non-repeating column selection', () => {
    let state = createNewGame({ mode: 'pass_and_play', variant: 'variant', playerCount: 2, seed: 321 });
    // Finish a round via AI choices and ensure wall_choice pauses cleanly for human players
    let sawWallChoice = false;
    let steps = 0;
    while (state.phase !== 'round_recap' && state.phase !== 'game_over' && steps < 100) {
      steps++;
      if (state.phase === 'drafting') {
        const move = chooseAIMove(state, 'artisan')!;
        state = applyDraftMove(state, move);
      } else if (state.phase === 'wall_choice' && state.pendingWallChoice) {
        sawWallChoice = true;
        expect(state.pendingWallChoice.legalCols.length).toBeGreaterThan(1);
        state = applyWallColumnChoice(state, state.pendingWallChoice.legalCols[0]);
      }
    }
    expect(sawWallChoice).toBe(true);
    expect(state.phase).toBe('round_recap');
  });

  it('assigns unique, deterministic, fun bot names without colliding with player names', () => {
    const first = pickBotNames(3, 1234);
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);
    expect(pickBotNames(3, 1234)).toEqual(first);
    first.forEach((name) => expect(FUN_BOT_NAMES).toContain(name));

    const withoutTaken = pickBotNames(3, 1234, [first[0]]);
    expect(withoutTaken).not.toContain(first[0]);
    expect(new Set(withoutTaken).size).toBe(3);

    const solo = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 4, seed: 42 });
    const botNames = solo.players.slice(1).map((p) => p.name);
    expect(new Set(botNames).size).toBe(3);
    botNames.forEach((name) => expect(FUN_BOT_NAMES).toContain(name));

    const tutorial = createTutorialGame();
    expect(FUN_BOT_NAMES).toContain(tutorial.players[1].name);
  });
});
