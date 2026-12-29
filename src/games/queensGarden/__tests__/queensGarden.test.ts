import { describe, expect, it } from 'vitest';
import { chooseQgAIAction, getQgCoachAdvice } from '../ai';
import {
  getFlowerCoords,
  hexKey,
  QG_STARTING_JOKERS,
  QG_STARTING_SCORE,
  QG_TOTAL_TILES,
  QG_UNLOCKABLE_DOCKS,
} from '../hex';
import {
  applyQgAction,
  createQgGame,
  dismissQgHandoff,
  toggleQgCoachHints,
} from '../reducer';
import {
  canPlaceHexAt,
  computeQgFinalBreakdown,
  computeQgRoundScore,
  countTotalQgBagTiles,
  findBestPayment,
  getLegalQgActions,
  previewAcquire,
} from '../rules';
import { isValidQgState } from '../storage';
import type { QgGameState, QgHexTile, QgNewGameOptions, QgPlayer } from '../types';

function makeOptions(overrides: Partial<QgNewGameOptions> = {}): QgNewGameOptions {
  return {
    mode: 'solo',
    playerCount: 2,
    aiDifficulty: 'master',
    privacyHandoff: false,
    coachEnabled: true,
    seed: 2021,
    ...overrides,
  };
}

describe("Azul: Queen's Garden (2021) Engine", () => {
  it('initializes 108 tiles, 36 expansions across 4 round stacks + supply, 15 pts, 3 Jokers, and 49 non-overlapping Gosper hexes', () => {
    // Verify all 7 flowers (-1, 0, 1..5) cover 49 unique hexes with ZERO overlaps!
    const allKeys = new Set<string>();
    for (const dock of [-1, 0, ...QG_UNLOCKABLE_DOCKS]) {
      for (const c of getFlowerCoords(dock)) {
        allKeys.add(hexKey(c.q, c.r));
      }
    }
    expect(allKeys.size).toBe(49);

    for (const playerCount of [2, 3, 4] as const) {
      const state = createQgGame(makeOptions({ playerCount, seed: 100 + playerCount }));
      expect(isValidQgState(state)).toBe(true);
      expect(countTotalQgBagTiles(state)).toBe(QG_TOTAL_TILES);
      expect(state.round).toBe(1);
      expect(state.stackTopTiles).toHaveLength(4);
      const perStack = playerCount === 2 ? 5 : playerCount === 3 ? 7 : 8;
      expect(state.roundStack).toHaveLength(perStack);
      expect(state.futureStacks).toHaveLength(3);
      const totalExps =
        state.roundStack.length +
        state.futureStacks.reduce((s, st) => s + st.length, 0) +
        state.supplyExpansions.length;
      expect(totalExps).toBe(36);

      for (const p of state.players) {
        expect(p.score).toBe(QG_STARTING_SCORE);
        expect(p.jokers).toBe(QG_STARTING_JOKERS);
        expect(Object.keys(p.cells)).toHaveLength(14); // Center Fountain (7) + Starter Statue (7)
      }
    }
  });

  it('acquires distinct color/pattern tiles, slides top stack to display, refills 4 tiles, and flips emptied expansions', () => {
    const base = createQgGame(makeOptions({ mode: 'pass_and_play', seed: 42 }));
    // Put 2 identical blue trees + 1 blue bird + 1 red tree on stackTopTiles
    const t1 = { id: 'qg-t1', color: 'blue' as const, pattern: 'tree' as const };
    const t2 = { id: 'qg-t2', color: 'blue' as const, pattern: 'tree' as const };
    const t3 = { id: 'qg-t3', color: 'blue' as const, pattern: 'bird' as const };
    const t4 = { id: 'qg-t4', color: 'red' as const, pattern: 'tree' as const };

    const state: QgGameState = {
      ...base,
      stackTopTiles: [t1, t2, t3, t4],
    };

    // Acquire 'blue': takes only ONE blue tree (deduped!) + 1 blue bird = 2 tiles; leftovers (t2 blue tree + t4 red tree) slide to display!
    const prev = previewAcquire(state, state.players[0], { kind: 'color', color: 'blue' });
    expect(prev.tiles).toHaveLength(2);
    expect(prev.fitsStorage).toBe(true);

    const next = applyQgAction(state, { kind: 'acquire_color', color: 'blue' });
    expect(next.players[0].storageTiles).toHaveLength(2);
    expect(next.displayClusters).toHaveLength(1);
    expect(next.displayClusters[0].tiles).toHaveLength(2); // t2 & t4 left on cluster!
    expect(next.displayClusters[0].flipped).toBe(false);
    expect(next.stackTopTiles).toHaveLength(4); // refilled 4 fresh tiles!
    expect(countTotalQgBagTiles(next)).toBe(QG_TOTAL_TILES);

    // Now acquire 'tree': takes BOTH distinct trees from cluster 0 (blue tree + red tree) -> cluster 0 flips face-up!
    const afterTree = applyQgAction(next, { kind: 'acquire_pattern', pattern: 'tree' });
    expect(afterTree.displayClusters[0].tiles).toHaveLength(0);
    expect(afterTree.displayClusters[0].flipped).toBe(true);
    expect(countTotalQgBagTiles(afterTree)).toBe(QG_TOTAL_TILES);
  });

  it('enforces dual-attribute hex adjacency, cost/Joker payments, and Fountain encirclement +2 Joker bonus', () => {
    const base = createQgGame(makeOptions({ mode: 'pass_and_play', seed: 77 }));
    // Place blue tree at (1,0), then test neighbors at (1,-1):
    // - blue tree (identical) -> ILLEGAL
    // - red bird (no match) -> ILLEGAL
    // - blue bird (same color, diff pattern) -> LEGAL
    // - red tree (diff color, same pattern) -> LEGAL
    const p0: QgPlayer = {
      ...base.players[0],
      jokers: 1,
      storageTiles: [
        { id: 's1', color: 'blue', pattern: 'bird' }, // cost 2 -> pays with s2 (same color) or 1 joker!
        { id: 's2', color: 'blue', pattern: 'tree' },
        { id: 's3', color: 'red', pattern: 'flower' }, // cost 4 -> needs 3 others; only 1 joker -> unaffordable!
      ],
      cells: {
        ...base.players[0].cells,
        '1,0': { ...base.players[0].cells['1,0'], tile: { id: 'p1', color: 'blue', pattern: 'tree' } },
      },
    };

    expect(canPlaceHexAt(p0, '1,-1', 'blue', 'tree')).toBe(false); // identical!
    expect(canPlaceHexAt(p0, '1,-1', 'red', 'bird')).toBe(false);  // neither color nor pattern matches!
    expect(canPlaceHexAt(p0, '1,-1', 'blue', 'bird')).toBe(true);  // matches color!
    expect(canPlaceHexAt(p0, '1,-1', 'red', 'tree')).toBe(true);   // matches pattern!

    // Payment solver: blue bird (cost 2) uses s2 (blue tree) with 0 Jokers!
    const payBird = findBestPayment(p0, 'blue', 'bird', { kind: 'tile', index: 0 });
    expect(payBird).toEqual({ tileIndices: [1], expansionIndices: [], jokersUsed: 0 });
    // red flower (cost 4) cannot be paid with only 1 Joker and no matching red/flower tiles
    expect(findBestPayment(p0, 'red', 'flower', { kind: 'tile', index: 2 })).toBeNull();

    // Encirclement test: 5 of 6 hexes around Fountain (0,0) filled with distinct blue patterns; 6th blue mosaic completes ring -> +2 Jokers!
    const ringCells = { ...base.players[0].cells };
    const ringCoords: Array<[string, 'mosaic' | 'bird' | 'butterfly' | 'flower' | 'star']> = [
      ['1,0', 'mosaic'],
      ['1,-1', 'bird'],
      ['0,-1', 'butterfly'],
      ['-1,0', 'flower'],
      ['-1,1', 'star'],
    ];
    ringCoords.forEach(([k, pat], i) => {
      ringCells[k] = { ...ringCells[k], tile: { id: `r${i}`, color: 'blue', pattern: pat } };
    });

    const encircPlayer: QgPlayer = {
      ...base.players[0],
      jokers: 1,
      storageTiles: [
        { id: 'last1', color: 'blue', pattern: 'tree' }, // cost 1 -> free!
      ],
      cells: ringCells,
    };
    const encState: QgGameState = {
      ...base,
      players: [encircPlayer, base.players[1]],
      bag: base.bag.slice(6), // keep total bag tiles 108
    };
    expect(countTotalQgBagTiles(encState)).toBe(QG_TOTAL_TILES);

    const afterRing = applyQgAction(encState, { kind: 'place_tile', tileIndex: 0, targetKey: '0,1' });
    expect(afterRing.players[0].cells['0,0'].featureScored).toBe(true);
    expect(afterRing.players[0].jokers).toBe(3); // 1 + 2 Fountain bonus!
    expect(countTotalQgBagTiles(afterRing)).toBe(QG_TOTAL_TILES);
  });

  it('computes Round Wheel scoring, connected-component Endgame Group scoring (3+ & 6-hex bonus), and storage adjustments', () => {
    const base = createQgGame(makeOptions({ seed: 99 }));
    // Build a 6-hex ring of ALL 6 distinct patterns in BLUE around (0,0) ->
    // - 1 connected BLUE color group of size 6: sum(1+2+3+4+5+6) = 21 pts + 6 bonus = 27!
    // - Plus a connected group of 3 BUTTERFLIES (3×3 = 9 pts) extending from (0,-1) to (1,-2) & (2,-2) if present,
    //   let's keep it clean on the starter garden: 6 blue hexes around Fountain + 2 more butterflies adjacent on Dock 0!
    const cells = { ...base.players[0].cells };
    const sixBlues: Array<[string, 'tree' | 'bird' | 'butterfly' | 'flower' | 'star' | 'mosaic']> = [
      ['1,0', 'butterfly'], // value 3, adjacent to Dock 0's (1,1) & (2,0)!
      ['1,-1', 'tree'],     // 1
      ['0,-1', 'bird'],     // 2
      ['-1,0', 'flower'],   // 4
      ['-1,1', 'star'],     // 5
      ['0,1', 'mosaic'],    // 6
    ];
    sixBlues.forEach(([k, pat], i) => {
      cells[k] = { ...cells[k], tile: { id: `b${i}`, color: 'blue', pattern: pat } };
    });
    // Add 2 more butterflies adjacent to '1,0' on Dock 0: '1,1' (red butterfly) & '2,0' (yellow butterfly) -> 3-butterfly group (9 pts)!
    cells['1,1'] = { ...cells['1,1'], tile: { id: 'bf1', color: 'red', pattern: 'butterfly' } };
    cells['2,0'] = { ...cells['2,0'], tile: { id: 'bf2', color: 'yellow', pattern: 'butterfly' } };

    const p: QgPlayer = {
      ...base.players[0],
      score: 20,
      jokers: 2, // +2
      storageTiles: [{ id: 'left1', color: 'red', pattern: 'flower' }], // -4
      storageExpansions: [],
      cells,
    };

    // Round 1 wheel: green (+2), tree (+1), blue (+2) -> 6 blue hexes × 2 + 1 tree × 1 = 13 pts!
    const r1 = computeQgRoundScore(p, 1);
    expect(r1.wheelPoints).toBe(13);
    expect(r1.pavilionPoints).toBe(0);

    const breakdown = computeQgFinalBreakdown(p);
    expect(breakdown.colorGroupPoints).toBe(21);   // 1+2+3+4+5+6
    expect(breakdown.patternGroupPoints).toBe(9);  // 3 butterflies × 3
    expect(breakdown.sixGroupBonus).toBe(6);       // 6-hex blue group!
    expect(breakdown.jokerBonus).toBe(2);
    expect(breakdown.storagePenalty).toBe(4);
    expect(breakdown.total).toBe(20 + 2 - 4 + 21 + 9 + 6); // 54
  });

  it('supports Coach advice, Pass & Play handoff, and first-to-pass -1 pt marker', () => {
    let state = createQgGame(makeOptions({ mode: 'pass_and_play', privacyHandoff: true, seed: 55 }));
    const advice = getQgCoachAdvice(state);
    expect(advice).not.toBeNull();
    expect(advice?.reasonEn.length).toBeGreaterThan(5);
    expect(advice?.reasonPt.length).toBeGreaterThan(5);

    state = toggleQgCoachHints(state);
    expect(state.coachEnabled).toBe(false);

    // First player passes -> loses 1 pt (15 -> 14), takes first player token, handoff to P2!
    const afterPass = applyQgAction(state, { kind: 'pass' });
    expect(afterPass.players[0].score).toBe(14);
    expect(afterPass.players[0].hasFirstPlayerToken).toBe(true);
    expect(afterPass.phase).toBe('handoff');
    const resumed = dismissQgHandoff(afterPass);
    expect(resumed.phase).toBe('play');
    expect(resumed.currentPlayerIndex).toBe(1);
  });

  it('completes full 4-round AI simulations (2P/3P/4P) while strictly conserving all 108 bag tiles on every turn', () => {
    const configs: Array<{ playerCount: 2 | 3 | 4; diff: 'apprentice' | 'artisan' | 'master'; seed: number }> = [
      { playerCount: 2, diff: 'master', seed: 1111 },
      { playerCount: 3, diff: 'artisan', seed: 2222 },
      { playerCount: 4, diff: 'apprentice', seed: 3333 },
    ];

    for (const cfg of configs) {
      let state = createQgGame(
        makeOptions({ playerCount: cfg.playerCount, aiDifficulty: cfg.diff, seed: cfg.seed })
      );
      state = {
        ...state,
        players: state.players.map((p) => ({ ...p, isAI: true, aiDifficulty: cfg.diff })),
      };

      let steps = 0;
      const maxSteps = 500;
      while (state.phase !== 'game_over' && steps < maxSteps) {
        expect(countTotalQgBagTiles(state)).toBe(QG_TOTAL_TILES);
        expect(isValidQgState(state)).toBe(true);
        const legal = getLegalQgActions(state);
        expect(legal.length).toBeGreaterThan(0);
        const action = chooseQgAIAction(state, cfg.diff);
        const next = applyQgAction(state, action);
        expect(next).not.toBe(state);
        state = next;
        steps++;
      }

      expect(state.phase).toBe('game_over');
      expect(countTotalQgBagTiles(state)).toBe(QG_TOTAL_TILES);
      expect(state.finalBreakdowns).toHaveLength(cfg.playerCount);
      expect(state.winnerIndices.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('needs a match with only one neighbor and never puts two identical hexagons in one group', () => {
    const base = createQgGame(makeOptions({ mode: 'pass_and_play', seed: 5 }));
    const garden = (tiles: Array<[string, QgHexTile['color'], QgHexTile['pattern']]>): QgPlayer => {
      const cells = { ...base.players[0].cells };
      tiles.forEach(([key, color, pattern]) => {
        cells[key] = { ...cells[key], tile: { id: `g-${key}`, color, pattern } };
      });
      return { ...base.players[0], cells };
    };

    // (1,-1) touches (1,0) and (0,-1)
    const mixed = garden([
      ['1,0', 'blue', 'tree'],
      ['0,-1', 'red', 'star'],
    ]);
    expect(canPlaceHexAt(mixed, '1,-1', 'blue', 'bird')).toBe(true); // matches the blue tree only
    expect(canPlaceHexAt(mixed, '1,-1', 'green', 'flower')).toBe(false); // matches neither

    // Blue chain (1,0) - (1,-1) - (0,-1): the next blue hexagon at (-1,0) joins the whole group
    const chain = garden([
      ['1,0', 'blue', 'tree'],
      ['1,-1', 'blue', 'bird'],
      ['0,-1', 'blue', 'star'],
    ]);
    expect(canPlaceHexAt(chain, '-1,0', 'blue', 'tree')).toBe(false); // identical one is not adjacent, but in the group
    expect(canPlaceHexAt(chain, '-1,0', 'blue', 'flower')).toBe(true);

    // Joining two groups that hold the same hexagon is not allowed either
    const twoGroups = garden([
      ['1,0', 'blue', 'tree'],
      ['0,-1', 'blue', 'tree'],
    ]);
    expect(canPlaceHexAt(twoGroups, '1,-1', 'blue', 'bird')).toBe(false);
  });

  it('lets a passing player discard stored hexagons for their value', () => {
    const base = createQgGame(makeOptions({ mode: 'pass_and_play', seed: 6 }));
    const [a, b, c, ...bag] = base.bag;
    const [exp, ...supply] = base.supplyExpansions;
    const stored = [
      { ...a, color: 'blue' as const, pattern: 'tree' as const },
      { ...b, color: 'red' as const, pattern: 'star' as const },
      { ...c, color: 'lime' as const, pattern: 'bird' as const },
    ];
    const state: QgGameState = {
      ...base,
      bag,
      supplyExpansions: supply,
      players: [
        { ...base.players[0], storageTiles: stored, storageExpansions: [{ ...exp, pattern: 'butterfly' }] },
        base.players[1],
      ],
    };
    const next = applyQgAction(state, { kind: 'pass', discardTiles: [1], discardExpansions: [0] });
    // -1 for passing first, -5 for the star, -3 for the butterfly expansion
    expect(next.players[0].score).toBe(QG_STARTING_SCORE - 9);
    expect(next.players[0].storageTiles).toEqual([stored[0], stored[2]]);
    expect(next.players[0].storageExpansions).toEqual([]);
    expect(next.supplyExpansions).toHaveLength(base.supplyExpansions.length);
    expect(countTotalQgBagTiles(next)).toBe(QG_TOTAL_TILES);
  });
});
