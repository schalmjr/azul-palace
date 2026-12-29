import { DUEL_DOME_SLOTS, DUEL_PATTERN_LINES } from './plates';
import type { DuelGameState } from './types';

export interface DuelSavedBundle {
  version: 2;
  savedAt: number;
  state: DuelGameState;
  history: DuelGameState[];
}

/** Version 2: official Dome-Plates and draw_dome schema. Version 1 saves are invalidated cleanly. */
const DUEL_ACTIVE_KEY = 'azul-palace-duel-active-v1';
const MAX_UNDO_HISTORY = 30;
const VALID_DUEL_PHASES = new Set([
  'setup_dome',
  'play',
  'draw_dome',
  'place_dome',
  'stack_moon',
  'tiling_choice',
  'handoff',
  'game_over',
]);

export function isValidDuelState(raw: unknown): raw is DuelGameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<DuelGameState>;
  if (s.edition !== 'duel') return false;
  if (typeof s.gameId !== 'string' || !s.gameId) return false;
  if (!Number.isInteger(s.round) || (s.round as number) < 1 || (s.round as number) > 5) return false;
  if (typeof s.phase !== 'string' || !VALID_DUEL_PHASES.has(s.phase)) return false;
  if (s.currentPlayerIndex !== 0 && s.currentPlayerIndex !== 1) return false;
  if (s.firstPlayerIndex !== 0 && s.firstPlayerIndex !== 1) return false;
  if (!Array.isArray(s.players) || s.players.length !== 2) return false;
  if (!Array.isArray(s.factories) || s.factories.length !== 5) return false;
  if (!Array.isArray(s.domeMarket) || !Array.isArray(s.domeDeck)) return false;
  if (!Array.isArray(s.bonusChipDeck)) return false;
  if (!Array.isArray(s.scoringTablets) || s.scoringTablets.length < 1) return false;
  if (!Array.isArray(s.bag) || !Array.isArray(s.tower)) return false;
  if (!Array.isArray(s.log)) return false;
  if (s.winnerIndex !== null && s.winnerIndex !== 0 && s.winnerIndex !== 1) return false;

  if (s.phase === 'draw_dome' && (!s.pendingDraw || typeof s.pendingDraw !== 'object')) return false;
  if (s.phase === 'place_dome' && (!s.pendingDome || typeof s.pendingDome !== 'object')) return false;
  if (s.phase === 'stack_moon' && (!s.pendingStack || typeof s.pendingStack !== 'object')) return false;
  if (s.phase === 'tiling_choice' && (!s.pendingTiling || typeof s.pendingTiling !== 'object')) return false;

  for (const p of s.players) {
    if (!p || !Array.isArray(p.lines) || p.lines.length !== DUEL_PATTERN_LINES) return false;
    if (!Array.isArray(p.domes) || p.domes.length !== DUEL_DOME_SLOTS) return false;
    if (!Array.isArray(p.bonusChips) || !Array.isArray(p.brokenTiles)) return false;
    if (typeof p.score !== 'number') return false;
  }
  return true;
}

export function loadActiveDuelGame(): DuelSavedBundle | null {
  try {
    const raw = localStorage.getItem(DUEL_ACTIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DuelSavedBundle>;
    if (parsed.version !== 2 || !isValidDuelState(parsed.state)) return null;
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isValidDuelState) : [];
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

export function persistActiveDuelGame(state: DuelGameState, history: DuelGameState[]): void {
  try {
    const bundle: DuelSavedBundle = {
      version: 2,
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
