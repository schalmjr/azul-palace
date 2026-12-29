import { describe, expect, it } from 'vitest';
import {
  createEmptyStars,
  getSpaceCost,
  getWildColorForRound,
  SP_ALL_STARS,
  SP_BONUS_SPACES,
  SP_OUTER_STARS,
  SP_STAR_COMPLETE_BONUS,
  SP_TILE_COLORS,
  SP_TOTAL_TILES,
  SP_WILD_ORDER,
} from '../board';
import {
  computeFinalBreakdown,
  countTileColors,
  countTotalSpTiles,
  getAllowedColorsForStar,
  getLegalDraftMoves,
  getValidWildCounts,
  previewDraftOutcome,
  scoreStarPlacement,
} from '../rules';
import {
  applySpDraft,
  applySpPass,
  applySpPickBonus,
  applySpPlace,
  createSummerPavilionGame,
} from '../reducer';
import {
  chooseSpAIBonusPick,
  chooseSpAIDraft,
  chooseSpAIPlaceOrPass,
  getSpCoachAdvice,
} from '../ai';
import { isValidSpState } from '../storage';
import type { SpGameState, SpTileColor } from '../types';

function makeBaseTestState(boardSide: 'colored' | 'monochrome' = 'colored', seed = 42): SpGameState {
  return createSummerPavilionGame({
    mode: 'solo',
    boardSide,
    playerCount: 2,
    aiDifficulty: 'artisan',
    privacyHandoff: false,
    coachEnabled: true,
    seed,
  });
}

describe('Azul: Summer Pavilion — Setup & Board Geometry', () => {
  it('initializes 132 tiles, 10 supply, 5/7/9 factories, and starting score 5', () => {
    for (const [playerCount, expectedFactories] of [
      [2, 5],
      [3, 7],
      [4, 9],
    ] as const) {
      const state = createSummerPavilionGame({
        mode: 'solo',
        boardSide: 'colored',
        playerCount,
        aiDifficulty: 'artisan',
        privacyHandoff: false,
        coachEnabled: true,
        seed: 100 + playerCount,
      });

      expect(state.factories).toHaveLength(expectedFactories);
      expect(state.factories.every((f) => f.length === 4)).toBe(true);
      expect(state.supply).toHaveLength(10);
      expect(state.supply.every((t) => t !== null)).toBe(true);
      expect(state.center).toHaveLength(0);
      expect(state.centerHasFirstPlayerToken).toBe(true);
      expect(state.round).toBe(1);
      expect(state.phase).toBe('draft');
      expect(state.players.every((p) => p.score === 5)).toBe(true);
      expect(countTotalSpTiles(state)).toBe(SP_TOTAL_TILES);
      expect(isValidSpState(state)).toBe(true);
    }
  });

  it('matches official round 1-6 wild color order', () => {
    expect(SP_WILD_ORDER).toEqual(['purple', 'green', 'orange', 'yellow', 'blue', 'red']);
    expect(getWildColorForRound(1)).toBe('purple');
    expect(getWildColorForRound(2)).toBe('green');
    expect(getWildColorForRound(3)).toBe('orange');
    expect(getWildColorForRound(4)).toBe('yellow');
    expect(getWildColorForRound(5)).toBe('blue');
    expect(getWildColorForRound(6)).toBe('red');
  });

  it('has 18 bonus spaces (6 Pillars, 6 Statues, 6 Windows) with exact A-side surrounding costs', () => {
    const pillars = SP_BONUS_SPACES.filter((b) => b.kind === 'pillar');
    const statues = SP_BONUS_SPACES.filter((b) => b.kind === 'statue');
    const windows = SP_BONUS_SPACES.filter((b) => b.kind === 'window');

    expect(pillars).toHaveLength(6);
    expect(statues).toHaveLength(6);
    expect(windows).toHaveLength(6);

    // Every Window is surrounded by 2 spaces of cost 5 and 6 on its outer star
    for (const w of windows) {
      expect(w.rewardCount).toBe(3);
      expect(w.adjacent).toHaveLength(2);
      const costs = w.adjacent.map((ref) => getSpaceCost('colored', ref.starId, ref.slotIndex)).sort();
      expect(costs).toEqual([5, 6]);
    }

    // Every Statue is surrounded by (1, 2) of one outer star and (3, 4) of the adjacent outer star
    for (const st of statues) {
      expect(st.rewardCount).toBe(2);
      expect(st.adjacent).toHaveLength(4);
      const costs = st.adjacent.map((ref) => getSpaceCost('colored', ref.starId, ref.slotIndex)).sort();
      expect(costs).toEqual([1, 2, 3, 4]);
    }

    // Every Pillar is surrounded by 4 spaces (2 on center star, 2 & 3 on its outer star)
    for (const p of pillars) {
      expect(p.rewardCount).toBe(1);
      expect(p.adjacent).toHaveLength(4);
      const outerCosts = p.adjacent
        .filter((ref) => ref.starId !== 'center')
        .map((ref) => getSpaceCost('colored', ref.starId, ref.slotIndex))
        .sort();
      expect(outerCosts).toEqual([2, 3]);
    }

    // Totals per bonus on the printed board, clockwise from the red star
    const total = (b: (typeof SP_BONUS_SPACES)[number]) =>
      b.adjacent.reduce((sum, ref) => sum + getSpaceCost('colored', ref.starId, ref.slotIndex), 0);
    expect(SP_OUTER_STARS).toEqual(['red', 'blue', 'yellow', 'green', 'purple', 'orange']);
    expect(pillars.map(total)).toEqual([8, 10, 12, 14, 16, 12]);

    // Both A-side and B-side have all 6 numbers {1..6} on every single star
    for (const side of ['colored', 'monochrome'] as const) {
      for (const starId of SP_ALL_STARS) {
        const nums = [0, 1, 2, 3, 4, 5].map((i) => getSpaceCost(side, starId, i)).sort();
        expect(nums).toEqual([1, 2, 3, 4, 5, 6]);
      }
    }
  });
});

