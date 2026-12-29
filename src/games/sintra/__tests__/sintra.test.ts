import { describe, expect, it } from 'vitest';
import { chooseSintraAIMove, getSintraCoachAdvice } from '../ai';
import {
  applySintraMove,
  applySintraWindowPaneChoice,
  createSintraGame,
  dismissSintraHandoff,
  toggleSintraCoachHints,
} from '../reducer';
import {
  advanceBrokenGlassTrack,
  canResetGlazier,
  computeCascadingWindowScore,
  computeSintraFinalBreakdown,
  countTotalSintraPanes,
  getLegalSintraMoves,
  getReachableColumnsForColor,
  previewDraftPlacement,
  selectSlotsToFill,
} from '../rules';
import { isValidSintraState } from '../storage';
import {
  getActivePattern,
  SINTRA_BROKEN_PENALTIES,
  SINTRA_COLORS,
  SINTRA_STRIP_SET,
  SINTRA_TOTAL_PANES,
  SINTRA_WINDOW_VALUES,
} from '../strips';
import type { SintraGameState, SintraNewGameOptions, SintraPlayer } from '../types';

function makeOptions(overrides: Partial<SintraNewGameOptions> = {}): SintraNewGameOptions {
  return {
    mode: 'solo',
    boardSide: 'A',
    playerCount: 2,
    aiDifficulty: 'master',
    privacyHandoff: false,
    coachEnabled: true,
    seed: 12345,
    ...overrides,
  };
}

