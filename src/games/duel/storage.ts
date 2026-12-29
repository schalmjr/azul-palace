import { DUEL_DOME_SLOTS, DUEL_PATTERN_LINES } from './plates';
import type { DuelGameState } from './types';

export interface DuelSavedBundle {
  version: 1;
  savedAt: number;
  state: DuelGameState;
  history: DuelGameState[];
}

const DUEL_ACTIVE_KEY = 'azul-palace-duel-active-v1';
const MAX_UNDO_HISTORY = 30;

export function isValidDuelState(raw: unknown): raw is DuelGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<DuelGameState>;
  if (s.edition !== 'duel') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (typeof s.round !== 'number' || s.round < 1 || s.round > 5) return false;
  if (!Array.isArray(s.players) || s.players.length !== 2) return false;
  if (!Array.isArray(s.factories) || s.factories.length !== 5) return false;
  if (!Array.isArray(s.domeMarket) || !Array.isArray(s.domeDeck)) return false;
  if (!Array.isArray(s.scoringTablets) || s.scoringTablets.length < 1) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;

  for (const p of s.players) {
    if (!p || !Array.isArray(p.lines) || p.lines.length !== DUEL_PATTERN_LINES) return false;
    if (!Array.isArray(p.domes) || p.domes.length !== DUEL_DOME_SLOTS) return false;
  }
  return true;
}

export function loadActiveDuelGame(): DuelSavedBundle | null {
  try {
    const raw = localStorage.getItem(DUEL_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DuelSavedBundle>;
    if (parsed.version !== 1 || !isValidDuelState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidDuelState) : [];
    return {
      version: 1,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      state: parsed.state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
  } catch {
    return null;
  }
}

export function persistActiveDuelGame(state: DuelGameState, history: DuelGameState[]): void {
  try {
    const bundle: DuelSavedBundle = {
      version: 1,
      savedAt: Date.now(),
      state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
    localStorage.setItem(DUEL_ACTIVE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage errors
  }
}

export function pushDuelUndoHistory(history: DuelGameState[], prev: DuelGameState): DuelGameState[] {
  const next = [...history, prev];
  return next.length > MAX_UNDO_HISTORY ? next.slice(next.length - MAX_UNDO_HISTORY) : next;
}