describe('Azul: Summer Pavilion — Phase 1 Drafting Rules', () => {
  it('enforces mandatory +1 wild when wild tiles share a factory, spilling excess wilds to center', () => {
    const state = makeBaseTestState();
    // Round 1 wild = purple. Set Factory 0 to [red, red, purple, purple].
    const custom: SpGameState = {
      ...state,
      factories: [['red', 'red', 'purple', 'purple'], ...state.factories.slice(1)],
      center: [],
    };

    const moves = getLegalDraftMoves(custom).filter((m) => m.source === 'factory' && m.factoryIndex === 0);
    // Cannot draft purple directly because non-wild color (red) exists!
    expect(moves).toEqual([{ source: 'factory', factoryIndex: 0, color: 'red' }]);

    const preview = previewDraftOutcome(custom, moves[0]);
    expect(preview.taken).toEqual(['red', 'red', 'purple']);
    expect(preview.extraWildTaken).toBe(true);

    const next = applySpDraft(custom, moves[0]);
    expect(next.players[0].pool).toEqual(['red', 'red', 'purple']);
    expect(next.factories[0]).toEqual([]);
    // The 2nd purple spilled to center!
    expect(next.center).toEqual(['purple']);
    expect(countTotalSpTiles(next)).toBe(countTotalSpTiles(custom));
  });

  it('allows taking only 1 wild tile when a factory or center has exclusively wild tiles', () => {
    const state = makeBaseTestState();
    // Round 1 wild = purple. Factory 0 has 3 purples only.
    const custom: SpGameState = {
      ...state,
      factories: [['purple', 'purple', 'purple'], ...state.factories.slice(1)],
      center: [],
    };
    const moves = getLegalDraftMoves(custom).filter((m) => m.source === 'factory' && m.factoryIndex === 0);
    expect(moves).toEqual([{ source: 'factory', factoryIndex: 0, color: 'purple' }]);

    const next = applySpDraft(custom, moves[0]);
    expect(next.players[0].pool).toEqual(['purple']);
    expect(next.center).toEqual(['purple', 'purple']);
  });

  it('applies Start Player token penalty (-1 per tile taken, floor at 1) and gives Phase 2 priority', () => {
    const state = makeBaseTestState();
    // Empty all factories except Center: 3 yellow + 1 purple (wild) + 2 red, player 0 score is 3
    const custom: SpGameState = {
      ...state,
      factories: [[], [], [], [], []],
      center: ['yellow', 'yellow', 'yellow', 'purple', 'red', 'red'],
      centerHasFirstPlayerToken: true,
      currentPlayerIndex: 1,
      players: state.players.map((p, i) => (i === 1 ? { ...p, score: 3 } : p)),
    };

    const next = applySpDraft(custom, { source: 'center', color: 'yellow' });
    // Took 3 yellow + 1 mandatory purple = 4 tiles -> loses 4 points from 3, floored at 1!
    expect(next.players[1].pool).toEqual(['yellow', 'yellow', 'yellow', 'purple']);
    expect(next.players[1].score).toBe(1);
    expect(next.players[1].hasFirstPlayerToken).toBe(true);
    expect(next.firstPlayerIndex).toBe(1);
    expect(next.centerHasFirstPlayerToken).toBe(false);
    expect(next.center).toEqual(['red', 'red']);

    // Player 0 takes remaining 2 reds -> Phase 1 ends, Phase 2 starts with firstPlayerIndex (Player 1)!
    const phase2 = applySpDraft(next, { source: 'center', color: 'red' });
    expect(phase2.phase).toBe('place');
    expect(phase2.currentPlayerIndex).toBe(1);
  });
});

