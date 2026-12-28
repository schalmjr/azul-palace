import type { DraftMove, GameState } from '../types/game';
import { evaluateMove, getCoachSuggestion } from './ai';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap } from './gameReducer';
import { getLegalDraftMoves } from './rules';

export type ReplayAction =
  | { kind: 'draft'; move: DraftMove }
  | { kind: 'wall'; col: number }
  | { kind: 'continue' };

/** A match as its first board plus every action since. The engine is deterministic, so that rebuilds every board. */
export interface ReplayLog {
  start: GameState;
  /** `at` is the actionCounter of the board the action was taken on, so undo knows what to drop. */
  actions: { at: number; action: ReplayAction }[];
}

export interface ReplayStep {
  before: GameState;
  action: ReplayAction;
  after: GameState;
}

export interface MissedMove {
  stepIndex: number;
  round: number;
  played: DraftMove;
  better: DraftMove;
  reasonEn: string;
  reasonPt: string;
}

export interface ReplayReview {
  /** Drafting turns the player took. */
  turns: number;
  /** Turns where the played move was rated as highly as the Coach's own pick. */
  matched: number;
  /** The turn that fell furthest short of the Coach's pick, or null when none fell clearly short. */
  missed: MissedMove | null;
}

export function startReplayLog(start: GameState): ReplayLog {
  return { start, actions: [] };
}

function actionBetween(prev: GameState, next: GameState): ReplayAction | null {
  switch (prev.phase) {
    case 'drafting': {
      const last = next.lastAction;
      if (!last || last.id === prev.lastAction?.id) return null;
      return { kind: 'draft', move: { source: last.source, color: last.color, target: last.target } };
    }
    case 'wall_choice': {
      const choice = prev.pendingWallChoice;
      if (!choice) return null;
      const before = prev.players[choice.playerIndex].wall[choice.row];
      const after = next.players[choice.playerIndex].wall[choice.row];
      const col = after.findIndex((tile, c) => tile !== null && before[c] === null);
      return col >= 0 ? { kind: 'wall', col } : null;
    }
    case 'round_recap':
      return next.phase === 'round_recap' ? null : { kind: 'continue' };
    default:
      return null;
  }
}

/** Add the action that took `prev` to `next`. A match saved before replays existed starts its log at `prev`. */
export function recordAction(log: ReplayLog | undefined, prev: GameState, next: GameState): ReplayLog {
  const base = log ?? startReplayLog(prev);
  const action = actionBetween(prev, next);
  return action ? { ...base, actions: [...base.actions, { at: prev.actionCounter, action }] } : base;
}

/** Forget everything done since `state`, after an undo. */
export function rewindReplayLog(log: ReplayLog | undefined, state: GameState): ReplayLog | undefined {
  if (!log) return undefined;
  if (state.actionCounter < log.start.actionCounter) return startReplayLog(state);
  return { ...log, actions: log.actions.filter((a) => a.at < state.actionCounter) };
}

/** Build a log from an online table's boards, in the order they were played. */
export function replayLogFromStates(states: GameState[]): ReplayLog | null {
  if (states.length === 0) return null;
  let base = states[0];
  let logAtBase = startReplayLog(base);
  let log = logAtBase;
  for (const next of states.slice(1)) {
    log = recordAction(logAtBase, base, next);
    // A disputed ending sends the table back to the board before it, so later moves never follow a finished board
    if (next.phase !== 'game_over') {
      base = next;
      logAtBase = log;
    }
  }
  return log;
}

function applyAction(state: GameState, action: ReplayAction): GameState {
  switch (action.kind) {
    case 'draft':
      return applyDraftMove(state, action.move);
    case 'wall':
      return applyWallColumnChoice(state, action.col);
    case 'continue':
      return continueFromRoundRecap(state);
  }
}

/** Every board of the match, or null when the log does not replay cleanly under the current rules. */
export function buildReplaySteps(log: ReplayLog): ReplayStep[] | null {
  const steps: ReplayStep[] = [];
  let state = log.start;
  for (const { action } of log.actions) {
    const after = applyAction(state, action);
    // The engine returns the same board when it refuses an action
    if (after === state) return null;
    steps.push({ before: state, action, after });
    state = after;
  }
  return steps.length > 0 ? steps : null;
}

/** Smallest rating gap worth calling a missed move. Below this the two moves are about as good. */
const CLEAR_GAP = 1.5;

/** Compare each of the player's drafts with the Coach's pick, using the Master AI's move ratings. */
export function reviewReplay(steps: ReplayStep[], myIndex: number): ReplayReview {
  let turns = 0;
  let matched = 0;
  let worst: { stepIndex: number; gap: number } | null = null;

  steps.forEach(({ before, action }, stepIndex) => {
    if (action.kind !== 'draft' || before.activePlayerIndex !== myIndex) return;
    turns++;
    const rate = (move: DraftMove) => evaluateMove(before, myIndex, move, 'master');
    const gap = Math.max(...getLegalDraftMoves(before).map(rate)) - rate(action.move);
    if (gap <= 0) matched++;
    if (gap >= CLEAR_GAP && (!worst || gap > worst.gap)) worst = { stepIndex, gap };
  });

  const found = worst as { stepIndex: number; gap: number } | null;
  if (!found) return { turns, matched, missed: null };
  const { before, action } = steps[found.stepIndex];
  const coach = getCoachSuggestion(before);
  if (!coach || action.kind !== 'draft') return { turns, matched, missed: null };
  return {
    turns,
    matched,
    missed: {
      stepIndex: found.stepIndex,
      round: before.round,
      played: action.move,
      better: coach.move,
      reasonEn: coach.reasonEn,
      reasonPt: coach.reasonPt,
    },
  };
}
