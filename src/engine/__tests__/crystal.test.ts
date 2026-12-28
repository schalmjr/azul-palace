import { describe, expect, it, vi } from 'vitest';
import type { GameState, TileColor, WallVariant } from '../../types/game';

// Made-up printed spaces, so the rules can be tested on their own. These are not the real boards.
vi.mock('../crystalLayouts', () => ({
  CRYSTAL_LAYOUTS: {
    crystal_double: [
      [null, 'blue', null, null, null],
      [null, null, null, 'yellow', null],
      ['red', null, null, null, null],
      [null, null, null, null, 'black'],
      [null, null, 'teal', null, null],
    ],
    crystal_bonus: [
      ['blue', null, null, null, null],
      [null, null, null, 'yellow', null],
      [null, null, 'teal', null, null],
      [null, 'red', null, null, null],
      [null, null, null, null, 'black'],
    ],
  },
}));

import { chooseAIMove, chooseAIWallCol } from '../ai';
import { getPrintedColor, PLAYABLE_VARIANTS } from '../boards';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { calculateFinalBonuses, calculateFloorPenalty, getLegalWallCols, scoreWallPlacement } from '../rules';
import { isValidGameState } from '../storage';
import { isLegalOnlineDeal, isLegalTransition } from '../verify';

const SIDES = ['crystal_double', 'crystal_bonus'] as const;
const emptyWall = () => Array.from({ length: 5 }, () => Array<TileColor | null>(5).fill(null));
const wire = (s: GameState) => JSON.parse(JSON.stringify(s)) as GameState;

/** A game one draft away from wall-tiling, with player 1 holding a full `color` line on `row`. */
function readyToTile(variant: WallVariant, row: number, color: TileColor): GameState {
  const s = createNewGame({ mode: 'pass_and_play', variant, playerCount: 2, seed: 3 });
  s.factories = s.factories.map(() => []);
  s.center = ['red'];
  s.centerHasFirstMarker = false;
  s.players[0].patternLines[row] = { capacity: row + 1, color, count: row + 1 };
  s.activePlayerIndex = 1;
  return s;
}
const finishDraft = (s: GameState) =>
  applyDraftMove(s, { source: { kind: 'center' }, color: 'red', target: { kind: 'floor' } });

