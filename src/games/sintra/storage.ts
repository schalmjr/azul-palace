import { SINTRA_COLUMNS } from './strips';
import type { SintraGameState } from './types';

export interface SintraSavedBundle {
  version: 1;
  savedAt: number;
  state: SintraGameState;
  history: SintraGameState[];
}

const SINTRA_ACTIVE_KEY = 'azul-palace-sintra-active-v1';
const MAX_UNDO_HISTORY = 30;

export function isValidSintraState(raw: unknown): raw is SintraGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<SintraGameState>;
  if (s.edition !== 'sintra') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (s.boardSide !== 'A' && s.boardSide !== 'B') return false;
  if (typeof s.round !== 'number' || s.round < 1 || s.round > 6) return false;
  if (!Array.isArray(s.players) || s.players.length < 2 || s.players.length > 4) return false;
  if (!Array.isArray(s.factories) || !Array.isArray(s.center) || !Array.isArray(s.roundIndicator)) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;

  for (const p of s.players) {
    if (!p || !Array.isArray(p.strips) || p.strips.length !== SINTRA_COLUMNS) return false;
    if (!Array.isArray(p.windows) || p.windows.length !== SINTRA_COLUMNS) return false;
  }
  return true;
}

export function loadActiveSintraGame(): SintraSavedBundle | null {
  try {
    const raw = localStorage.getItem(SINTRA_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SintraSavedBundle>;
    if (parsed.version !== 1 || !isValidSintraState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidSintraState) : [];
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

export function persistActiveSintraGame(state: SintraGameState, history: SintraGameState[]): void {
  try {
    const bundle: SintraSavedBundle = {
      version: 1,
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
