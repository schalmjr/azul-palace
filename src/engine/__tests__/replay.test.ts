import { describe, expect, it } from 'vitest';
import type { DraftMove, GameState, WallVariant } from '../../types/game';
import { chooseAIMove, getCoachSuggestion } from '../ai';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame } from '../gameReducer';
import {
  buildReplaySteps,
  recordAction,
  replayLogFromStates,
  reviewReplay,
  rewindReplayLog,
  startReplayLog,
  type ReplayLog,
} from '../replay';
import { rankMoves } from '../search';
import { sanitizeBundle } from '../storage';

type Difficulty = 'apprentice' | 'master';

function advance(s: GameState, difficulty: Difficulty): GameState {
  if (s.phase === 'drafting') return applyDraftMove(s, chooseAIMove(s, difficulty)!);
  if (s.phase === 'wall_choice') return applyWallColumnChoice(s, s.pendingWallChoice!.legalCols.at(-1)!);
  return continueFromRoundRecap(s);
}

function playMatch(seed: number, variant: WallVariant = 'standard', difficulty: Difficulty = 'apprentice') {
  const states = [createNewGame({ mode: 'pass_and_play', variant, playerCount: 2, seed })];
  let log: ReplayLog = startReplayLog(states[0]);
  while (states.at(-1)!.phase !== 'game_over') {
    const prev = states.at(-1)!;
    const next = advance(prev, difficulty);
    log = recordAction(log, prev, next);
    states.push(next);
  }
  return { states, log };
}

describe('match replay', () => {
  it.each([
    [1, 'standard'],
    [2, 'variant'],
    [3, 'variant'],
    [4, 'crystal_double'],
    [5, 'crystal_bonus'],
  ] as const)('rebuilds every board of match %i (%s)', (seed, variant) => {
    const { states, log } = playMatch(seed, variant);
    const steps = buildReplaySteps(JSON.parse(JSON.stringify(log)) as ReplayLog)!;
    expect([steps[0].before, ...steps.map((s) => s.after)]).toEqual(states);
  });

  it('follows undo, and starts from the current board when older actions are unknown', () => {
    const { states, log } = playMatch(4);
    const undone = rewindReplayLog(log, states[5])!;
    expect(undone.actions).toHaveLength(5);
    expect(buildReplaySteps(undone)!.at(-1)!.after).toEqual(states[5]);

    const late = recordAction(undefined, states[5], states[6]);
    expect(late.start).toBe(states[5]);
    expect(rewindReplayLog(late, states[3])).toEqual(startReplayLog(states[3]));
  });

  it('rebuilds an online table, including one whose ending was disputed', () => {
    const { states, log } = playMatch(5);
    expect(replayLogFromStates(states)).toEqual(log);
    const end = states.at(-1)!;
    expect(replayLogFromStates([...states, end, end])).toEqual(log);
    // A forged early ending that was disputed leaves no trace
    const forged = { ...states[3], phase: 'game_over' as const };
    expect(replayLogFromStates([...states.slice(0, 4), forged, ...states.slice(4)])).toEqual(log);
    expect(replayLogFromStates([])).toBeNull();
  });

  it('refuses a log whose moves are not legal', () => {
    const { log } = playMatch(6);
    expect(buildReplaySteps({ ...log, actions: [log.actions[0], log.actions[0]] })).toBeNull();
  });

  it('refuses Gray Wall matches against the computer recorded before it changed how it picks spaces', () => {
    const start = createNewGame({ mode: 'solo', variant: 'variant', playerCount: 2, seed: 6 });
    const log = recordAction(undefined, start, applyDraftMove(start, chooseAIMove(start, 'apprentice')!));
    expect(buildReplaySteps(log)).toHaveLength(1);
    expect(buildReplaySteps({ ...log, engine: undefined })).toBeNull();
    expect(buildReplaySteps({ ...playMatch(6).log, engine: undefined })).not.toBeNull();
  });

  it('survives being saved, and is dropped rather than losing the match when damaged', () => {
    const { states, log } = playMatch(7);
    const bundle = { state: states.at(-1)!, history: [], replay: log };
    const saved = JSON.parse(JSON.stringify(bundle));
    expect(sanitizeBundle(saved)!.replay).toEqual(JSON.parse(JSON.stringify(log)));
    saved.replay.actions[0].action = { kind: 'draft' };
    expect(sanitizeBundle(saved)).toEqual({ state: saved.state, history: [] });
  });
});

describe('best missed move', () => {
  const lead = (state: GameState, move: DraftMove) =>
    rankMoves(state).find((r) => JSON.stringify(r.move) === JSON.stringify(move))!.score;

  it('finds a turn where the Coach had a clearly better move, and explains it', () => {
    const steps = buildReplaySteps(playMatch(8).log)!;
    const { missed, strong, turns } = reviewReplay(steps, 0);
    const { before, action } = steps[missed!.stepIndex];
    expect(before.activePlayerIndex).toBe(0);
    expect(action).toEqual({ kind: 'draft', move: missed!.played });
    expect(lead(before, missed!.better) - lead(before, missed!.played)).toBeGreaterThanOrEqual(2);
    expect(missed!.reasonEn).toContain('Take');
    expect(strong).toBeLessThan(turns);
  });

  it('has nothing to criticize when the player always takes the Coach’s move', () => {
    const review = reviewReplay(buildReplaySteps(playMatch(9, 'standard', 'master').log)!, 1);
    expect(review.missed).toBeNull();
    expect(review.strong).toBe(review.turns);
  });

  it('does not count taking the same tiles from an identical factory as a miss', () => {
    const start = createNewGame({ mode: 'pass_and_play', variant: 'standard', playerCount: 2, seed: 1 });
    start.factories[1] = [...start.factories[0]].reverse();
    const best = getCoachSuggestion({ ...start, factories: [start.factories[0], start.factories[1]] })!.move;
    const twin = { ...best, source: { kind: 'factory' as const, index: 1 } };
    const state = { ...start, factories: [start.factories[0], start.factories[1]] };
    const log = recordAction(undefined, state, applyDraftMove(state, twin));
    expect(reviewReplay(buildReplaySteps(log)!, 0).missed).toBeNull();
  });
});