describe('Crystal Mosaic', () => {
  it('offers both sides once their layouts are known', () => {
    expect(PLAYABLE_VARIANTS).toEqual(['standard', 'variant', ...SIDES]);
  });

  it('keeps printed spaces for their own color, which may still go elsewhere in the row', () => {
    expect(getLegalWallCols(emptyWall(), 'crystal_double', 0, 'red')).toEqual([0, 2, 3, 4]);
    expect(getLegalWallCols(emptyWall(), 'crystal_double', 0, 'blue')).toEqual([0, 1, 2, 3, 4]);
    const wall = emptyWall();
    wall[3][1] = 'blue';
    expect(getLegalWallCols(wall, 'crystal_double', 0, 'blue')).toEqual([0, 2, 3, 4]);
  });

  it('doubles the rulebook example of a run of 3 across and 2 down to 10 points', () => {
    const wall = emptyWall();
    wall[1][1] = 'red';
    wall[1][2] = 'blue';
    wall[0][3] = 'teal';
    wall[1][3] = 'yellow';
    expect(scoreWallPlacement(wall, 1, 3, 'crystal_double')).toMatchObject({ points: 10, doubled: true });
    expect(scoreWallPlacement(wall, 1, 3, 'crystal_bonus')).toMatchObject({ points: 5, doubled: false });
    expect(scoreWallPlacement(wall, 1, 2, 'crystal_double')).toMatchObject({ points: 3, doubled: false });
  });

  it('carries a doubled score into the total and the round recap', () => {
    const choice = finishDraft(readyToTile('crystal_double', 1, 'yellow'));
    expect(choice.pendingWallChoice?.legalCols).toContain(3);
    const doubled = applyWallColumnChoice(choice, 3);
    expect(doubled.players[0].score).toBe(2);
    expect(doubled.lastRoundRecap!.summaries[0].placements[0]).toMatchObject({ points: 2, doubled: true });
    const plain = applyWallColumnChoice(choice, 0);
    expect(plain.players[0].score).toBe(1);
    expect(plain.lastRoundRecap!.summaries[0].placements[0]).not.toHaveProperty('doubled');
  });

  it('breaks a finished line onto the floor when only another color\'s printed space is left', () => {
    const s = readyToTile('crystal_double', 0, 'red');
    const { wall } = s.players[0];
    wall[2][0] = wall[1][2] = wall[3][3] = wall[4][4] = 'red';
    const end = finishDraft(s);
    expect(end.phase).toBe('round_recap');
    expect(end.players[0].wall[0]).toEqual([null, null, null, null, null]);
    expect(end.players[0].patternLines[0].count).toBe(0);
    expect(end.lastRoundRecap!.summaries[0]).toMatchObject({ placements: [], floorItems: ['red'], floorPenalty: 1 });
  });

  it('uses the lighter floor line on both sides', () => {
    for (const side of SIDES) {
      expect([0, 1, 2, 3, 4, 5, 6, 7, 9].map((n) => calculateFloorPenalty(n, side))).toEqual([0, 1, 1, 2, 4, 5, 7, 10, 10]);
    }
  });

  it('pays the bigger end bonuses only on the bonus side', () => {
    const player = createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 1 }).players[0];
    const colors: TileColor[] = ['blue', 'yellow', 'red', 'black', 'teal'];
    player.wall = player.wall.map((_, r) => colors.map((_, c) => colors[(c - r + 5) % 5]));
    const totals = (v: WallVariant) => {
      const b = calculateFinalBonuses(player, 0, v);
      return [b.rowBonus, b.colBonus, b.colorBonus];
    };
    expect(totals('crystal_bonus')).toEqual([15, 50, 60]);
    expect(totals('crystal_double')).toEqual([10, 35, 50]);
  });

  it('has the AI take a matching printed space rather than waste it', () => {
    for (const side of SIDES) {
      const s = createNewGame({ mode: 'solo', variant: side, playerCount: 2, seed: 1 });
      const cols = getLegalWallCols(s.players[1].wall, side, 1, 'yellow');
      expect(cols).toHaveLength(5);
      expect(chooseAIWallCol(s, 1, 1, 'yellow', cols, 'artisan')).toBe(3);
    }
  });

  it('plays full verified online games that respect the printed spaces', () => {
    const names = ['Ana', 'Bruno', 'Clara', 'Davi'];
    for (let game = 0; game < 24; game++) {
      const variant = SIDES[game % 2];
      const playerCount = (2 + (game % 3)) as 2 | 3 | 4;
      const playerNames = names.slice(0, playerCount);
      let s = wire(createNewGame({ mode: 'online', variant, playerCount, playerNames, coachEnabled: false, seed: game + 1 }));
      expect(isLegalOnlineDeal(s, variant, playerNames)).toBe(true);
      for (let i = 0; i < 1500 && s.phase !== 'game_over'; i++) {
        let next: GameState;
        if (s.phase === 'drafting') next = applyDraftMove(s, chooseAIMove(s, 'artisan')!);
        else if (s.phase === 'wall_choice') {
          const p = s.pendingWallChoice!;
          next = applyWallColumnChoice(s, chooseAIWallCol(s, p.playerIndex, p.row, p.color, p.legalCols, 'artisan'));
        } else next = continueFromRoundRecap(s);
        next = wire(next);
        expect(isLegalTransition(s, next)).toBe(true);
        expect(isValidGameState(next)).toBe(true);
        s = next;
      }
      expect(s.phase).toBe('game_over');
      for (const p of s.players) {
        p.wall.forEach((cells, r) =>
          cells.forEach((tile, c) => {
            const printed = getPrintedColor(variant, r, c);
            if (tile && printed) expect(tile).toBe(printed);
          })
        );
      }
    }
  });
});
