import { describe, expect, it } from 'vitest';
import type { DraftMove, GameExpansions, GameState, Tile, WallVariant } from '../../types/game';
import {
  applyDoubleChoice,
  applyDraftMove,
  applyFactorySplit,
  applyWallColumnChoice,
  continueFromRoundRecap,
  createNewGame,
} from '../gameReducer';
import {
  chooseAIDoubleChoice,
  chooseAIFactorySplit,
  chooseAIMove,
  chooseAIWallCol,
  evaluateMove,
  getCoachSuggestion,
} from '../ai';
import { createFullBag, TILE_COLORS, WALL_SIZE } from '../constants';
import {
  calculateFinalBonuses,
  checkPatternLineLegality,
  getCompletedColors,
  getLegalDraftMoves,
  getLegalWallCols,
  previewDraftMove,
} from '../rules';
import { buildReplaySteps, recordAction, startReplayLog } from '../replay';
import { buildRoundFrames } from '../roundPlayback';
import { searchBestMove } from '../search';
import { isValidGameState, sanitizeBundle } from '../storage';
import { isLegalOnlineDeal, isLegalTransition } from '../verify';

function countAllTiles(state: GameState): { total: number; jokers: number } {
  let total = state.bag.length + state.lid.length + state.center.length;
  let jokers =
    state.bag.filter((t) => t === 'joker').length +
    state.lid.filter((t) => t === 'joker').length +
    state.center.filter((t) => t === 'joker').length;

  for (const f of state.factories) {
    total += f.length;
    jokers += f.filter((t) => t === 'joker').length;
  }
  if (state.pendingFactorySplit) {
    total += state.pendingFactorySplit.remaining.length;
    jokers += state.pendingFactorySplit.remaining.filter((t) => t === 'joker').length;
  }
  for (const p of state.players) {
    for (const l of p.patternLines) {
      total += l.count;
      jokers += l.jokerCount ?? (l.color === 'joker' ? l.count : 0);
    }
    for (const row of p.wall) {
      for (const cell of row) {
        if (cell !== null) {
          total++;
          if (cell === 'joker') jokers++;
        }
      }
    }
    for (const item of p.floor) {
      if (item !== 'first') {
        total++;
        if (item === 'joker') jokers++;
      }
    }
    if (p.floorShield && p.floorShield !== 'ready' && p.floorShield !== 'first') {
      total++;
      if (p.floorShield === 'joker') jokers++;
    }
  }
  return { total, jokers };
}

function stepGame(state: GameState, difficulty: 'artisan' | 'master' = 'artisan'): GameState {
  switch (state.phase) {
    case 'drafting': {
      const move = chooseAIMove(state, difficulty)!;
      expect(move).not.toBeNull();
      return applyDraftMove(state, move);
    }
    case 'factory_split': {
      const split = chooseAIFactorySplit(state, state.pendingFactorySplit!);
      return applyFactorySplit(state, split);
    }
    case 'double_choice': {
      const pending = state.pendingDoubleChoice!;
      const chosen = chooseAIDoubleChoice(state, pending.playerIndex, pending.options, false);
      return applyDoubleChoice(state, chosen);
    }
    case 'wall_choice': {
      const pending = state.pendingWallChoice!;
      const line = state.players[pending.playerIndex].patternLines[pending.row];
      const isJoker = (line.jokerCount ?? 0) > 0 || pending.color === 'joker';
      const col = chooseAIWallCol(state, pending.playerIndex, pending.row, pending.color, pending.legalCols, difficulty, isJoker);
      return applyWallColumnChoice(state, col, false);
    }
    case 'round_recap':
      return continueFromRoundRecap(state);
    default:
      return state;
  }
}