describe('Azul: Summer Pavilion — Phase 2 Placement, Wilds, Scoring & Bonuses', () => {
  it('enforces wild payment rules (at least 1 matching color tile; wild cannot sit on replaced color)', () => {
    const poolWithOnlyWilds = countTileColors(['purple', 'purple', 'purple', 'purple']);
    // Round 1 wild is purple: cannot place on green #4 with 0 green tiles!
    expect(getValidWildCounts(poolWithOnlyWilds, 'green', 'purple', 4)).toEqual([]);
    // CAN place on purple #4 using 4 purples
    expect(getValidWildCounts(poolWithOnlyWilds, 'purple', 'purple', 4)).toEqual([4]);

    // With 2 green + 3 purple wilds for cost 4 -> can use 2 wilds (2g+2p) or 3 wilds (1g+3p)
    const mixed = countTileColors(['green', 'green', 'purple', 'purple', 'purple']);
    expect(getValidWildCounts(mixed, 'green', 'purple', 4)).toEqual([2, 3]);
  });

  it('scores contiguous connected component around a 6-space star ring (wrapping 5 <-> 0)', () => {
    const empty: (SpTileColor | null)[] = [null, null, null, null, null, null];
    expect(scoreStarPlacement(empty, 0)).toBe(1);

    const bridged: (SpTileColor | null)[] = [null, 'red', 'red', null, null, 'red'];
    // Placing at slot 0 connects slot 5 (CCW) and slots 1,2 (CW) -> 4 connected tiles!
    expect(scoreStarPlacement(bridged, 0)).toBe(4);

    const almostFull: (SpTileColor | null)[] = ['red', 'red', 'red', 'red', 'red', null];
    expect(scoreStarPlacement(almostFull, 5)).toBe(6);
  });

  it('triggers Pillar (+1), Statue (+2), and Window (+3) bonuses, including simultaneous combos, and refills Supply after picking', () => {
    const base = makeBaseTestState();
    const purpleWindow = SP_BONUS_SPACES.find((b) => b.id === 'window_purple')!;
    const [wSlotA, wSlotB] = purpleWindow.adjacent; // costs 5 and 6 on purple star

    // Pre-fill wSlotA on purple star, give player 6 purples in pool
    const stars = createEmptyStars();
    stars[wSlotA.starId][wSlotA.slotIndex] = 'purple';

    const state: SpGameState = {
      ...base,
      phase: 'place',
      factories: [[], [], [], [], []],
      center: [],
      players: base.players.map((p, i) =>
        i === 0
          ? { ...p, score: 10, pool: ['purple', 'purple', 'purple', 'purple', 'purple', 'purple'], stars }
          : p
      ),
    };

    const costB = getSpaceCost('colored', wSlotB.starId, wSlotB.slotIndex);
    const afterPlace = applySpPlace(state, {
      starId: wSlotB.starId,
      slotIndex: wSlotB.slotIndex,
      tileColor: 'purple',
      wildCount: costB,
    });

    // Adjacent to wSlotA -> +2 pts (10 -> 12), Window surrounded -> 3 bonus picks!
    expect(afterPlace.players[0].score).toBe(12);
    expect(afterPlace.phase).toBe('bonus_pick');
    expect(afterPlace.pendingBonusPicks).toBe(3);
    expect(afterPlace.players[0].claimedBonuses).toContain('window_purple');
    expect(afterPlace.currentPlayerIndex).toBe(0);

    // Pick 3 tiles from Supply: Supply should NOT refill until the 3rd pick finishes!
    const pick1 = applySpPickBonus(afterPlace, 0);
    expect(pick1.phase).toBe('bonus_pick');
    expect(pick1.pendingBonusPicks).toBe(2);
    expect(pick1.supply[0]).toBeNull();

    const pick2 = applySpPickBonus(pick1, 1);
    expect(pick2.phase).toBe('bonus_pick');
    expect(pick2.pendingBonusPicks).toBe(1);
    expect(pick2.supply[1]).toBeNull();

    const pick3 = applySpPickBonus(pick2, 2);
    // All 3 picked -> Supply refilled to 10 non-null tiles & turn advances to Player 1!
    expect(pick3.phase).toBe('place');
    expect(pick3.pendingBonusPicks).toBe(0);
    expect(pick3.supply.every((t) => t !== null)).toBe(true);
    expect(pick3.currentPlayerIndex).toBe(1);
    expect(pick3.players[0].pool).toHaveLength(3);
    expect(countTotalSpTiles(pick3)).toBe(countTotalSpTiles(state));
  });

  it('triggers simultaneous Pillar + Statue (+3 total bonus picks) when 1 tile completes both', () => {
    const base = makeBaseTestState();
    const pillarPurple = SP_BONUS_SPACES.find((b) => b.id === 'pillar_purple')!;
    const statuePO = SP_BONUS_SPACES.find((b) => b.id === 'statue_purple_orange')!;
    // Find their shared slot on purple star (cost 2!)
    const shared = pillarPurple.adjacent.find((a) =>
      statuePO.adjacent.some((b) => b.starId === a.starId && b.slotIndex === a.slotIndex)
    )!;
    expect(shared).toBeDefined();

    const stars = createEmptyStars();
    for (const ref of [...pillarPurple.adjacent, ...statuePO.adjacent]) {
      if (ref.starId === shared.starId && ref.slotIndex === shared.slotIndex) continue;
      stars[ref.starId][ref.slotIndex] = ref.starId === 'center' ? (ref.slotIndex % 2 === 0 ? 'red' : 'blue') : ref.starId;
    }

    const cost = getSpaceCost('colored', shared.starId, shared.slotIndex);
    const state: SpGameState = {
      ...base,
      phase: 'place',
      factories: [[], [], [], [], []],
      center: [],
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, pool: Array(cost).fill('purple'), stars } : p
      ),
    };

    const next = applySpPlace(state, {
      starId: shared.starId,
      slotIndex: shared.slotIndex,
      tileColor: 'purple',
      wildCount: cost,
    });

    expect(next.phase).toBe('bonus_pick');
    expect(next.pendingBonusPicks).toBe(3); // 1 (Pillar) + 2 (Statue) = 3!
    expect(next.players[0].claimedBonuses).toEqual(expect.arrayContaining(['pillar_purple', 'statue_purple_orange']));
  });
});

