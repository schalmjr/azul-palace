import type { DraftMove, GameState, RoundPlayerSummary, Tile } from '../types/game';
import { getCoachSuggestion } from './ai';
import {
  applyDoubleChoice,
  applyDraftMove,
  applyFactorySplit,
  applyWallColumnChoice,
  continueFromRoundRecap,
} from './gameReducer';
import { getDistinctTiles } from './rules';
import { rankMoves, type SearchLimits } from './search';

export type ReplayAction =
  | { kind: 'draft'; move: DraftMove }
  | { kind: 'split'; assignment: Partial<Record<Tile, 'left' | 'right'>> }
  | { kind: 'double'; row: number | null }
  | { kind: 'wall'; col: number; useDouble?: boolean }
  | { kind: 'continue' };

/** A match as its first board plus every action since. The engine is deterministic, so that rebuilds every board. */
export interface ReplayLog {
  start: GameState;
  /** `at` is the actionCounter of the board the action was taken on, so undo knows what to drop. */
  actions: { at: number; action: ReplayAction }[];
  /**
   * Missing on logs from before the AI weighed position on the Gray Wall, and before a First Player
   * marker taken with a full Floor counted. Those matches would replay with different boards.
   */
  engine?: 2;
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
  /** Turns where no other move was clearly better. */
  strong: number;
  /** The turn that gave up the most against the Coach's pick, or null when none clearly did. */
  missed: MissedMove | null;
}

export function startReplayLog(start: GameState): ReplayLog {
  return { start, actions: [], engine: 2 };
}

function getSummariesFromState(state: GameState): RoundPlayerSummary[] | undefined {
  return (
    state.lastRoundRecap?.summaries ??
    state.pendingWallChoice?.partialSummaries ??
    state.pendingDoubleChoice?.partialSummaries
  );
}

