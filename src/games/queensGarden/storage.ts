import type { QgGameState } from './types';

export interface QgSavedBundle {
  version: 2;
  savedAt: number;
  state: QgGameState;
  history: QgGameState[];
}

/** Version 2: official garden layout and colors. Version 1 matches used another board and can't continue. */
const QG_ACTIVE_KEY = 'azul-palace-queens-garden-active-v1';
const MAX_UNDO_HISTORY = 30;

const VALID_QG_PHASES = new Set(['play', 'handoff', 'game_over']);

export function isValidQgState(raw: unknown): raw is QgGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<QgGameState>;
  if (s.edition !== 'queens_garden') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (!Number.isInteger(s.round) || (s.round as number) < 1 || (s.round as number) > 4) return false;
  if (typeof s.phase !== 'string' || !VALID_QG_PHASES.has(s.phase)) return false;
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
  if (!Array.isArray(s.roundStack) || !Array.isArray(s.stackTopTiles) || !Array.isArray(s.displayClusters)) return false;
  if (!Array.isArray(s.futureStacks) || !Array.isArray(s.supplyExpansions)) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;
  if (!Array.isArray(s.log) || !Array.isArray(s.winnerIndices)) return false;

  for (const p of s.players) {
    if (!p || !p.cells || typeof p.cells !== 'object') return false;
    if (!Array.isArray(p.storageTiles) || !Array.isArray(p.storageExpansions)) return false;
    if (!Array.isArray(p.unlockedDocks)) return false;
    if (typeof p.jokers !== 'number' || p.jokers < 0 || typeof p.score !== 'number') return false;
  }
  return true;
}

export function loadActiveQgGame(): QgSavedBundle | null {
  try {
    const raw = localStorage.getItem(QG_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QgSavedBundle>;
    if (parsed.version !== 2 || !isValidQgState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidQgState) : [];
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

export function persistActiveQgGame(state: QgGameState, history: QgGameState[]): void {
  try {
    const bundle: QgSavedBundle = {
      version: 2,
      savedAt: Date.now(),
      state,
      history: history.slice(-MAX_UNDO_HISTORY),
    };
    localStorage.setItem(QG_ACTIVE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage errors
  }
}

export function pushQgUndoHistory(history: QgGameState[], prev: QgGameState): QgGameState[] {
  const next = [...history, prev];
  return next.length > MAX_UNDO_HISTORY ? next.slice(next.length - MAX_UNDO_HISTORY) : next;
}