describe('Official Azul Expansions', () => {
  describe('Joker Tiles', () => {
    it('replaces 5 tiles for 2 players and 10 tiles for 3-4 players while keeping 100 total tiles', () => {
      const bag2 = createFullBag(2, true);
      expect(bag2).toHaveLength(100);
      expect(bag2.filter((t) => t === 'joker')).toHaveLength(5);
      for (const c of TILE_COLORS) expect(bag2.filter((t) => t === c)).toHaveLength(19);

      const bag3 = createFullBag(3, true);
      expect(bag3).toHaveLength(100);
      expect(bag3.filter((t) => t === 'joker')).toHaveLength(10);
      for (const c of TILE_COLORS) expect(bag3.filter((t) => t === c)).toHaveLength(18);

      const bag4 = createFullBag(4, true);
      expect(bag4).toHaveLength(100);
      expect(bag4.filter((t) => t === 'joker')).toHaveLength(10);
    });

    it('supports drafting color+joker combos, placing jokers rightmost, and locking out standard wall color occupied by a joker', () => {
      let state = createNewGame({
        mode: 'pass_and_play',
        variant: 'standard',
        expansions: { jokerTiles: true },
        playerCount: 2,
        seed: 42,
      });

      // Set up a deterministic single-factory end-of-round position
      state = {
        ...state,
        factories: [['blue', 'blue', 'joker', 'red'], [], [], [], []],
        center: [],
        centerHasFirstMarker: false,
      };

      const moves = getLegalDraftMoves(state);
      expect(moves.some((m) => m.color === 'blue' && m.withJokers && m.target.kind === 'line' && m.target.row === 2)).toBe(true);
      expect(moves.some((m) => m.color === 'joker' && !m.withJokers && m.target.kind === 'line' && m.target.row === 0)).toBe(true);

      // Player 0 takes 2 blue + 1 joker onto Row 3 (capacity 3)
      const comboMove: DraftMove = {
        source: { kind: 'factory', index: 0 },
        color: 'blue',
        withJokers: true,
        target: { kind: 'line', row: 2 },
      };
      const afterCombo = applyDraftMove(state, comboMove);
      expect(isLegalTransition(state, afterCombo)).toBe(true);
      expect(afterCombo.players[0].patternLines[2]).toEqual({
        capacity: 3,
        color: 'blue',
        count: 3,
        jokerCount: 1,
      });
      // Leftover red spilled to Center
      expect(afterCombo.center).toEqual(['red']);

      // Player 1 takes the last red tile -> triggers wall-tiling!
      const afterLast = applyDraftMove(afterCombo, {
        source: { kind: 'center' },
        color: 'red',
        target: { kind: 'line', row: 0 },
      });
      expect(afterLast.phase).toBe('round_recap');
      // On Standard Wall, row 2 blue col is index 2 -> Joker MUST sit on (2, 2)!
      expect(afterLast.players[0].wall[2][2]).toBe('joker');
      // The 2 leftover blue tiles from Row 3 went to lid (joker went to wall)
      expect(afterLast.lid.slice(-2)).toEqual(['blue', 'blue']);

      // Official Joker lockout rule: blue is now permanently blocked on Row 3 because a Joker occupies blue's space!
      const nextRound = continueFromRoundRecap(afterLast);
      expect(checkPatternLineLegality(nextRound.players[0], 'standard', 2, 'blue')).toEqual({
        legal: false,
        reason: 'wall_has_color',
      });
      // Other open colors on Row 3 are still legal
      expect(checkPatternLineLegality(nextRound.players[0], 'standard', 2, 'red')).toEqual({ legal: true });
    });

    it('pauses in wall_choice for a joker-only line on Standard Wall and never counts jokers toward 5-color sets', () => {
      let state = createNewGame({
        mode: 'pass_and_play',
        variant: 'standard',
        expansions: { jokerTiles: true },
        playerCount: 2,
        seed: 7,
      });
      state = {
        ...state,
        factories: [[], [], [], [], []],
        center: ['joker'],
        centerHasFirstMarker: false,
      };
      const wallChoiceState = applyDraftMove(state, {
        source: { kind: 'center' },
        color: 'joker',
        target: { kind: 'line', row: 0 },
      });
      expect(wallChoiceState.phase).toBe('wall_choice');
      expect(wallChoiceState.pendingWallChoice?.legalCols).toEqual([0, 1, 2, 3, 4]);

      const placed = applyWallColumnChoice(wallChoiceState, 3);
      expect(placed.phase).toBe('round_recap');
      expect(placed.players[0].wall[0][3]).toBe('joker');

      // 4 blue tiles + 1 joker on blue's space MUST NOT award 5-of-a-color bonus!
      const wallWith4Blue1Joker: (Tile | null)[][] = [
        ['blue', null, null, null, null],
        [null, 'blue', null, null, null],
        [null, null, 'blue', null, null],
        [null, null, null, 'blue', null],
        [null, null, null, null, 'joker'],
      ];
      expect(getCompletedColors(wallWith4Blue1Joker)).toEqual([]);
      const bonus = calculateFinalBonuses(
        { ...placed.players[0], wall: wallWith4Blue1Joker, score: 10 },
        0,
        'standard'
      );
      expect(bonus.colorBonus).toBe(0);
    });

    it('allows multiple jokers in the same row and column on Gray Wall', () => {
      const grayWall: (Tile | null)[][] = [
        ['joker', 'joker', null, null, null],
        ['joker', null, null, null, null],
        [null, null, null, null, null],
        [null, null, null, null, null],
        [null, null, null, null, null],
      ];
      expect(getLegalWallCols(grayWall, 'variant', 0, 'joker', true)).toEqual([2, 3, 4]);
      expect(getLegalWallCols(grayWall, 'variant', 1, 'joker', true)).toEqual([1, 2, 3, 4]);
    });
  });

  describe('Special Factories (Master Chocolatier)', () => {
    it('flips exactly playerCount special coasters per round and passes isLegalOnlineDeal', () => {
      for (const playerCount of [2, 3, 4] as const) {
        const names = Array.from({ length: playerCount }, (_, i) => `P${i + 1}`);
        const game = createNewGame({
          mode: 'online',
          variant: 'standard',
          expansions: { specialFactories: true },
          playerCount,
          playerNames: names,
          coachEnabled: false,
          seed: 100 + playerCount,
        });
        expect(game.factorySpecials).toHaveLength(game.factories.length);
        const activeCount = game.factorySpecials!.filter((s) => s !== null).length;
        expect(activeCount).toBe(playerCount);
        expect(countAllTiles(game)).toEqual({ total: 100, jokers: 0 });
        expect(isLegalOnlineDeal(game, 'standard', names, { specialFactories: true })).toBe(true);
      }
    });

    it('enforces SF 3 (Keep), SF 4 (Split to Neighbors), and SF 5 (Floor Shield at 0 penalty)', () => {
      const base = createNewGame({
        mode: 'pass_and_play',
        variant: 'standard',
        expansions: { specialFactories: true },
        playerCount: 2,
        seed: 55,
      });

      // Test SF 3 (Keep): leftovers stay on factory instead of Center
      const keepState: GameState = {
        ...base,
        factories: [['blue', 'blue', 'red', 'yellow'], ['black'], [], [], []],
        factorySpecials: [{ kind: 'keep' }, null, null, null, null],
        center: [],
        centerHasFirstMarker: true,
      };
      const afterKeep = applyDraftMove(keepState, {
        source: { kind: 'factory', index: 0 },
        color: 'blue',
        target: { kind: 'line', row: 1 },
      });
      expect(afterKeep.factories[0]).toEqual(['red', 'yellow']);
      expect(afterKeep.center).toEqual([]);
      expect(isLegalTransition(keepState, afterKeep)).toBe(true);

      // Test SF 4 (Split): human pauses in factory_split and splits groups to left/right neighbors
      const splitState: GameState = {
        ...base,
        factories: [['black'], ['blue', 'red', 'red', 'yellow'], [], [], []],
        factorySpecials: [null, { kind: 'split' }, null, null, null],
        center: [],
      };
      const afterSplitDraft = applyDraftMove(splitState, {
        source: { kind: 'factory', index: 1 },
        color: 'blue',
        target: { kind: 'line', row: 0 },
      });
      expect(afterSplitDraft.phase).toBe('factory_split');
      expect(afterSplitDraft.pendingFactorySplit).toEqual({
        playerIndex: 0,
        factoryIndex: 1,
        leftIndex: 0,
        rightIndex: 2,
        remaining: ['red', 'red', 'yellow'],
      });
      expect(isLegalTransition(splitState, afterSplitDraft)).toBe(true);

      const afterSplitResolved = applyFactorySplit(afterSplitDraft, { red: 'left', yellow: 'right' });
      expect(afterSplitResolved.phase).toBe('drafting');
      expect(afterSplitResolved.factories[0]).toEqual(['black', 'red', 'red']);
      expect(afterSplitResolved.factories[2]).toEqual(['yellow']);
      expect(afterSplitResolved.center).toEqual([]);
      expect(afterSplitResolved.activePlayerIndex).toBe(1);
      expect(isLegalTransition(afterSplitDraft, afterSplitResolved)).toBe(true);

      // Test SF 5 (Floor Shield): absorbs first floor item (overflow OR 1st marker) at 0 penalty, consumed once
      const shieldState: GameState = {
        ...base,
        factories: [['blue', 'blue', 'red', 'yellow'], [], [], [], []],
        factorySpecials: [{ kind: 'floor_shield' }, null, null, null, null],
        center: [],
        centerHasFirstMarker: true,
      };
      // Draft 2 blues onto Row 1 (cap 1): 1 overflows -> absorbed by Floor Shield at 0 penalty!
      const preview = previewDraftMove(shieldState, 0, {
        source: { kind: 'factory', index: 0 },
        color: 'blue',
        target: { kind: 'line', row: 0 },
      });
      expect(preview.overflowToFloor).toBe(1);
      expect(preview.floorPenaltyDelta).toBe(0);

      const afterShield = applyDraftMove(shieldState, {
        source: { kind: 'factory', index: 0 },
        color: 'blue',
        target: { kind: 'line', row: 0 },
      });
      expect(afterShield.factorySpecials![0]).toBeNull(); // Consumed for the round
      expect(afterShield.players[0].floor).toEqual([]);
      expect(afterShield.players[0].floorShield).toBe('blue');
      expect(isLegalTransition(shieldState, afterShield)).toBe(true);
    });
  });

  describe('Double-Score Markers', () => {
    it('resolves wall-tiling clockwise from firstPlayerIndex, doubles score once per player, and stacks with Crystal ×2', () => {
      const base = createNewGame({
        mode: 'pass_and_play',
        variant: 'standard',
        expansions: { doubleScoreMarkers: true },
        playerCount: 2,
        seed: 77,
      });
      expect(base.doubleMarkers).toEqual([...TILE_COLORS]);

      // Give BOTH players a completed blue line, with Player 1 as firstPlayerIndex -> Player 1 gets first dibs!
      const preEnd: GameState = {
        ...base,
        firstPlayerIndex: 1,
        activePlayerIndex: 0,
        factories: [[], [], [], [], []],
        center: ['blue'],
        centerHasFirstMarker: false,
        players: base.players.map((p, idx) => ({
          ...p,
          patternLines: p.patternLines.map((l, r) =>
            idx === 1 && r === 0 ? { capacity: 1, color: 'blue', count: 1 } : l
          ),
        })),
      };
      // Player 0 drafts the last blue tile onto Row 1 (cap 1) -> wall-tiling starts with Player 1!
      const doublePrompt1 = applyDraftMove(preEnd, {
        source: { kind: 'center' },
        color: 'blue',
        target: { kind: 'line', row: 0 },
      });
      expect(doublePrompt1.phase).toBe('double_choice');
      expect(doublePrompt1.pendingDoubleChoice?.playerIndex).toBe(1);
      expect(isLegalTransition(preEnd, doublePrompt1)).toBe(true);

      // Player 1 claims the Blue ×2 marker (1 pt -> 2 pts)
      const afterP1 = applyDoubleChoice(doublePrompt1, 0);
      expect(isLegalTransition(doublePrompt1, afterP1)).toBe(true);
      // Blue marker is now gone, so Player 0 does NOT get prompted for Blue and round finishes immediately!
      expect(afterP1.phase).toBe('round_recap');
      expect(afterP1.doubleMarkers).not.toContain('blue');
      expect(afterP1.players[1].usedDoubleMarker).toBe(true);
      expect(afterP1.players[1].score).toBe(2);
      expect(afterP1.players[0].usedDoubleMarker).toBeUndefined();
      expect(afterP1.players[0].score).toBe(1);

      // Verify stacking with Crystal ×2 space (row 0, col 3 is printed black ×2 on crystal_double)
      const crystal = createNewGame({
        mode: 'pass_and_play',
        variant: 'crystal_double',
        expansions: { doubleScoreMarkers: true },
        playerCount: 2,
        seed: 88,
      });
      const crystalPre: GameState = {
        ...crystal,
        factories: [[], [], [], [], []],
        center: ['black'],
        centerHasFirstMarker: false,
      };
      const crystalChoice = applyDraftMove(crystalPre, {
        source: { kind: 'center' },
        color: 'black',
        target: { kind: 'line', row: 0 },
      });
      expect(crystalChoice.phase).toBe('wall_choice');
      // Place black on printed black ×2 space (row 0, col 3) WITH Double-Score Marker -> 1 × 2 × 2 = 4 pts!
      const crystalPlaced = applyWallColumnChoice(crystalChoice, 3, true);
      expect(isLegalTransition(crystalChoice, crystalPlaced)).toBe(true);
      expect(crystalPlaced.phase).toBe('round_recap');
      expect(crystalPlaced.players[0].score).toBe(4);
      expect(crystalPlaced.players[0].usedDoubleMarker).toBe(true);
      expect(crystalPlaced.doubleMarkers).not.toContain('black');
    });
  });

  describe('Combined Expansions — Full Matches, Invariants, Search, Replay, Playback & Storage', () => {
    const ALL_EXPANSIONS: GameExpansions = {
      jokerTiles: true,
      specialFactories: true,
      doubleScoreMarkers: true,
    };

    it.each(['standard', 'variant', 'crystal_double', 'crystal_bonus'] as WallVariant[])(
      'completes a full verified %s match with all 3 expansions, preserving 100 tiles, valid storage, replay, and playback',
      (variant) => {
        let state = createNewGame({
          mode: 'pass_and_play',
          variant,
          expansions: ALL_EXPANSIONS,
          playerCount: 2,
          seed: 2026 + variant.length,
        });
        let replay = startReplayLog(state);
        expect(isValidGameState(state)).toBe(true);
        expect(countAllTiles(state)).toEqual({ total: 100, jokers: 5 });

        let steps = 0;
        while (state.phase !== 'game_over' && steps < 500) {
          const prev = state;
          state = stepGame(state, 'artisan');
          expect(isValidGameState(state)).toBe(true);
          expect(isLegalTransition(prev, state)).toBe(true);
          expect(countAllTiles(state)).toEqual({ total: 100, jokers: 5 });
          if (state.phase === 'round_recap') {
            const frames = buildRoundFrames(state, prev);
            expect(frames.length).toBeGreaterThanOrEqual(1);
          }
          replay = recordAction(replay, prev, state);
          steps++;
        }

        expect(state.phase).toBe('game_over');
        expect(state.finalBonuses).toHaveLength(2);
        expect(state.winnerIndices.length).toBeGreaterThanOrEqual(1);

        // Full match replays deterministically to the exact final score!
        const rebuilt = buildReplaySteps(replay);
        expect(rebuilt).not.toBeNull();
        expect(rebuilt![rebuilt!.length - 1].after.players.map((p) => p.score)).toEqual(
          state.players.map((p) => p.score)
        );
      }
    );

    it('runs Master search & Coach suggestions cleanly on a 3-player combined-expansion board', () => {
      const state = createNewGame({
        mode: 'solo',
        variant: 'standard',
        expansions: ALL_EXPANSIONS,
        playerCount: 3,
        aiDifficulty: 'master',
        seed: 909,
      });
      expect(countAllTiles(state)).toEqual({ total: 100, jokers: 10 });
      const searchRes = searchBestMove(state, { maxNodes: 4_000 });
      expect(searchRes).not.toBeNull();
      const next = applyDraftMove(state, searchRes!.move);
      expect(next).not.toBe(state);
      expect(countAllTiles(next)).toEqual({ total: 100, jokers: 10 });

      const coach = getCoachSuggestion(state);
      expect(coach).not.toBeNull();
      expect(coach!.reasonEn.length).toBeGreaterThan(10);
      expect(coach!.reasonPt.length).toBeGreaterThan(10);
    });

    it('keeps non-expansion GameState completely free of expansion fields for 100% backward compatibility', () => {
      const classic = createNewGame({
        mode: 'solo',
        variant: 'standard',
        playerCount: 2,
        seed: 12345,
      });
      const json = JSON.parse(JSON.stringify(classic)) as Record<string, unknown>;
      expect('expansions' in json).toBe(false);
      expect('factorySpecials' in json).toBe(false);
      expect('doubleMarkers' in json).toBe(false);
      expect('pendingFactorySplit' in json).toBe(false);
      expect('pendingDoubleChoice' in json).toBe(false);
      expect(classic.players[0].floorShield).toBeUndefined();
      expect(classic.players[0].usedDoubleMarker).toBeUndefined();
      expect(classic.players[0].patternLines.every((l) => l.jokerCount === undefined)).toBe(true);
      expect(WALL_SIZE).toBe(5);
    });

    it('covers review-fix edge cases (Joker partial-line eval, 7+ tile Special Factory search, tightened storage validation)', () => {
      // 1. Artisan AI evaluates adding a Joker to a partial Blue line using Blue's wall col (col 0 on row 0 / col 1 on row 1)
      const base = createNewGame({
        mode: 'solo',
        variant: 'standard',
        expansions: { jokerTiles: true },
        playerCount: 2,
        seed: 515,
      });
      const partialState: GameState = {
        ...base,
        factories: [['joker'], [], [], [], []],
        center: [],
        players: base.players.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                patternLines: p.patternLines.map((l, r) =>
                  r === 1 ? { ...l, color: 'blue', count: 1 } : r === 2 ? { ...l, color: 'blue', count: 1 } : l
                ),
              }
            : p
        ),
      };
      // Row 2 has blue at col 2 (center column bonus = 0.9), while row 1 has blue at col 1 (0.45);
      // completing row 1 (+1 wall pt) vs partial row 2 both evaluate deterministically without throwing.
      const s1 = evaluateMove(partialState, 0, { source: { kind: 'factory', index: 0 }, color: 'joker', target: { kind: 'line', row: 1 } }, 'artisan');
      const s2 = evaluateMove(partialState, 0, { source: { kind: 'factory', index: 0 }, color: 'joker', target: { kind: 'line', row: 2 } }, 'artisan');
      expect(s1).toBeGreaterThan(s2);

      // 2. Search distinguishes 1 blue ([1,0,0,0,0]) from 7 yellow ([0,7,0,0,0]) without base-7 hash collision
      const crowdedSpecial: GameState = {
        ...base,
        expansions: { specialFactories: true },
        factorySpecials: [{ kind: 'extra_tile' }, { kind: 'magnet', color: 'yellow' }, null, null, null],
        factories: [['blue'], ['yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow'], [], [], []],
        center: [],
        players: base.players.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                score: 20,
                // Standard Wall row 4 col 0 is yellow; rows 0..3 col 0 are filled so completing row 4 scores +5 +7 col bonus!
                wall: p.wall.map((row, r) => row.map((_, c) => (c === 0 && r < 4 ? 'red' : null))),
                patternLines: p.patternLines.map((l, r) => (r < 4 ? { ...l, color: 'black', count: l.capacity } : l)),
              }
            : p
        ),
      };
      const best = searchBestMove(crowdedSpecial, { maxNodes: 1_000 });
      expect(best).not.toBeNull();
      expect(best!.move.source).toEqual({ kind: 'factory', index: 1 });
      expect(best!.move.color).toBe('yellow');

      // 3. Storage rejects joker-only line with mismatched jokerCount and wall replay with non-boolean useDouble
      const badJokerLine: GameState = {
        ...base,
        players: base.players.map((p, idx) =>
          idx === 0
            ? { ...p, patternLines: p.patternLines.map((l, r) => (r === 1 ? { ...l, color: 'joker', count: 2, jokerCount: 1 } : l)) }
            : p
        ),
      };
      expect(isValidGameState(badJokerLine)).toBe(false);

      const badReplayBundle = sanitizeBundle({
        state: base,
        history: [],
        replay: {
          start: base,
          actions: [{ at: 1, action: { kind: 'wall', col: 0, useDouble: 'yes' } }],
        },
      });
      expect(badReplayBundle).not.toBeNull();
      expect(badReplayBundle!.replay).toBeUndefined();
    });
  });
});