function actionBetween(prev: GameState, next: GameState): ReplayAction | null {
  switch (prev.phase) {
    case 'drafting': {
      const last = next.lastAction;
      if (!last || last.id === prev.lastAction?.id) return null;
      return {
        kind: 'draft',
        move: {
          source: last.source,
          color: last.color,
          ...(last.withJokers && { withJokers: true }),
          target: last.target,
        },
      };
    }
    case 'factory_split': {
      const pending = prev.pendingFactorySplit;
      if (!pending || next.actionCounter === prev.actionCounter) return null;
      const assignment: Partial<Record<Tile, 'left' | 'right'>> = {};
      for (const tile of getDistinctTiles(pending.remaining)) {
        const beforeLeft = prev.factories[pending.leftIndex].filter((t) => t === tile).length;
        const afterLeft = next.factories[pending.leftIndex].filter((t) => t === tile).length;
        assignment[tile] = afterLeft > beforeLeft ? 'left' : 'right';
      }
      return { kind: 'split', assignment };
    }
    case 'double_choice': {
      const pending = prev.pendingDoubleChoice;
      if (!pending || next.actionCounter === prev.actionCounter) return null;
      const summaries = getSummariesFromState(next);
      const summary = summaries?.[pending.playerIndex];
      const optionRows = new Set(pending.options.map((o) => o.row));
      const doubled = summary?.placements.find((pl) => pl.doubleMarkerColor && optionRows.has(pl.row));
      return { kind: 'double', row: doubled ? doubled.row : null };
    }
    case 'wall_choice': {
      const choice = prev.pendingWallChoice;
      if (!choice) return null;
      const before = prev.players[choice.playerIndex].wall[choice.row];
      const after = next.players[choice.playerIndex].wall[choice.row];
      const col = after.findIndex((tile, c) => tile !== null && before[c] === null);
      if (col < 0) return null;
      const summaries = getSummariesFromState(next);
      const placement = summaries?.[choice.playerIndex]?.placements.find(
        (pl) => pl.row === choice.row && pl.col === col
      );
      const useDouble = Boolean(placement?.doubleMarkerColor);
      return useDouble ? { kind: 'wall', col, useDouble: true } : { kind: 'wall', col };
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
    case 'split':
      return applyFactorySplit(state, action.assignment);
    case 'double':
      return applyDoubleChoice(state, action.row);
    case 'wall':
      return applyWallColumnChoice(state, action.col, Boolean(action.useDouble));
    case 'continue':
      return continueFromRoundRecap(state);
  }
}

/** Every board of the match, or null when the log does not replay cleanly under the current rules. */
export function buildReplaySteps(log: ReplayLog): ReplayStep[] | null {
  const isOldEngine = log.engine === undefined;
  if (isOldEngine && log.start.variant === 'variant' && log.start.players.some((p) => p.isAI)) return null;
  const steps: ReplayStep[] = [];
  let state = log.start;
  for (const { action } of log.actions) {
    const after = applyAction(state, action);
    // The engine returns the same board when it refuses an action
    if (after === state) return null;
    if (isOldEngine && after.lastRoundRecap?.summaries.some((s) => s.tookFirstMarker && !s.floorItems.includes('first'))) {
      return null;
    }
    steps.push({ before: state, action, after });
    state = after;
  }
  return steps.length > 0 ? steps : null;
}

/** Smallest gap, in points of expected final lead, worth calling a missed move. Closer ones are too close to call. */
const CLEAR_GAP = 2;

/** A whole match is rated at once, so each turn gets a shorter look than the Master takes over a move. */
const REVIEW_LIMITS: SearchLimits = { maxNodes: 12_000, maxMs: 120 };

/** What a move does, ignoring which of several identical factories it takes from. */
function moveKey(state: GameState, { source, color, withJokers, target }: DraftMove): string {
  let srcKey = 'center';
  if (source.kind === 'factory') {
    const tiles = [...state.factories[source.index]].sort().join();
    const spec = state.factorySpecials?.[source.index];
    const specTag =
      spec?.kind === 'split'
        ? `:split@${source.index}`
        : spec?.kind === 'keep' || spec?.kind === 'floor_shield'
          ? `:${spec.kind}`
          : '';
    srcKey = `${tiles}${specTag}`;
  }
  return `${srcKey}/${color}${withJokers ? '+j' : ''}/${target.kind === 'line' ? target.row : 'floor'}`;
}

/** Rate every draft the player made by looking ahead. Takes a second or more, so the app runs it in a worker. */
export function reviewReplay(steps: ReplayStep[], myIndex: number): ReplayReview {
  let turns = 0;
  let misses = 0;
  let missed: MissedMove | null = null;
  let biggestGain = 0;

  steps.forEach(({ before, action }, stepIndex) => {
    if (action.kind !== 'draft' || before.activePlayerIndex !== myIndex) return;
    turns++;
    const ranked = rankMoves(before, REVIEW_LIMITS);
    // Best first, so keep the first score of moves that come to the same thing
    const scores = new Map<string, number>();
    for (const { move, score } of ranked) {
      const key = moveKey(before, move);
      if (!scores.has(key)) scores.set(key, score);
    }
    const playedScore = scores.get(moveKey(before, action.move))!;
    if (ranked[0].score - playedScore < CLEAR_GAP) return;

    // The Coach looks further ahead. It is only a miss if both agree that the Coach's move was clearly better
    const coach = getCoachSuggestion(before);
    const gain = coach ? scores.get(moveKey(before, coach.move))! - playedScore : 0;
    if (!coach || gain < CLEAR_GAP) return;
    misses++;
    if (gain <= biggestGain) return;
    biggestGain = gain;
    missed = {
      stepIndex,
      round: before.round,
      played: action.move,
      better: coach.move,
      reasonEn: coach.reasonEn,
      reasonPt: coach.reasonPt,
    };
  });

  return { turns, strong: turns - misses, missed };
}