describe('Azul: Summer Pavilion — Passing, Monochrome B-Side & End-Game Scoring', () => {
  it('stores up to 4 corner tiles penalty-free and deducts -1 per extra discarded tile', () => {
    const base = makeBaseTestState();
    const state: SpGameState = {
      ...base,
      phase: 'place',
      factories: [[], [], [], [], []],
      center: [],
      players: base.players.map((p, i) =>
        i === 0
          ? { ...p, score: 10, pool: ['green', 'green', 'green', 'green', 'red', 'blue'] }
          : { ...p, pool: [], passed: false }
      ),
    };

    const afterPass0 = applySpPass(state, { keepTiles: ['green', 'green', 'green', 'green'] });
    expect(afterPass0.players[0].cornerStorage).toEqual(['green', 'green', 'green', 'green']);
    expect(afterPass0.players[0].pool).toEqual([]);
    expect(afterPass0.players[0].score).toBe(8); // 2 discarded (-2 pts)
    expect(afterPass0.players[0].passed).toBe(true);

    // Player 1 passes -> advances to Round 2 (green wild!) and moves corner tiles back to active pool!
    const round2 = applySpPass(afterPass0, { keepTiles: [] });
    expect(round2.round).toBe(2);
    expect(round2.phase).toBe('draft');
    expect(round2.players[0].pool).toEqual(['green', 'green', 'green', 'green']);
    expect(round2.players[0].cornerStorage).toEqual([]);
    expect(round2.factories.every((f) => f.length === 4)).toBe(true);
    expect(countTotalSpTiles(round2)).toBe(countTotalSpTiles(state));
  });

  it('supports Monochrome B-side rules enforcing 1-to-1 unique stars (6 colors + 1 multicolor) and final scoring', () => {
    const stars = createEmptyStars();
    // Empty monochrome star accepts all 6 colors
    expect(getAllowedColorsForStar('monochrome', 'purple', stars.purple, stars)).toHaveLength(6);

    // 1 tile placed (red) -> still accepts all 6 (can become red OR multicolor)
    stars.purple[0] = 'red';
    expect(getAllowedColorsForStar('monochrome', 'purple', stars.purple, stars)).toHaveLength(6);

    // 2nd tile also red -> locked to single-color red!
    stars.purple[1] = 'red';
    expect(getAllowedColorsForStar('monochrome', 'purple', stars.purple, stars)).toEqual(['red']);

    // Different 2nd tile on green star -> locked to multicolor (remaining 4 colors)!
    stars.green[0] = 'blue';
    stars.green[1] = 'orange';
    expect(getAllowedColorsForStar('monochrome', 'green', stars.green, stars)).toEqual([
      'purple',
      'green',
      'yellow',
      'red',
    ]);

    // Because `purple` is already committed to red AND `green` is committed to multicolor,
    // a third star (`blue`) with 1 red tile cannot become a second red OR second multicolor star!
    stars.blue[0] = 'yellow';
    expect(getAllowedColorsForStar('monochrome', 'blue', stars.blue, stars)).toEqual(['yellow']);

    // Completed purple star + completed green star + 1 multicolor star + all seven 1s
    const fullStars = createEmptyStars();
    fullStars.purple = ['purple', 'purple', 'purple', 'purple', 'purple', 'purple'];
    fullStars.green = ['green', 'green', 'green', 'green', 'green', 'green'];
    fullStars.center = [...SP_TILE_COLORS];
    // Cover the "1" space on all remaining stars
    for (const starId of SP_OUTER_STARS) {
      if (starId === 'purple' || starId === 'green') continue;
      for (let i = 0; i < 6; i++) {
        if (getSpaceCost('monochrome', starId, i) === 1) {
          fullStars[starId][i] = 'red';
        }
      }
    }

    const base = makeBaseTestState('monochrome');
    const breakdown = computeFinalBreakdown('monochrome', {
      ...base.players[0],
      score: 50,
      stars: fullStars,
      cornerStorage: ['blue', 'yellow'],
      pool: [],
    });

    // 50 + 20 (purple) + 18 (green) + 12 (multicolor) + 4 (all 1s) - 2 (unused corner tiles) = 102
    expect(breakdown.completedStars).toHaveLength(3);
    expect(breakdown.completedStars.reduce((s, c) => s + c.points, 0)).toBe(
      SP_STAR_COMPLETE_BONUS.purple + SP_STAR_COMPLETE_BONUS.green + SP_STAR_COMPLETE_BONUS.multicolor
    );
    expect(breakdown.completedNumbers).toEqual([{ value: 1, points: 4 }]);
    expect(breakdown.unusedCornerPenalty).toBe(2);
    expect(breakdown.total).toBe(102);
  });
});

