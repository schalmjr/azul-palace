import { describe, expect, it } from 'vitest';
import type { AIDifficulty } from '../../types/game';
import { chooseDuelAIAction, chooseDuelAISetupDome } from '../duel/ai';
import { applyDuelAction, applyDuelSetupDome, createDuelGame } from '../duel/reducer';
import { chooseQgAIAction } from '../queensGarden/ai';
import { applyQgAction, createQgGame } from '../queensGarden/reducer';
import { chooseSintraAIMove } from '../sintra/ai';
import { applySintraMove, createSintraGame } from '../sintra/reducer';
import { chooseSpAIBonusPick, chooseSpAIDraft, chooseSpAIPlaceOrPass } from '../summerPavilion/ai';
import {
  applySpDraft,
  applySpPass,
  applySpPickBonus,
  applySpPlace,
  createSummerPavilionGame,
} from '../summerPavilion/reducer';

type Match = (levels: [AIDifficulty, AIDifficulty], seed: number) => [number, number];

const base = {
  mode: 'pass_and_play' as const,
  playerCount: 2 as const,
  aiDifficulty: 'master' as const,
  privacyHandoff: false,
  coachEnabled: false,
};

const playSummerPavilion: Match = (levels, seed) => {
  let s = createSummerPavilionGame({ ...base, boardSide: 'colored', seed });
  while (s.phase !== 'game_over') {
    const level = levels[s.currentPlayerIndex];
    if (s.phase === 'draft') s = applySpDraft(s, chooseSpAIDraft(s, level));
    else if (s.phase === 'bonus_pick') s = applySpPickBonus(s, chooseSpAIBonusPick(s, level));
    else {
      const d = chooseSpAIPlaceOrPass(s, level);
      s = d.kind === 'place' ? applySpPlace(s, d.move) : applySpPass(s, d.move);
    }
  }
  return [s.players[0].score, s.players[1].score];
};

const playSintra: Match = (levels, seed) => {
  let s = createSintraGame({ ...base, boardSide: 'A', seed });
  s = { ...s, players: s.players.map((p) => ({ ...p, isAI: true })) };
  while (s.phase !== 'game_over') s = applySintraMove(s, chooseSintraAIMove(s, levels[s.currentPlayerIndex]));
  return [s.players[0].score, s.players[1].score];
};

const playDuel: Match = (levels, seed) => {
  let s = createDuelGame({ ...base, tabletPreset: 'random', seed });
  s = { ...s, players: [{ ...s.players[0], isAI: true }, { ...s.players[1], isAI: true }] };
  while (s.phase !== 'game_over') {
    const level = levels[s.currentPlayerIndex];
    if (s.phase === 'setup_dome') {
      const pick = chooseDuelAISetupDome(s, level);
      s = applyDuelSetupDome(s, pick.marketIndex, pick.domeSlot, pick.rotation);
    } else s = applyDuelAction(s, chooseDuelAIAction(s, level));
  }
  return [s.players[0].score, s.players[1].score];
};

const playQueensGarden: Match = (levels, seed) => {
  let s = createQgGame({ ...base, seed });
  while (s.phase !== 'game_over') s = applyQgAction(s, chooseQgAIAction(s, levels[s.currentPlayerIndex]));
  return [s.players[0].score, s.players[1].score];
};

/** Wins of `strong` over `weak`, both seats played on every seed. */
function countWins(play: Match, strong: AIDifficulty, weak: AIDifficulty, seeds: number): number {
  let wins = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const first = play([strong, weak], seed * 31);
    const second = play([weak, strong], seed * 31);
    if (first[0] > first[1]) wins++;
    if (second[1] > second[0]) wins++;
  }
  return wins;
}

// Matches are seeded, so these results never vary between runs
describe.each([
  ['Summer Pavilion', playSummerPavilion],
  ['Sintra', playSintra],
  ['Duel', playDuel],
  ["Queen's Garden", playQueensGarden],
] as const)('%s difficulty levels', (_name, play) => {
  it('Master beats Artisan', () => {
    expect(countWins(play, 'master', 'artisan', 6)).toBeGreaterThanOrEqual(9);
  }, 60_000);

  it('Artisan beats Apprentice', () => {
    expect(countWins(play, 'artisan', 'apprentice', 40)).toBeGreaterThanOrEqual(50);
  }, 60_000);
});