describe('Azul: Stained Glass of Sintra Engine', () => {
  it('initializes 100 panes, 6-pane round indicator (all 5 colors in II-VI), factories, and keeps joker strip face-down', () => {
    for (const playerCount of [2, 3, 4] as const) {
      const state = createSintraGame(makeOptions({ playerCount, seed: 100 + playerCount }));
      expect(countTotalSintraPanes(state)).toBe(SINTRA_TOTAL_PANES);
      expect(isValidSintraState(state)).toBe(true);
      expect(state.round).toBe(1);
      expect(state.roundIndicator).toHaveLength(6);

      // Rounds II..VI (indices 1..5) must contain all 5 distinct colors exactly once
      const roundsTwoToSix = state.roundIndicator.slice(1);
      expect(new Set(roundsTwoToSix).size).toBe(5);
      for (const c of SINTRA_COLORS) {
        expect(roundsTwoToSix).toContain(c);
      }

      const expectedFactories = playerCount === 2 ? 5 : playerCount === 3 ? 7 : 9;
      expect(state.factories).toHaveLength(expectedFactories);
      for (const f of state.factories) {
        expect(f).toHaveLength(4);
      }

      // Every player starts with Glazier at col 0, 8 strips, and NO wild space face-up
      for (const p of state.players) {
        expect(p.glazierPos).toBe(0);
        expect(p.strips).toHaveLength(8);
        expect(p.windows).toHaveLength(8);
        expect(canResetGlazier(p)).toBe(false);
        for (const strip of p.strips) {
          const active = getActivePattern(strip);
          expect(active.includes('wild')).toBe(false);
        }
      }
    }
  });

  it('enforces Glazier reachability, mandatory placement, exact-before-wild fill, and overflow to Broken Glass', () => {
    const base = createSintraGame(makeOptions({ seed: 42 }));
    // Craft deterministic strips and factory for Player 0
    const p0: SintraPlayer = {
      ...base.players[0],
      glazierPos: 2,
      strips: base.players[0].strips.map((s, idx) => {
        if (idx === 0) return { ...s, sideA: ['blue', 'blue', 'blue', 'blue', 'blue'], activeSide: 'A' as const };
        if (idx === 2) return { ...s, sideA: ['yellow', 'pink', 'orange', 'white', 'white'], activeSide: 'A' as const };
        if (idx === 3) return { ...s, sideA: ['blue', 'wild', 'pink', 'orange', 'white'], activeSide: 'A' as const };
        return { ...s, sideA: ['yellow', 'yellow', 'pink', 'orange', 'white'], activeSide: 'A' as const };
      }),
    };
    const state: SintraGameState = {
      ...base,
      players: [p0, base.players[1]],
      factories: [['blue', 'blue', 'blue', 'yellow'], ...base.factories.slice(1)],
    };

    // Col 0 is left of Glazier (pos 2) -> unreachable! Only col 3 accepts blue.
    expect(getReachableColumnsForColor(p0, 'blue')).toEqual([3]);

    // selectSlotsToFill prefers exact 'blue' (index 0) before 'wild' (index 1)
    expect(selectSlotsToFill(p0.strips[3], 'blue', 1)).toEqual([0]);
    expect(selectSlotsToFill(p0.strips[3], 'blue', 3)).toEqual([0, 1]);

    // Mandatory placement: cannot target 'floor' when col 3 can accept blue!
    const illegalFloor = applySintraMove(state, {
      kind: 'draft',
      source: 'factory',
      factoryIndex: 0,
      color: 'blue',
      targetColumn: 'floor',
    });
    expect(illegalFloor).toBe(state);

    // Drafting 3 blues to col 3 fills 2 slots (index 0 & wild index 1) and breaks 1 pane!
    const preview = previewDraftPlacement(state, p0, 'factory', 'blue', 3, 3);
    expect(preview.placedCount).toBe(2);
    expect(preview.brokenCount).toBe(1);
    expect(preview.totalBrokenSteps).toBe(1);

    const next = applySintraMove(state, {
      kind: 'draft',
      source: 'factory',
      factoryIndex: 0,
      color: 'blue',
      targetColumn: 3,
    });
    expect(next.players[0].glazierPos).toBe(3);
    expect(next.players[0].strips[3].slots[0]).toBe('blue');
    expect(next.players[0].strips[3].slots[1]).toBe('blue');
    expect(next.players[0].brokenStep).toBe(1);
    expect(next.center).toContain('yellow');
    expect(next.tower).toContain('blue');
    expect(countTotalSintraPanes(next)).toBe(SINTRA_TOTAL_PANES);
  });

  it('allows floor placement only when no reachable column accepts the color, and applies +1 broken step for Start Player token', () => {
    const base = createSintraGame(makeOptions({ seed: 77 }));
    const p0 = {
      ...base.players[0],
      glazierPos: 6,
      strips: base.players[0].strips.map((s) => ({
        ...s,
        sideA: ['yellow', 'yellow', 'pink', 'orange', 'white'] as typeof s.sideA,
        activeSide: 'A' as const,
      })),
    };
    const state: SintraGameState = {
      ...base,
      players: [p0, base.players[1]],
      center: ['blue', 'blue'],
      bag: base.bag.slice(2),
      centerHasFirstPlayerToken: true,
    };

    expect(getReachableColumnsForColor(p0, 'blue')).toEqual([]);
    const legal = getLegalSintraMoves(state);
    expect(legal).toContainEqual({
      kind: 'draft',
      source: 'center',
      color: 'blue',
      targetColumn: 'floor',
    });

    const next = applySintraMove(state, {
      kind: 'draft',
      source: 'center',
      color: 'blue',
      targetColumn: 'floor',
    });
    // 2 broken panes + 1 start player token = 3 steps on Broken Glass track!
    expect(next.players[0].brokenStep).toBe(3);
    expect(next.players[0].hasFirstPlayerToken).toBe(true);
    expect(next.centerHasFirstPlayerToken).toBe(false);
    expect(next.firstPlayerIndex).toBe(0);
    expect(next.tower.filter((c) => c === 'blue').length).toBeGreaterThanOrEqual(2);
    expect(countTotalSintraPanes(next)).toBe(SINTRA_TOTAL_PANES);
  });

  it('does not reset Glaziers between rounds and breaks final score ties by fewest total broken glass points lost', () => {
    const base = createSintraGame(makeOptions({ seed: 123 }));
    // End of round 1 with only 1 tile left in center; Player 0 is at glazierPos 5, Player 1 at glazierPos 3
    const p0 = { ...base.players[0], glazierPos: 5, score: 20, brokenStep: 1 };
    const p1 = { ...base.players[1], glazierPos: 3, score: 20, brokenStep: 3 };
    const endOfRound1: SintraGameState = {
      ...base,
      players: [p0, p1],
      factories: base.factories.map(() => []),
      center: ['blue'],
      bag: base.bag,
      tower: Array(19).fill('yellow'),
    };

    const nextRound = applySintraMove(endOfRound1, getLegalSintraMoves(endOfRound1).find((m) => m.kind === 'draft')!);
    expect(nextRound.round).toBe(2);
    // Glaziers stay at their positions (>=5 for p0, 3 for p1) — never auto-reset between rounds!
    expect(nextRound.players[0].glazierPos).toBeGreaterThanOrEqual(5);
    expect(nextRound.players[1].glazierPos).toBe(3);

    // End of round 6 tie-breaker: same final score, Player 0 lost fewer broken points -> Player 0 wins!
    const endOfRound6: SintraGameState = {
      ...base,
      round: 6,
      roundIndicator: ['blue'],
      players: [
        { ...base.players[0], score: 21, brokenStep: 1, wrappedBrokenPenalty: 0, glazierPos: 7 }, // 21 - 1 = 20, loss=1
        { ...base.players[1], score: 24, brokenStep: 3, wrappedBrokenPenalty: 0, glazierPos: 7 }, // 24 - 4 = 20, loss=4
      ],
      factories: base.factories.map(() => []),
      center: ['pink'],
      centerHasFirstPlayerToken: false,
    };
    // Make col 7 accept 'pink' so p0 doesn't break any glass
    endOfRound6.players[0].strips[7] = {
      ...endOfRound6.players[0].strips[7],
      sideA: ['pink', 'blue', 'yellow', 'orange', 'white'],
      activeSide: 'A',
      slots: [null, null, null, null, null],
    };
    const finished = applySintraMove(endOfRound6, {
      kind: 'draft',
      source: 'center',
      color: 'pink',
      targetColumn: 7,
    });
    expect(finished.phase).toBe('game_over');
    expect(finished.players[0].score).toBe(20);
    expect(finished.players[1].score).toBe(20);
    expect(finished.winnerIndices).toEqual([0]);
  });

  it('charges 18 points as soon as the Broken Glass marker reaches the last space, then restarts at the top', () => {
    const before = advanceBrokenGlassTrack(30, 7, 0, 1);
    expect(before).toMatchObject({ brokenStep: 8, score: 30, wrappedBrokenPenalty: 0 });

    const reached = advanceBrokenGlassTrack(30, 8, 0, 1);
    expect(reached).toMatchObject({ brokenStep: 0, score: 12, wrappedBrokenPenalty: 18, immediatePenalty: 18 });

    // Further steps count from the top, and the score never drops below 0
    expect(advanceBrokenGlassTrack(5, 8, 0, 3)).toMatchObject({ brokenStep: 2, score: 0, wrappedBrokenPenalty: 18 });
  });

  it('uses the printed strips: every color on 15 or 16 spaces, and 2 jokers on one reverse side', () => {
    const count: Record<string, number> = {};
    for (const strip of SINTRA_STRIP_SET) {
      for (const slot of [...strip.sideA, ...strip.sideB]) count[slot] = (count[slot] ?? 0) + 1;
    }
    expect(count).toEqual({ blue: 16, orange: 16, white: 16, yellow: 15, pink: 15, wild: 2 });
  });

  it('scores cascading windows + round color bonus, flips strip on 1st completion, removes strip on 2nd completion, and supports Side B pane choice', () => {
    const base = createSintraGame(makeOptions({ boardSide: 'B', seed: 99 }));
    // Windows at columns 4 and 6 already hold a pane, so completing column 2 scores all three
    const p0 = {
      ...base.players[0],
      glazierPos: 2,
      windows: base.players[0].windows.map((w, idx) =>
        idx === 4 || idx === 6 ? { top: 'blue' as const, bottom: null } : w
      ),
      strips: base.players[0].strips.map((s, idx) =>
        idx === 2
          ? {
              ...s,
              sideA: ['blue', 'blue', 'yellow', 'pink', 'orange'] as typeof s.sideA,
              activeSide: 'A' as const,
              slots: ['blue', 'blue', 'yellow', 'pink', null] as typeof s.slots,
            }
          : s
      ),
    };
    expect(computeCascadingWindowScore(p0, 2)).toBe(
      SINTRA_WINDOW_VALUES[2] + SINTRA_WINDOW_VALUES[4] + SINTRA_WINDOW_VALUES[6]
    );

    // Adjust bag so total panes stays 100 while adding 4 panes to strip 2 and 2 to windows
    const trimmedBag = base.bag.slice(6);
    const state: SintraGameState = {
      ...base,
      roundIndicator: ['blue', 'yellow', 'pink', 'orange', 'white', 'blue'],
      players: [p0, base.players[1]],
      factories: [['orange', 'yellow', 'pink', 'white'], ...base.factories.slice(1)],
      bag: trimmedBag,
    };
    expect(countTotalSintraPanes(state)).toBe(SINTRA_TOTAL_PANES);

    // Complete col 2 on Side B -> human gets choose_window_pane with distinct colors ['blue', 'yellow', 'pink', 'orange']
    const mid = applySintraMove(state, {
      kind: 'draft',
      source: 'factory',
      factoryIndex: 0,
      color: 'orange',
      targetColumn: 2,
    });
    expect(mid.phase).toBe('choose_window_pane');
    expect(mid.pendingWindowChoice?.choices).toEqual(['blue', 'yellow', 'pink', 'orange']);
    expect(mid.pendingWindowChoice?.roundBonusPoints).toBe(2); // 2 blue panes match round indicator 'blue'
    expect(countTotalSintraPanes(mid)).toBe(SINTRA_TOTAL_PANES);

    // Human picks 'blue' to maximize Side B color multiplier!
    const afterChoice = applySintraWindowPaneChoice(mid, 'blue');
    expect(afterChoice.phase).toBe('play');
    expect(afterChoice.players[0].windows[2].top).toBe('blue');
    expect(afterChoice.players[0].windows[2].bottom).toBeNull();
    expect(afterChoice.players[0].strips[2].activeSide).toBe('B'); // flipped!
    expect(afterChoice.players[0].strips[2].removed).toBe(false);
    // Windows 3 + 2 + 1, plus 2 for the round color
    expect(afterChoice.players[0].score).toBe(8);
    expect(countTotalSintraPanes(afterChoice)).toBe(SINTRA_TOTAL_PANES);

    // Now test 2nd completion removes the strip and fills bottom frame
    const readySecond: SintraGameState = {
      ...afterChoice,
      currentPlayerIndex: 0,
      players: afterChoice.players.map((p, idx) =>
        idx !== 0
          ? p
          : {
              ...p,
              glazierPos: 2,
              strips: p.strips.map((s, c) =>
                c === 2
                  ? {
                      ...s,
                      sideB: ['blue', 'blue', 'blue', 'blue', 'blue'] as typeof s.sideB,
                      slots: ['blue', 'blue', 'blue', 'blue', null] as typeof s.slots,
                    }
                  : s
              ),
            }
      ),
      factories: [['blue', 'yellow', 'pink', 'white'], ...afterChoice.factories.slice(1)],
      bag: afterChoice.bag.slice(4),
    };
    const afterSecond = applySintraMove(readySecond, {
      kind: 'draft',
      source: 'factory',
      factoryIndex: 0,
      color: 'blue',
      targetColumn: 2,
    });
    // Single distinct color ('blue') auto-resolves without prompting!
    expect(afterSecond.phase).toBe('play');
    expect(afterSecond.players[0].windows[2]).toEqual({ top: 'blue', bottom: 'blue' });
    expect(afterSecond.players[0].strips[2].removed).toBe(true);
    // Col 0 & 1 are still active -> Glazier remains at col 2!
    expect(afterSecond.players[0].glazierPos).toBe(2);
    expect(canResetGlazier(afterSecond.players[0])).toBe(true);

    // Reset Glazier moves back to leftmost active strip (col 0)
    const afterReset = applySintraMove({ ...afterSecond, currentPlayerIndex: 0 }, { kind: 'reset_glazier' });
    expect(afterReset.players[0].glazierPos).toBe(0);
  });

  it('computes Side A Ornaments, Side B Completed Windows × Color Multiplier, leftover panes, and Broken Glass penalty accurately', () => {
    const base = createSintraGame(makeOptions({ seed: 55 }));
    const player: SintraPlayer = {
      ...base.players[0],
      score: 40,
      brokenStep: 4, // -5 penalty
      wrappedBrokenPenalty: 18,
      strips: base.players[0].strips.map((s, idx) =>
        idx === 0
          ? { ...s, slots: ['blue', 'yellow', 'pink', 'orange', null] as typeof s.slots } // 4 leftover
          : idx === 1
            ? { ...s, slots: ['white', 'blue', null, null, null] as typeof s.slots } // 2 leftover -> 6 total = +2 pts
            : s
      ),
      windows: [
        { top: 'blue', bottom: 'blue' },     // pair 0: 4 frames -> +10 (1 completed)
        { top: 'blue', bottom: 'yellow' },   // pair 0 cont. (2 completed)
        { top: 'blue', bottom: null },       // pair 1: 3 frames -> +6
        { top: 'pink', bottom: 'blue' },     // pair 1 cont. (3 completed)
        { top: 'orange', bottom: null },     // pair 2: 2 frames -> +3
        { top: 'white', bottom: null },      // pair 2 cont.
        { top: 'yellow', bottom: null },     // pair 3: 1 frame -> +0
        { top: null, bottom: null },
      ],
    };

    const sideA = computeSintraFinalBreakdown('A', player);
    expect(sideA.leftoverPaneCount).toBe(6);
    expect(sideA.leftoverBonus).toBe(2);
    expect(sideA.brokenGlassPenalty).toBe(SINTRA_BROKEN_PENALTIES[4]);
    expect(sideA.totalBrokenLoss).toBe(23);
    expect(sideA.palaceBonus).toBe(10 + 6 + 3 + 0); // 19
    expect(sideA.total).toBe(40 + 2 - 5 + 19); // 56

    // Side B: 3 completed windows (cols 0, 1, 3) × 5 blue panes across all windows = 15
    const sideB = computeSintraFinalBreakdown('B', player);
    expect(sideB.palaceBonus).toBe(3 * 5);
    expect(sideB.total).toBe(40 + 2 - 5 + 15); // 52
  });

  it('supports pass-and-play privacy handoff and coach hints toggle', () => {
    let state = createSintraGame(makeOptions({ mode: 'pass_and_play', privacyHandoff: true, seed: 88 }));
    expect(state.coachEnabled).toBe(true);
    const advice = getSintraCoachAdvice(state);
    expect(advice).not.toBeNull();
    expect(advice?.reasonEn.length).toBeGreaterThan(5);
    expect(advice?.reasonPt.length).toBeGreaterThan(5);

    state = toggleSintraCoachHints(state);
    expect(state.coachEnabled).toBe(false);

    const legal = getLegalSintraMoves(state);
    state = applySintraMove(state, legal[0]);
    expect(state.phase).toBe('handoff');
    state = dismissSintraHandoff(state);
    expect(state.phase).toBe('play');
  });

  it('runs complete 6-round AI simulations (2P/3P/4P, Side A & B) while preserving 100 glass panes on every turn', () => {
    const configs: Array<{ playerCount: 2 | 3 | 4; boardSide: 'A' | 'B'; difficulty: 'apprentice' | 'artisan' | 'master'; seed: number }> = [
      { playerCount: 2, boardSide: 'A', difficulty: 'master', seed: 1001 },
      { playerCount: 3, boardSide: 'B', difficulty: 'artisan', seed: 2002 },
      { playerCount: 4, boardSide: 'A', difficulty: 'apprentice', seed: 3003 },
      { playerCount: 4, boardSide: 'B', difficulty: 'master', seed: 4004 },
    ];

    for (const cfg of configs) {
      let state = createSintraGame(
        makeOptions({
          playerCount: cfg.playerCount,
          boardSide: cfg.boardSide,
          aiDifficulty: cfg.difficulty,
          seed: cfg.seed,
        })
      );
      // Make all players AI so Side B auto-picks best color cleanly
      state = {
        ...state,
        players: state.players.map((p) => ({ ...p, isAI: true, aiDifficulty: cfg.difficulty })),
      };

      let steps = 0;
      const maxSteps = 400;
      while (state.phase !== 'game_over' && steps < maxSteps) {
        expect(countTotalSintraPanes(state)).toBe(SINTRA_TOTAL_PANES);
        expect(isValidSintraState(state)).toBe(true);
        const move = chooseSintraAIMove(state, cfg.difficulty);
        expect(move).toBeDefined();
        const next = applySintraMove(state, move);
        expect(next).not.toBe(state);
        state = next;
        steps++;
      }

      expect(state.phase).toBe('game_over');
      expect(countTotalSintraPanes(state)).toBe(SINTRA_TOTAL_PANES);
      expect(state.finalBreakdowns).toHaveLength(cfg.playerCount);
      expect(state.winnerIndices.length).toBeGreaterThanOrEqual(1);
    }
  });
});
