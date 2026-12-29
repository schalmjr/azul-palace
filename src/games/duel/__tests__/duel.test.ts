import { describe, expect, it } from 'vitest';
import { chooseDuelAIAction, chooseDuelAISetupDome, getDuelCoachAdvice } from '../ai';
import {
  createPlacedDome,
  DUEL_DOME_PLATES,
  DUEL_STARTER_TABLETS,
  DUEL_STARTING_SCORE,
  DUEL_TOTAL_COLORED_TILES,
  evaluateScoringTablet,
  rotateDomeCells,
} from '../plates';
import {
  applyDuelAction,
  applyDuelDrawAnotherDome,
  applyDuelPickDrawnDome,
  applyDuelPlaceDome,
  applyDuelRevealDrawnDomes,
  applyDuelSetupDome,
  applyDuelStackMoon,
  applyDuelTilingChoice,
  createDuelGame,
  dismissDuelHandoff,
  toggleDuelCoachHints,
} from '../reducer';
import {
  computeBrokenTilePenalty,
  computeDuelPlacementScore,
  countTotalDuelColoredTiles,
  findBonusChipsToComplete,
  getLegalDuelActions,
  getMoonAccessibleCount,
} from '../rules';
import { isValidDuelState } from '../storage';
import type { DuelGameState, DuelNewGameOptions, DuelPlayer } from '../types';

function makeOptions(overrides: Partial<DuelNewGameOptions> = {}): DuelNewGameOptions {
  return {
    mode: 'solo',
    aiDifficulty: 'master',
    tabletPreset: 'starter',
    privacyHandoff: false,
    coachEnabled: true,
    seed: 2025,
    ...overrides,
  };
}

