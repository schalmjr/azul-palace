import { describe, expect, it } from 'vitest';
import type { DraftMove, GameState, TileColor, WallVariant } from '../../types/game';

import { chooseAIMove, chooseAIWallCol } from '../ai';
import { getPrintedColor } from '../boards';
import { TILE_COLORS } from '../constants';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { calculateFinalBonuses, calculateFloorPenalty, canCompleteAnyRow, canCompleteRow, getLegalDraftMoves, getLegalWallCols, scoreWallPlacement } from '../rules';
import { endsInLoss, searchBestMove } from '../search';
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
  it('prints each color once on both sides', () => {
    for (const side of SIDES) {
      const printed = Array.from({ length: 25 }, (_, i) => getPrintedColor(side, Math.floor(i / 5), i % 5));
      expect(printed.filter((c) => c !== null).sort()).toEqual([...TILE_COLORS].sort());
    }
  });

  it('keeps printed spaces for their own color, which may still go elsewhere in the row', () => {
    expect(getLegalWallCols(emptyWall(), 'crystal_double', 0, 'red')).toEqual([0, 1, 2, 4]);
    expect(getLegalWallCols(emptyWall(), 'crystal_double', 0, 'black')).toEqual([0, 1, 2, 3, 4]);
    const wall = emptyWall();
    wall[3][3] = 'black';
    expect(getLegalWallCols(wall, 'crystal_double', 0, 'black')).toEqual([0, 1, 2, 4]);
  });

  it('doubles the rulebook example of a run of 3 across and 2 down to 10 points', () => {
    const wall = emptyWall();
    wall[2][0] = 'red';
    wall[2][1] = 'blue';
    wall[1][2] = 'black';
    wall[2][2] = 'yellow';
    expect(scoreWallPlacement(wall, 2, 2, 'crystal_double')).toMatchObject({ points: 10, doubled: true });
    expect(scoreWallPlacement(wall, 2, 2, 'crystal_bonus')).toMatchObject({ points: 5, doubled: false });
    expect(scoreWallPlacement(wall, 2, 1, 'crystal_double')).toMatchObject({ points: 3, doubled: false });
  });

  it('carries a doubled score into the total and the round recap', () => {
    const choice = finishDraft(readyToTile('crystal_double', 2, 'yellow'));
    expect(choice.pendingWallChoice?.legalCols).toContain(2);
    const doubled = applyWallColumnChoice(choice, 2);
    expect(doubled.players[0].score).toBe(2);
    expect(doubled.lastRoundRecap!.summaries[0].placements[0]).toMatchObject({ points: 2, doubled: true });
    const plain = applyWallColumnChoice(choice, 0);
    expect(plain.players[0].score).toBe(1);
    expect(plain.lastRoundRecap!.summaries[0].placements[0]).not.toHaveProperty('doubled');
  });

  it('breaks a finished line onto the floor when only another color\'s printed space is left', () => {
    const s = readyToTile('crystal_double', 0, 'red');
    const { wall } = s.players[0];
    wall[2][0] = wall[1][1] = wall[3][2] = wall[4][4] = 'red';
    const end = finishDraft(s);
    expect(end.phase).toBe('round_recap');
    expect(end.players[0].wall[0]).toEqual([null, null, null, null, null]);
    expect(end.players[0].patternLines[0].count).toBe(0);
    expect(end.lastRoundRecap!.summaries[0]).toMatchObject({ placements: [], floorItems: ['red'], floorPenalty: 1 });
  });

  /** Each row holds its printed color away from the printed space, which nothing else may fill. */
  function blockedWall() {
    const wall = emptyWall();
    wall[0][0] = 'black';
    wall[1][1] = 'teal';
    wall[2][0] = 'yellow';
    wall[3][0] = 'blue';
    wall[4][0] = 'red';
    return wall;
  }

  it('knows when a wall can no longer complete any row', () => {
    for (const v of ['standard', 'variant', ...SIDES] as const) expect(canCompleteAnyRow(emptyWall(), v)).toBe(true);
    expect(canCompleteAnyRow(blockedWall(), 'crystal_double')).toBe(false);
    expect(canCompleteAnyRow(blockedWall(), 'variant')).toBe(true);
    // Every missing color has a space, but red and yellow both need the same one
    const wall = blockedWall();
    wall[0] = ['blue', null, null, 'black', 'teal'];
    expect(canCompleteAnyRow(wall, 'crystal_double')).toBe(true);
    wall[3][1] = 'red';
    wall[2] = [null, 'yellow', null, null, null];
    expect(canCompleteAnyRow(wall, 'crystal_double')).toBe(false);
  });

  it('counts a row as blocked when its unfinished line has a color with no space left', () => {
    const wall = emptyWall();
    for (let i = 0; i < 4; i++) wall[i][i] = 'blue';
    expect(canCompleteRow(wall, 'variant', 4)).toBe(true);
    wall[4][4] = 'red';
    expect(canCompleteRow(wall, 'variant', 4)).toBe(false);
  });

  it('sees that blocking the last open row ends the match too', () => {
    const s = createNewGame({ mode: 'solo', variant: 'crystal_double', playerCount: 2, seed: 1 });
    // Row 4 only lacks yellow, in the one column where row 2 can take it
    const almostBlocked = blockedWall();
    almostBlocked[3] = ['black', 'red', null, 'teal', 'blue'];
    almostBlocked[1] = [null, 'teal', null, 'black', 'red'];
    expect(canCompleteAnyRow(almostBlocked, 'crystal_double')).toBe(true);
    s.factories = s.factories.map(() => []);
    s.center = ['yellow', 'red'];
    s.centerHasFirstMarker = false;
    s.players[0].wall = almostBlocked;
    s.players[0].patternLines[1] = { capacity: 2, color: 'yellow', count: 1 };
    s.players[1].wall = blockedWall();
    const block: DraftMove = { source: { kind: 'center' }, color: 'yellow', target: { kind: 'line', row: 1 } };
    s.players[1].score = 60;
    expect(endsInLoss(s, block)).toBe(true);
    s.players[1].score = 0;
    expect(endsInLoss(s, block)).toBe(false);
  });

  it('lets the look-ahead see that the match ends when nobody can complete a row', () => {
    const s = readyToTile('crystal_double', 0, 'red');
    s.players[0].patternLines[0] = { capacity: 1, color: null, count: 0 };
    /** How much 20 more points are worth to player 1, who makes the round's last move from 10 behind. */
    const worth = (rivalWall: ReturnType<typeof emptyWall>) => {
      const value = (score: number) => {
        const walls = [rivalWall, blockedWall()];
        const players = s.players.map((p, i) => ({ ...p, wall: walls[i], score: i ? score : 30 }));
        return searchBestMove({ ...s, players }, { maxNodes: 100 })!.value;
      };
      return value(40) - value(20);
    };
    // Just the points while the match goes on, and also the win when it ends here
    expect(worth(emptyWall())).toBeCloseTo(20);
    expect(worth(blockedWall())).toBeGreaterThan(21);
  });

  it('ends the match with final scores once nobody can complete a row', () => {
    const s = readyToTile('crystal_double', 0, 'red');
    s.players[0].wall = blockedWall();
    s.players[0].patternLines[0] = { capacity: 1, color: null, count: 0 };
    expect(finishDraft(s).lastRoundRecap!.triggersGameEnd).toBe(false);

    s.players[0].score = 12;
    s.players[1].score = 7;
    s.players[1].wall = blockedWall();
    const recap = finishDraft(s);
    expect(recap.lastRoundRecap!.triggersGameEnd).toBe(true);
    const end = continueFromRoundRecap(recap);
    expect(end.phase).toBe('game_over');
    expect(end.finalBonuses).toHaveLength(2);
    expect(end.winnerIndices).toEqual([0]);
    expect(isLegalTransition(wire(recap), wire(end))).toBe(true);
    expect(isValidGameState(wire(end))).toBe(true);
  });

  it('ends real games in which taking the first open space blocked every row', () => {
    for (const seed of [11, 131, 143]) {
      let s = createNewGame({ mode: 'pass_and_play', variant: 'crystal_double', playerCount: 2, seed });
      for (let i = 0; i < 600 && s.phase !== 'game_over'; i++) {
        if (s.phase === 'drafting') {
          const moves = getLegalDraftMoves(s);
          s = applyDraftMove(s, moves.find((m) => m.target.kind === 'line') ?? moves[0]);
        } else if (s.phase === 'wall_choice') s = applyWallColumnChoice(s, s.pendingWallChoice!.legalCols[0]);
        else s = continueFromRoundRecap(s);
      }
      expect(s.phase, `seed ${seed}`).toBe('game_over');
      expect(s.finalBonuses!.map((b) => b.completedRows)).toEqual([0, 0]);
    }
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
    for (const [side, row, col] of [['crystal_double', 3, 4], ['crystal_bonus', 1, 1]] as const) {
      const s = createNewGame({ mode: 'solo', variant: side, playerCount: 2, seed: 1 });
      const cols = getLegalWallCols(s.players[1].wall, side, row, 'blue');
      expect(chooseAIWallCol(s, 1, row, 'blue', cols, 'artisan')).toBe(col);
    }
  });

  it('lets the Master beat the Artisan on both sides', () => {
    for (const side of SIDES) {
      let wins = 0;
      for (let game = 0; game < 4; game++) {
        const master = game % 2;
        let s = createNewGame({ mode: 'solo', variant: side, playerCount: 2, seed: game + 1 });
        s.players.forEach((p) => (p.isAI = true));
        for (let i = 0; i < 1500 && s.phase !== 'game_over'; i++) {
          if (s.phase === 'drafting') s = applyDraftMove(s, chooseAIMove(s, s.activePlayerIndex === master ? 'master' : 'artisan')!);
          else s = continueFromRoundRecap(s);
        }
        expect(s.phase).toBe('game_over');
        if (s.winnerIndices.includes(master)) wins++;
      }
      expect(wins, side).toBeGreaterThanOrEqual(3);
    }
  }, 60_000);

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