describe('Azul: Summer Pavilion — Full AI Match Simulations & 132-Tile Conservation', () => {
  const scenarios: {
    label: string;
    playerCount: 2 | 3 | 4;
    boardSide: 'colored' | 'monochrome';
    difficulty: 'apprentice' | 'artisan' | 'master';
    seed: number;
  }[] = [
    { label: '2P Colored Master', playerCount: 2, boardSide: 'colored', difficulty: 'master', seed: 1001 },
    { label: '3P Colored Artisan', playerCount: 3, boardSide: 'colored', difficulty: 'artisan', seed: 2002 },
    { label: '4P Colored Apprentice', playerCount: 4, boardSide: 'colored', difficulty: 'apprentice', seed: 3003 },
    { label: '2P Monochrome Master', playerCount: 2, boardSide: 'monochrome', difficulty: 'master', seed: 4004 },
    { label: '4P Monochrome Artisan', playerCount: 4, boardSide: 'monochrome', difficulty: 'artisan', seed: 5005 },
  ];

  for (const sc of scenarios) {
    it(`plays a complete 6-round game cleanly (${sc.label}) while conserving all 132 tiles on every turn`, () => {
      let state = createSummerPavilionGame({
        mode: 'solo',
        boardSide: sc.boardSide,
        playerCount: sc.playerCount,
        aiDifficulty: sc.difficulty,
        privacyHandoff: false,
        coachEnabled: true,
        seed: sc.seed,
      });

      let steps = 0;
      const maxSteps = 600;
      let checkedCoachDraft = false;
      let checkedCoachPlace = false;

      while (state.phase !== 'game_over' && steps < maxSteps) {
        expect(countTotalSpTiles(state)).toBe(SP_TOTAL_TILES);

        if (state.phase === 'draft') {
          if (!checkedCoachDraft) {
            const advice = getSpCoachAdvice(state);
            expect(advice?.kind).toBe('draft');
            checkedCoachDraft = true;
          }
          const move = chooseSpAIDraft(state, sc.difficulty);
          const next = applySpDraft(state, move);
          expect(next).not.toBe(state);
          state = next;
        } else if (state.phase === 'place') {
          if (!checkedCoachPlace) {
            const advice = getSpCoachAdvice(state);
            expect(advice && (advice.kind === 'place' || advice.kind === 'pass')).toBe(true);
            checkedCoachPlace = true;
          }
          const decision = chooseSpAIPlaceOrPass(state, sc.difficulty);
          const next =
            decision.kind === 'place'
              ? applySpPlace(state, decision.move)
              : applySpPass(state, decision.move);
          expect(next).not.toBe(state);
          state = next;
        } else if (state.phase === 'bonus_pick') {
          const idx = chooseSpAIBonusPick(state, sc.difficulty);
          const next = applySpPickBonus(state, idx);
          expect(next).not.toBe(state);
          state = next;
        }

        steps++;
      }

      expect(state.phase).toBe('game_over');
      expect(state.round).toBe(6);
      expect(countTotalSpTiles(state)).toBe(SP_TOTAL_TILES);
      expect(state.finalBreakdowns).toHaveLength(sc.playerCount);
      expect(state.winnerIndices.length).toBeGreaterThanOrEqual(1);
      expect(isValidSpState(state)).toBe(true);
      expect(state.players.every((p) => p.score >= 1)).toBe(true);
    });
  }
});