describe('Azul Duel (2025) Engine', () => {
  it('initializes 65 colored tiles, 5 Sun/Moon factories (5 + 4×4), 18 Dome-Plates, 20 Bonus Chips, starting score 5, and setup dome draft', () => {
    const state = createDuelGame(makeOptions());
    expect(isValidDuelState(state)).toBe(true);
    expect(countTotalDuelColoredTiles(state)).toBe(DUEL_TOTAL_COLORED_TILES);
    expect(state.round).toBe(1);
    expect(state.phase).toBe('setup_dome');
    expect(state.currentPlayerIndex).toBe(1); // Player 2 picks first Dome-Plate!
    expect(state.setupDomesRemaining).toBe(2);
    expect(state.players[0].score).toBe(DUEL_STARTING_SCORE);
    expect(state.players[1].score).toBe(DUEL_STARTING_SCORE);
    expect(state.factories[0].isLarge).toBe(true);
    expect(state.factories[0].sun).toHaveLength(5);
    expect(state.largeFactoryHasFirstToken).toBe(true);
    for (let i = 1; i < 5; i++) {
      expect(state.factories[i].isLarge).toBe(false);
      expect(state.factories[i].sun).toHaveLength(4);
      expect(state.factories[i].bonusChip).not.toBeNull();
      expect(state.factories[i].bonusRevealed).toBe(false);
    }
    expect(state.domeMarket.filter(Boolean)).toHaveLength(3);
    expect(state.domeDeck).toHaveLength(15);
    expect(state.bonusChipDeck).toHaveLength(16);
    expect(state.scoringTablets).toEqual([...DUEL_STARTER_TABLETS]);

    // Player 2 places 1st dome, then Player 1 places 1st dome -> enters 'play'
    const afterP2 = applyDuelSetupDome(state, 0, 0, 1);
    expect(afterP2.phase).toBe('setup_dome');
    expect(afterP2.currentPlayerIndex).toBe(0);
    expect(afterP2.domeMarket.filter(Boolean)).toHaveLength(3); // refilled during setup!
    const afterP1 = applyDuelSetupDome(afterP2, 1, 4, 2);
    expect(afterP1.phase).toBe('play');
    expect(afterP1.currentPlayerIndex).toBe(0);
    expect(afterP1.players[0].domes[4]).not.toBeNull();
    expect(afterP1.players[1].domes[0]).not.toBeNull();
  });

  it('rotates 2×2 Dome-Plates accurately across 0°/90°/180°/270°', () => {
    const cells = ['blue', 'cyan', 'yellow', 'joker'] as const;
    expect(rotateDomeCells(cells, 0)).toEqual(['blue', 'cyan', 'yellow', 'joker']);
    expect(rotateDomeCells(cells, 1)).toEqual(['yellow', 'blue', 'joker', 'cyan']);
    expect(rotateDomeCells(cells, 2)).toEqual(['joker', 'yellow', 'cyan', 'blue']);
    expect(rotateDomeCells(cells, 3)).toEqual(['cyan', 'joker', 'blue', 'yellow']);
  });

  it('handles Sun drafting, LIFO Moon stacking on small factories, unstacked Large Moon, and Bonus Chip reveal', () => {
    let state = createDuelGame(makeOptions({ mode: 'pass_and_play', seed: 101 }));
    state = applyDuelSetupDome(state, 0, 0, 0);
    state = applyDuelSetupDome(state, 0, 0, 0);

    // Craft Factory 1 (small) with ['blue', 'red', 'yellow', 'black'] and Large Factory 0 moon with ['red', 'cyan']
    const customFactories = state.factories.map((f, idx) => {
      if (idx === 0) return { ...f, sun: ['blue', 'blue', 'yellow'] as typeof f.sun, moon: ['red', 'cyan'] as typeof f.moon };
      if (idx === 1) return { ...f, sun: ['blue', 'red', 'yellow', 'black'] as typeof f.sun, moon: [] };
      return f;
    });
    const usedDiff =
      customFactories.reduce((s, f) => s + f.sun.length + f.moon.length, 0) -
      state.factories.reduce((s, f) => s + f.sun.length + f.moon.length, 0);
    state = {
      ...state,
      factories: customFactories,
      bag: usedDiff > 0 ? state.bag.slice(usedDiff) : [...state.bag, ...Array(-usedDiff).fill('blue')],
    };
    expect(countTotalDuelColoredTiles(state)).toBe(DUEL_TOTAL_COLORED_TILES);

    // Human drafts 'blue' from small Factory 1 -> enters stack_moon with leftovers ['red', 'yellow', 'black']
    const pending = applyDuelAction(state, { kind: 'draft_sun', factoryIndex: 1, color: 'blue', targetLine: 0 });
    expect(pending.phase).toBe('stack_moon');
    expect(pending.pendingStack?.leftovers).toEqual(['red', 'yellow', 'black']);
    expect(countTotalDuelColoredTiles(pending)).toBe(DUEL_TOTAL_COLORED_TILES);

    // Stack with 'red' on TOP -> ['yellow', 'black', 'red']
    const stacked = applyDuelStackMoon(pending, ['yellow', 'black', 'red']);
    expect(stacked.phase).toBe('play');
    expect(stacked.factories[1].moon).toEqual(['yellow', 'black', 'red']);

    // Moon accessible 'red' = 1 from Large Factory (unstacked) + 1 from Factory 1 top = 2!
    // Moon accessible 'yellow' = 0 (buried under 'black' and 'red'!)
    expect(getMoonAccessibleCount(stacked.factories, 'red')).toBe(2);
    expect(getMoonAccessibleCount(stacked.factories, 'yellow')).toBe(0);

    // Player 2 drafts 'red' from Moon -> takes both reds (Large moon + top of Factory 1), exposing 'black'
    const afterMoon = applyDuelAction(stacked, { kind: 'draft_moon', color: 'red', targetLine: 1 });
    expect(afterMoon.players[1].lines[1]).toEqual({ capacity: 2, color: 'red', count: 2 });
    expect(afterMoon.factories[1].moon).toEqual(['yellow', 'black']);
    expect(afterMoon.factories[1].bonusRevealed).toBe(false);

    // Drain remaining 'black' then 'yellow' from Factory 1 -> Bonus Chip reveals!
    const afterBlack = applyDuelAction(afterMoon, { kind: 'draft_moon', color: 'black', targetLine: 2 });
    const afterYellow = applyDuelAction(afterBlack, { kind: 'draft_moon', color: 'yellow', targetLine: 2 });
    expect(afterYellow.factories[1].moon).toEqual([]);
    expect(afterYellow.factories[1].bonusRevealed).toBe(true);
    expect(countTotalDuelColoredTiles(afterYellow)).toBe(DUEL_TOTAL_COLORED_TILES);

    // Claim the revealed Bonus Chip!
    const chipColor = afterYellow.factories[1].bonusChip!;
    const afterChip = applyDuelAction(afterYellow, { kind: 'take_bonus_chip', factoryIndex: 1 });
    expect(afterChip.players[afterYellow.currentPlayerIndex].bonusChips).toContain(chipColor);
    expect(afterChip.factories[1].bonusChip).toBeNull();
  });

  it('has 9 joker and 9 special Dome-Plates, each with its own combination of 3 colors', () => {
    for (const kind of ['joker', 'special'] as const) {
      const combos = DUEL_DOME_PLATES.filter((p) => p.kind === kind).map((p) => {
        const colors = p.cells.filter((c) => c !== kind);
        expect(new Set(colors).size).toBe(3);
        return [...colors].sort().join();
      });
      expect(combos).toHaveLength(9);
      expect(new Set(combos).size).toBe(9);
    }
  });

  it('supports Bonus Chip 2-matching and 3-any substitution, broken tile penalties (-1,-2,-3,-4), and Special Dome auto-fill scoring', () => {
    // 2 matching chips = 1 missing tile; 3 any chips = 1 missing tile
    expect(findBonusChipsToComplete(['blue', 'blue'], 'blue', 1)).toHaveLength(2);
    expect(findBonusChipsToComplete(['red', 'yellow', 'black'], 'blue', 1)).toHaveLength(3);
    expect(findBonusChipsToComplete(['red', 'yellow'], 'blue', 1)).toBeNull();
    expect(findBonusChipsToComplete(['blue', 'blue', 'red', 'yellow', 'black'], 'blue', 2)).toHaveLength(5);

    expect(computeBrokenTilePenalty(0)).toBe(0);
    expect(computeBrokenTilePenalty(1)).toBe(1);
    expect(computeBrokenTilePenalty(2)).toBe(3);
    expect(computeBrokenTilePenalty(3)).toBe(6);
    expect(computeBrokenTilePenalty(4)).toBe(10);
    expect(computeBrokenTilePenalty(6)).toBe(10); // capped at 4 slots (-10 max)

    // Special Dome auto-fill test
    const base = createDuelGame(makeOptions({ mode: 'pass_and_play', seed: 303 }));
    const specialPlate = { id: 'test-s', kind: 'special', cells: ['blue', 'cyan', 'red', 'special'] } as const;
    const placedDome = createPlacedDome(specialPlate, 0);
    // Pre-fill 'blue' (0,0) and 'cyan' (0,1); when 'red' lands on (1,0), 'special' at (1,1) MUST auto-fill and score!
    placedDome.tiles = ['blue', 'cyan', null, null];

    const p0: DuelPlayer = {
      ...base.players[0],
      score: 10,
      passed: true,
      domeTokensLeft: 0,
      hasFirstPlayerToken: false,
      domes: [placedDome, null, null, null, null, null, null, null, null],
      lines: base.players[0].lines.map((l, idx) =>
        idx === 1 ? { capacity: 2, color: 'red', count: 2 } : l
      ),
    };
    const p1: DuelPlayer = {
      ...base.players[1],
      passed: false,
      domeTokensLeft: 0,
      hasFirstPlayerToken: false,
    };

    const readyToScore: DuelGameState = {
      ...base,
      phase: 'play',
      currentPlayerIndex: 1,
      players: [p0, p1],
      factories: base.factories.map((f) => ({ ...f, sun: [], moon: [] })),
      bag: Array(61).fill('blue'), // 2 on ceiling + 2 on line + 61 in bag = 65
      tower: [],
    };
    expect(countTotalDuelColoredTiles(readyToScore)).toBe(DUEL_TOTAL_COLORED_TILES);
    expect(computeDuelPlacementScore(p0, 1, 0)).toBe(2); // vertically connected to (0,0)

    // No tiles, chips or domes are available, so Player 2 must pass -> triggers Phase 2 Dome-Tiling!
    const nextRound = applyDuelAction(readyToScore, { kind: 'pass' });
    expect(nextRound.round).toBe(2);
    expect(nextRound.players[0].domes[0]?.tiles).toEqual(['blue', 'cyan', 'red', 'special']);
    // 'red' at (1,0) scores 2 (vertical with blue); the auto-filled 'special' sits in row 2 and scores its printed 2. Total +4 -> 14
    expect(nextRound.players[0].score).toBe(14);
    expect(countTotalDuelColoredTiles(nextRound)).toBe(DUEL_TOTAL_COLORED_TILES);
  });

  it('evaluates all 8 official Scoring Tablets accurately', () => {
    const base = createDuelGame(makeOptions({ seed: 404 }));
    const jPlate = createPlacedDome({ id: 'test-j', kind: 'joker', cells: ['blue', 'cyan', 'yellow', 'joker'] }, 0);
    const sPlate = createPlacedDome({ id: 'test-s', kind: 'special', cells: ['blue', 'cyan', 'red', 'special'] }, 0);
    // Fill every cell of all 9 domes (using jPlate on corners & sPlate in middle with top row filled)
    const fullJ = { ...jPlate, tiles: ['blue', 'cyan', 'yellow', 'red'] as typeof jPlate.tiles };
    const halfS = { ...sPlate, tiles: ['blue', 'cyan', null, null] as typeof sPlate.tiles }; // 1 empty special!

    const p: DuelPlayer = {
      ...base.players[0],
      domes: [fullJ, fullJ, fullJ, fullJ, halfS, fullJ, fullJ, fullJ, fullJ],
    };

    // Rows 0,1,2,4,5 complete (5 rows -> +15), Cols 0,1,4,5 complete (4 cols -> +28), 4 corner domes (+22)
    expect(evaluateScoringTablet(p, 'complete_rows')).toBe(5 * 3);
    expect(evaluateScoringTablet(p, 'complete_columns')).toBe(4 * 7);
    expect(evaluateScoringTablet(p, 'corner_domes')).toBe(3 + 3 + 8 + 8);
    expect(evaluateScoringTablet(p, 'all_jokers')).toBe(8 * 2); // all 8 jokers filled!
    expect(evaluateScoringTablet(p, 'empty_specials')).toBe(-3); // 1 empty special in center dome!
    expect(evaluateScoringTablet(p, 'outer_ring')).toBe(20); // all 20 perimeter tiles filled!
    expect(evaluateScoringTablet(p, 'complete_diagonals')).toBe(0); // center (3,3) is null
  });

  it('supports Coach advice, Pass & Play handoff, and human Dome placement / Tiling choice', () => {
    let state = createDuelGame(makeOptions({ mode: 'pass_and_play', privacyHandoff: true, seed: 505 }));
    state = applyDuelSetupDome(state, 0, 0, 0);
    state = applyDuelSetupDome(state, 0, 0, 0);

    const advice = getDuelCoachAdvice(state);
    expect(advice).not.toBeNull();
    expect(advice?.reasonEn.length).toBeGreaterThan(5);
    expect(advice?.reasonPt.length).toBeGreaterThan(5);

    state = toggleDuelCoachHints(state);
    expect(state.coachEnabled).toBe(false);

    // Human claims Dome-Plate from market -> enters place_dome -> installs it -> handoff to P2!
    const claimed = applyDuelAction(state, { kind: 'claim_dome_market', marketIndex: 0 });
    expect(claimed.phase).toBe('place_dome');
    const placed = applyDuelPlaceDome(claimed, 1, 2);
    expect(placed.phase).toBe('handoff');
    const resumed = dismissDuelHandoff(placed);
    expect(resumed.phase).toBe('play');
    expect(resumed.currentPlayerIndex).toBe(1);
  });

  it('completes full 5-round AI vs AI simulations across starter & random tablets while preserving 65 colored tiles on every turn', () => {
    const configs: Array<{ preset: 'starter' | 'random'; diff: 'apprentice' | 'artisan' | 'master'; seed: number }> = [
      { preset: 'starter', diff: 'master', seed: 1001 },
      { preset: 'random', diff: 'artisan', seed: 2002 },
      { preset: 'random', diff: 'apprentice', seed: 3003 },
      { preset: 'random', diff: 'master', seed: 4004 },
    ];

    for (const cfg of configs) {
      let state = createDuelGame(
        makeOptions({ tabletPreset: cfg.preset, aiDifficulty: cfg.diff, seed: cfg.seed })
      );
      state = {
        ...state,
        players: [
          { ...state.players[0], isAI: true, aiDifficulty: cfg.diff },
          { ...state.players[1], isAI: true, aiDifficulty: cfg.diff },
        ],
      };

      let steps = 0;
      const maxSteps = 500;
      while (state.phase !== 'game_over' && steps < maxSteps) {
        expect(countTotalDuelColoredTiles(state)).toBe(DUEL_TOTAL_COLORED_TILES);
        expect(isValidDuelState(state)).toBe(true);

        if (state.phase === 'setup_dome') {
          const pick = chooseDuelAISetupDome(state, cfg.diff);
          state = applyDuelSetupDome(state, pick.marketIndex, pick.domeSlot, pick.rotation);
        } else if (state.phase === 'tiling_choice' && state.pendingTiling) {
          state = applyDuelTilingChoice(state, state.pendingTiling.validCols[0]);
        } else {
          const legal = getLegalDuelActions(state);
          expect(legal.length).toBeGreaterThan(0);
          const action = chooseDuelAIAction(state, cfg.diff);
          const next = applyDuelAction(state, action);
          expect(next).not.toBe(state);
          state = next;
        }
        steps++;
      }

      expect(state.phase).toBe('game_over');
      expect(countTotalDuelColoredTiles(state)).toBe(DUEL_TOTAL_COLORED_TILES);
      expect(state.finalBreakdowns).toHaveLength(2);
      expect(state.winnerIndex === 0 || state.winnerIndex === 1).toBe(true);
      // Both players should have filled all 9 dome slots by Round 5 (or close if score hit 0)
      expect(state.players[0].domes.filter(Boolean).length).toBeGreaterThanOrEqual(7);
      expect(state.players[1].domes.filter(Boolean).length).toBeGreaterThanOrEqual(7);
    }
  });

  describe('official rules', () => {
    const inPlay = (overrides: Partial<DuelNewGameOptions> = {}) => {
      let state = createDuelGame(makeOptions({ mode: 'pass_and_play', ...overrides }));
      state = applyDuelSetupDome(state, 0, 0, 0);
      return applyDuelSetupDome(state, 0, 0, 0);
    };

    it('gives the Starting Player tile to the first player taking from the Large Factory Moon, not its Sun', () => {
      let state = inPlay({ seed: 101 });
      state = {
        ...state,
        factories: state.factories.map((f, i) =>
          i === 0
            ? { ...f, sun: ['blue', 'blue', 'yellow', 'red', 'red'] }
            : { ...f, sun: [], moon: ['black', 'black', 'cyan', 'cyan'] }
        ),
      };
      const afterSun = applyDuelAction(state, { kind: 'draft_sun', factoryIndex: 0, color: 'blue', targetLine: 1 });
      expect(afterSun.largeFactoryHasFirstToken).toBe(true);
      expect(afterSun.players.some((p) => p.hasFirstPlayerToken)).toBe(false);

      // A color found only on the small Moon stacks leaves the tile where it is
      const afterSmallMoon = applyDuelAction(afterSun, { kind: 'draft_moon', color: 'cyan', targetLine: 5 });
      expect(afterSmallMoon.largeFactoryHasFirstToken).toBe(true);

      const afterLargeMoon = applyDuelAction(afterSmallMoon, { kind: 'draft_moon', color: 'red', targetLine: 2 });
      expect(afterLargeMoon.largeFactoryHasFirstToken).toBe(false);
      expect(afterLargeMoon.players[0].hasFirstPlayerToken).toBe(true);
      expect(afterLargeMoon.firstPlayerIndex).toBe(0);
    });

    it('allows passing only when no other action is possible', () => {
      const state = inPlay();
      const domesPlaced: DuelGameState = {
        ...state,
        players: [
          { ...state.players[0], domeTokensLeft: 0 },
          { ...state.players[1], domeTokensLeft: 0 },
        ],
      };
      expect(getLegalDuelActions(domesPlaced).some((a) => a.kind === 'pass')).toBe(false);
      expect(applyDuelAction(domesPlaced, { kind: 'pass' })).toBe(domesPlaced);

      const nothingLeft = { ...domesPlaced, factories: domesPlaced.factories.map((f) => ({ ...f, sun: [] })) };
      expect(getLegalDuelActions(nothingLeft)).toEqual([{ kind: 'pass' }]);
    });

    it('breaks every tile of a line, complete or not, once its 3 domes have no room for the color', () => {
      const base = inPlay();
      const noRoomForRed = createPlacedDome(DUEL_DOME_PLATES.find((d) => d.kind === 'special' && !d.cells.includes('red'))!, 0);
      const fullRow = (p: DuelPlayer) => p.domes.map((d, i) => (i >= 6 ? noRoomForRed : d));
      const withLine = (p: DuelPlayer, row: number, count: number, domes = p.domes): DuelPlayer => ({
        ...p,
        domeTokensLeft: 0,
        bonusChips: [],
        hasFirstPlayerToken: false,
        score: 20,
        domes,
        lines: p.lines.map((l, i) => (i === row ? { ...l, color: 'red', count } : l)),
      });
      const endRound = (a: DuelPlayer, b: DuelPlayer) => {
        const start: DuelGameState = {
          ...base,
          players: [a, b],
          bag: [],
          tower: [],
          factories: base.factories.map((f) => ({ ...f, sun: [], moon: [] })),
        };
        return applyDuelAction(applyDuelAction(start, { kind: 'pass' }), { kind: 'pass' });
      };
      const [p0, p1] = base.players;

      // Row 5 complete with 5 tiles: 4 break (-10) and 1 goes to the Tower. Row 5 with 3 of 5: 3 break (-6).
      const broke = endRound(withLine(p0, 4, 5, fullRow(p0)), withLine(p1, 4, 3, fullRow(p1)));
      expect(broke.round).toBe(base.round + 1);
      expect(broke.players.map((p) => p.score)).toEqual([10, 14]);
      expect(broke.players.map((p) => p.lines[4].count)).toEqual([0, 0]);
      expect(countTotalDuelColoredTiles(broke)).toBe(8);

      // With a dome still missing in that row, the tiles wait on the line at no cost
      const waits = endRound(withLine(p0, 4, 5, p0.domes.map((d, i) => (i >= 6 ? null : d))), withLine(p1, 4, 0));
      expect(waits.players[0].score).toBe(20);
      expect(waits.players[0].lines[4].count).toBe(5);
    });

    it('sells face-down domes at 1 pt each, then keeps one and returns the rest under the pile in the chosen order', () => {
      const state = inPlay();
      const pile = state.domeDeck.map((p) => p.id);
      const [third, second, first] = pile.slice(-3);

      let s = applyDuelAction(state, { kind: 'claim_dome_deck' });
      expect(s.phase).toBe('draw_dome');
      s = applyDuelDrawAnotherDome(applyDuelDrawAnotherDome(s));
      expect(s.players[0].score).toBe(DUEL_STARTING_SCORE - 3);
      expect(s.players[0].domeTokensLeft).toBe(1);
      expect(applyDuelPickDrawnDome(s, 0)).toBe(s); // fronts are still hidden

      s = applyDuelRevealDrawnDomes(s);
      expect(applyDuelDrawAnotherDome(s)).toBe(s); // no more buying after looking
      expect(s.pendingDraw?.plates.map((p) => p.id)).toEqual([first, second, third]);

      s = applyDuelPickDrawnDome(s, 1); // keep the second
      s = applyDuelPickDrawnDome(s, 1); // return the third first, so the first ends up at the very bottom
      expect(s.phase).toBe('place_dome');
      expect(s.pendingDraw).toBeUndefined();
      expect(s.pendingDome?.plate.id).toBe(second);
      expect(s.domeDeck.map((p) => p.id)).toEqual([first, third, ...pile.slice(0, -3)]);
    });

    it('cannot buy another dome without points and places a single drawn dome directly', () => {
      const state = inPlay();
      const poor: DuelGameState = { ...state, players: [{ ...state.players[0], score: 1 }, state.players[1]] };
      const drawn = applyDuelAction(poor, { kind: 'claim_dome_deck' });
      expect(applyDuelDrawAnotherDome(drawn)).toBe(drawn);
      expect(applyDuelRevealDrawnDomes(drawn).phase).toBe('place_dome');
    });

    it('lets every level choose a starting dome for any seed', () => {
      for (let seed = 1; seed <= 300; seed++) {
        const state = createDuelGame(makeOptions({ seed, aiDifficulty: 'apprentice' }));
        const pick = chooseDuelAISetupDome(state, 'apprentice');
        expect(state.domeMarket[pick.marketIndex]).not.toBeNull();
      }
    });
  });
});
