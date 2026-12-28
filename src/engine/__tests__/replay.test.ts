import { describe, expect, it } from 'vitest';
import type { GameState, WallVariant } from '../../types/game';
import { chooseAIMove, evaluateMove, getCoachSuggestion } from '../ai';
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
import { getLegalDraftMoves } from '../rules';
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
  it('finds the turn furthest below the Coach and explains the better move', () => {
    const { log } = playMatch(8);
    const steps = buildReplaySteps(log)!;
    const { missed, matched, turns } = reviewReplay(steps, 0);
    const gapAt = (i: number) => {
      const { before, action } = steps[i];
      if (action.kind !== 'draft' || before.activePlayerIndex !== 0) return 0;
      const scores = getLegalDraftMoves(before).map((m) => evaluateMove(before, 0, m, 'master'));
      return Math.max(...scores) - evaluateMove(before, 0, action.move, 'master');
    };
    const gaps = steps.map((_, i) => gapAt(i));
    expect(gaps[missed!.stepIndex]).toBe(Math.max(...gaps));
    const coach = getCoachSuggestion(steps[missed!.stepIndex].before)!;
    expect(missed).toMatchObject({ better: coach.move, reasonEn: coach.reasonEn });
    expect(missed!.better).not.toEqual(missed!.played);
    expect(matched).toBeLessThan(turns);
  });

  it('reports no miss to a player who always matches the Coach', () => {
    const steps = buildReplaySteps(playMatch(9, 'standard', 'master').log)!;
    const review = reviewReplay(steps, 1);
    expect(review.missed).toBeNull();
    expect(review.matched).toBe(review.turns);
  });
});
