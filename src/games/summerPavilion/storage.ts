import { SP_ALL_STARS, SP_BONUS_SPACES, SP_TILE_COLORS } from './board';
import type { SpGameState } from './types';

export interface SpSavedBundle {
  version: 2;
  savedAt: number;
  state: SpGameState;
  history: SpGameState[];
}

/** Version 2: official outer-star order & statue bonus IDs. Version 1 saves are invalidated cleanly. */
const SP_ACTIVE_KEY = 'azul-palace-sp-active-v1';
const MAX_UNDO_HISTORY = 30;

const VALID_COLORS = new Set<string>(SP_TILE_COLORS);
const VALID_STARS = new Set<string>(SP_ALL_STARS);
const VALID_PHASES = new Set<string>(['draft', 'place', 'bonus_pick', 'handoff', 'game_over']);
const VALID_BONUS_IDS = new Set<string>(SP_BONUS_SPACES.map((b) => b.id));

const isTileColor = (t: unknown): boolean => typeof t === 'string' && VALID_COLORS.has(t);

export function isValidSpState(raw: unknown): raw is SpGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<SpGameState>;
  if (s.edition !== 'summer_pavilion') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (s.boardSide !== 'colored' && s.boardSide !== 'monochrome') return false;
  if (!Number.isInteger(s.round) || (s.round as number) < 1 || (s.round as number) > 6) return false;
  if (typeof s.phase !== 'string' || !VALID_PHASES.has(s.phase)) return false;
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
  if (!Array.isArray(s.factories) || !Array.isArray(s.center) || !Array.isArray(s.supply) || s.supply.length !== 10) {
    return false;
  }
  if (!s.supply.every((t) => t === null || isTileColor(t))) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;
  if (!Array.isArray(s.log) || !Array.isArray(s.winnerIndices)) return false;
  if (typeof s.pendingBonusPicks !== 'number' || !Array.isArray(s.pendingBonusSourceIds)) return false;

  for (const p of s.players) {
    if (!p || typeof p !== 'object' || !p.stars || typeof p.stars !== 'object') return false;
    if (typeof p.score !== 'number' || typeof p.passed !== 'boolean') return false;
    if (!Array.isArray(p.pool) || !p.pool.every(isTileColor)) return false;
    if (!Array.isArray(p.cornerStorage) || !p.cornerStorage.every(isTileColor)) return false;
    if (!Array.isArray(p.claimedBonuses) || !p.claimedBonuses.every((id) => typeof id === 'string' && VALID_BONUS_IDS.has(id))) {
      return false;
    }
    for (const starId of VALID_STARS) {
      const slots = (p.stars as Record<string, unknown>)[starId];
      if (!Array.isArray(slots) || slots.length !== 6) return false;
      for (const cell of slots) {
        if (cell !== null && !isTileColor(cell)) return false;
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
    if (parsed.version !== 2 || !isValidSpState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidSpState) : [];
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

export function persistActiveSpGame(state: SpGameState, history: SpGameState[]): void {
  try {
    const bundle: SpSavedBundle = {
      version: 2,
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
