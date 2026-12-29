import { SINTRA_BROKEN_PENALTIES, SINTRA_COLUMNS } from './strips';
import type { SintraGameState } from './types';

export interface SintraSavedBundle {
  version: 2;
  savedAt: number;
  state: SintraGameState;
  history: SintraGameState[];
}

/** Version 2: official window values & 10-step Broken Glass Track. Version 1 saves are invalidated cleanly. */
const SINTRA_ACTIVE_KEY = 'azul-palace-sintra-active-v1';
const MAX_UNDO_HISTORY = 30;
const VALID_SINTRA_PHASES = new Set(['play', 'choose_window_pane', 'handoff', 'game_over']);

export function isValidSintraState(raw: unknown): raw is SintraGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<SintraGameState>;
  if (s.edition !== 'sintra') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (s.boardSide !== 'A' && s.boardSide !== 'B') return false;
  if (!Number.isInteger(s.round) || (s.round as number) < 1 || (s.round as number) > 6) return false;
  if (typeof s.phase !== 'string' || !VALID_SINTRA_PHASES.has(s.phase)) return false;
  if (!Array.isArray(s.players) || s.players.length < 2 || s.players.length > 4) return false;
  if (
    !Number.isInteger(s.currentPlayerIndex) ||
    (s.currentPlayerIndex as number) < 0 ||
    (s.currentPlayerIndex as number) >= s.players.length
  ) {
    return false;
  }
  if (
    !Number.isInteger(s.firstPlayerIndex) ||
    (s.firstPlayerIndex as number) < 0 ||
    (s.firstPlayerIndex as number) >= s.players.length
  ) {
    return false;
  }
  if (!Array.isArray(s.factories) || !Array.isArray(s.center) || !Array.isArray(s.roundIndicator)) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;
  if (!Array.isArray(s.log) || !Array.isArray(s.winnerIndices)) return false;
  if (s.phase === 'choose_window_pane' && (!s.pendingWindowChoice || typeof s.pendingWindowChoice !== 'object')) {
    return false;
  }

  for (const p of s.players) {
    if (!p || !Array.isArray(p.strips) || p.strips.length !== SINTRA_COLUMNS) return false;
    if (!Array.isArray(p.windows) || p.windows.length !== SINTRA_COLUMNS) return false;
    if (typeof p.score !== 'number') return false;
    if (!Number.isInteger(p.glazierPos) || p.glazierPos < 0 || p.glazierPos >= SINTRA_COLUMNS) return false;
    if (!Number.isInteger(p.brokenStep) || p.brokenStep < 0 || p.brokenStep >= SINTRA_BROKEN_PENALTIES.length) {
      return false;
    }
    for (const strip of p.strips) {
      if (
        !strip ||
        !Array.isArray(strip.slots) ||
        strip.slots.length !== 5 ||
        !Array.isArray(strip.sideA) ||
        strip.sideA.length !== 5 ||
        !Array.isArray(strip.sideB) ||
        strip.sideB.length !== 5
      ) {
        return false;
      }
    }
  }
  return true;
}

export function loadActiveSintraGame(): SintraSavedBundle | null {
  try {
    const raw = localStorage.getItem(SINTRA_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SintraSavedBundle>;
    if (parsed.version !== 2 || !isValidSintraState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidSintraState) : [];
    return {
      version: 2,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      state: parsed.state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
  } catch {
    return null;
  }
}

export function persistActiveSintraGame(state: SintraGameState, history: SintraGameState[]): void {
  try {
    const bundle: SintraSavedBundle = {
      version: 2,
      savedAt: Date.now(),
      state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
    localStorage.setItem(SINTRA_ACTIVE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage errors
  }
}

export function pushSintraUndoHistory(history: SintraGameState[], prev: SintraGameState): SintraGameState[] {
  const next = [...history, prev];
  return next.length > MAX_UNDO_HISTORY ? next.slice(next.length - MAX_UNDO_HISTORY) : next;
}
