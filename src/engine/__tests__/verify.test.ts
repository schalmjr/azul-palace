import { describe, expect, it } from 'vitest';
import type { GameState } from '../../types/game';
import { chooseAIMove } from '../ai';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from '../gameReducer';
import { isLegalOnlineDeal, isLegalTransition } from '../verify';

const wire = (s: GameState) => JSON.parse(JSON.stringify(s)) as GameState;
const NAMES = ['Ana', 'Bruno', 'Clara', 'Davi'];
const deal = (playerCount: 2 | 3 | 4, variant: 'standard' | 'variant', seed?: number) =>
  wire(createNewGame({ mode: 'online', variant, playerCount, playerNames: NAMES.slice(0, playerCount), coachEnabled: false, seed }));

describe('online move verification', () => {
  it('accepts every deal and move of honest games', () => {
    for (let game = 0; game < 24; game++) {
      const playerCount = (2 + (game % 3)) as 2 | 3 | 4;
      const variant = game % 2 ? 'variant' : 'standard';
      let s = deal(playerCount, variant);
      expect(isLegalOnlineDeal(s, variant, NAMES.slice(0, playerCount))).toBe(true);
      for (let i = 0; i < 1000 && s.phase !== 'game_over'; i++) {
        const next = wire(
          s.phase === 'drafting'
            ? applyDraftMove(s, chooseAIMove(s, 'apprentice')!)
            : s.phase === 'wall_choice'
              ? applyWallColumnChoice(s, s.pendingWallChoice!.legalCols.at(-1)!)
              : continueFromRoundRecap(s)
        );
        if (!isLegalTransition(s, next)) throw new Error(`Rejected an honest ${s.phase} step in game ${game}`);
        s = next;
      }
      expect(s.phase).toBe('game_over');
    }
  }, 30_000);

  it('does not care in which order another version of the app lists the same fields', () => {
    const reorder = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reorder)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)]))
          : v;
    const prev = createNewGame({ mode: 'online', variant: 'standard', playerCount: 2, seed: 2 });
    const next = applyDraftMove(prev, chooseAIMove(prev, 'artisan')!);
    expect(isLegalTransition(prev, reorder(next) as GameState)).toBe(true);
  });

  it('rejects forged results of an otherwise legal move', () => {
    const s = deal(2, 'standard', 11);
    const forgeries: Record<string, (n: GameState) => void> = {
      score: (n) => (n.players[0].score += 1),
      'wall tile': (n) => (n.players[0].wall[0][0] = 'blue'),
      "opponent's floor": (n) => n.players[1].floor.push('red'),
      'bag order': (n) => n.bag.reverse(),
      'extra turn': (n) => (n.activePlayerIndex = 0),
      'claimed move': (n) => (n.lastAction = null),
      phase: (n) => (n.phase = 'game_over'),
    };
    const honest = () => wire(applyDraftMove(s, chooseAIMove(s, 'master')!));
    expect(isLegalTransition(s, honest())).toBe(true);
    for (const [name, forge] of Object.entries(forgeries)) {
      const next = honest();
      forge(next);
      expect(isLegalTransition(s, next), name).toBe(false);
    }
    expect(isLegalTransition(s, s)).toBe(false);
  });

  it('rejects stacked decks, head starts, and boards for a different table', () => {
    const names = NAMES.slice(0, 2);
    const stacked = deal(2, 'standard');
    [stacked.bag[0], stacked.factories[0][0]] = ['blue', 'blue'];
    stacked.bag.sort();
    expect(isLegalOnlineDeal(stacked, 'standard', names)).toBe(false);
    const ahead = deal(2, 'standard');
    ahead.players[0].score = 5;
    expect(isLegalOnlineDeal(ahead, 'standard', names)).toBe(false);
    expect(isLegalOnlineDeal(deal(2, 'variant'), 'standard', names)).toBe(false);
    expect(isLegalOnlineDeal(deal(3, 'standard'), 'standard', names)).toBe(false);
  });
});
