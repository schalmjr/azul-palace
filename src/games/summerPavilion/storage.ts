import { SP_ALL_STARS, SP_TILE_COLORS } from './board';
import type { SpGameState } from './types';

export interface SpSavedBundle {
  version: 1;
  savedAt: number;
  state: SpGameState;
  history: SpGameState[];
}

const SP_ACTIVE_KEY = 'azul-palace-sp-active-v1';
const MAX_UNDO_HISTORY = 30;

const VALID_COLORS = new Set<string>(SP_TILE_COLORS);
const VALID_STARS = new Set<string>(SP_ALL_STARS);

export function isValidSpState(raw: unknown): raw is SpGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<SpGameState>;
  if (s.edition !== 'summer_pavilion') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (s.boardSide !== 'colored' && s.boardSide !== 'monochrome') return false;
  if (typeof s.round !== 'number' || s.round < 1 || s.round > 6) return false;
  if (!Array.isArray(s.players) || s.players.length < 2 || s.players.length > 4) return false;
  if (!Array.isArray(s.factories) || !Array.isArray(s.center) || !Array.isArray(s.supply)) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;

  for (const p of s.players) {
    if (!p || typeof p !== 'object' || !p.stars || typeof p.stars !== 'object') return false;
    for (const starId of VALID_STARS) {
      const slots = (p.stars as Record<string, unknown>)[starId];
      if (!Array.isArray(slots) || slots.length !== 6) return false;
      for (const cell of slots) {
        if (cell !== null && (typeof cell !== 'string' || !VALID_COLORS.has(cell))) return false;
      }
    }
  }

  return true;
}

export function loadActiveSpGame(): SpSavedBundle | null {
  try {
    const raw = localStorage.getItem(SP_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpSavedBundle>;
    if (parsed.version !== 1 || !isValidSpState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidSpState) : [];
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

export function persistActiveSpGame(state: SpGameState, history: SpGameState[]): void {
  try {
    const bundle: SpSavedBundle = {
      version: 1,
      savedAt: Date.now(),
      state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
    localStorage.setItem(SP_ACTIVE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore quota errors
  }
}

export function clearActiveSpGame(): void {
  try {
    localStorage.removeItem(SP_ACTIVE_KEY);
  } catch {
    // Ignore
  }
}

export function pushSpUndoHistory(history: SpGameState[], prevState: SpGameState): SpGameState[] {
  const next = [...history, prevState];
  return next.length > MAX_UNDO_HISTORY ? next.slice(next.length - MAX_UNDO_HISTORY) : next;
}
