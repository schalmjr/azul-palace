import type { GameState, PlayerState, TileColor } from '../types/game';
import { MAX_FLOOR_SLOTS, TILE_COLORS, WALL_SIZE } from './constants';
import { WALL_VARIANTS } from './boards';
import type { ReplayLog } from './replay';

export interface SavedBundle {
  state: GameState;
  history: GameState[];
  /** Every action so far, for the replay. Missing on matches saved before replays existed. */
  replay?: ReplayLog;
}

/** A finished match kept on this device for its replay. */
export interface SavedReplay {
  gameId: string;
  myIndex: number;
  log: ReplayLog;
}

export interface SaveSlot {
  id: string;
  name: string;
  kind: 'auto' | 'manual';
  savedAt: number;
  bundle: SavedBundle;
}

const ACTIVE_KEY = 'azul-palace-active-v1';
const SLOTS_KEY = 'azul-palace-slots-v1';
const REPLAYS_KEY = 'azul-palace-replays-v1';
const MAX_REPLAYS = 10;
const MAX_UNDO = 40;
export const MAX_MANUAL_SLOTS = 12;

export function createSaveId(): string {
  return `save-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isTile = (v: unknown): v is TileColor => TILE_COLORS.includes(v as TileColor);
const isTiles = (v: unknown): boolean => Array.isArray(v) && v.every(isTile);

function isValidPlayer(raw: unknown): raw is PlayerState {
  if (!isRecord(raw)) return false;
  const p = raw as Partial<PlayerState>;
  return (
    typeof p.name === 'string' &&
    isInt(p.score) &&
    p.score >= 0 &&
    Array.isArray(p.patternLines) &&
    p.patternLines.length === WALL_SIZE &&
    p.patternLines.every(
      (l: unknown, i) =>
        isRecord(l) &&
        l.capacity === i + 1 &&
        isInt(l.count) &&
        l.count >= 0 &&
        l.count <= i + 1 &&
        (l.color === null ? l.count === 0 : l.count > 0 && isTile(l.color))
    ) &&
    Array.isArray(p.wall) &&
    p.wall.length === WALL_SIZE &&
    p.wall.every(
      (row: unknown) =>
        Array.isArray(row) && row.length === WALL_SIZE && row.every((c) => c === null || isTile(c))
    ) &&
    Array.isArray(p.floor) &&
    p.floor.length <= MAX_FLOOR_SLOTS &&
    p.floor.every((f: unknown) => f === 'first' || isTile(f))
  );
}

/** Data the UI and engine dereference in one specific phase. */
function hasPhaseData(g: Partial<GameState>, playerCount: number): boolean {
  const isPlayer = (v: unknown) => isInt(v) && v >= 0 && v < playerCount;
  const areSummaries = (v: unknown) =>
    Array.isArray(v) &&
    v.length === playerCount &&
    v.every(
      (s: unknown) =>
        isRecord(s) &&
        isPlayer(s.playerIndex) &&
        Array.isArray(s.placements) &&
        s.placements.every((p: unknown) => isRecord(p) && isTile(p.color)) &&
        Array.isArray(s.floorItems) &&
        s.floorItems.every((f: unknown) => f === 'first' || isTile(f))
    );
  const areBonuses = (v: unknown) =>
    Array.isArray(v) &&
    v.length === playerCount &&
    v.every((b: unknown) => isRecord(b) && isPlayer(b.playerIndex) && isTiles(b.completedColors));

  switch (g.phase) {
    case 'drafting':
      return true;
    case 'wall_choice': {
      const w: unknown = g.pendingWallChoice;
      return (
        isRecord(w) &&
        isPlayer(w.playerIndex) &&
        isInt(w.row) &&
        w.row >= 0 &&
        w.row < WALL_SIZE &&
        isTile(w.color) &&
        Array.isArray(w.legalCols) &&
        w.legalCols.length > 0 &&
        w.legalCols.every((c: unknown) => isInt(c) && c >= 0 && c < WALL_SIZE) &&
        Array.isArray(w.remainingQueue) &&
        w.remainingQueue.every(
          (q: unknown) => isRecord(q) && isPlayer(q.playerIndex) && isInt(q.row) && q.row >= 0 && q.row < WALL_SIZE
        ) &&
        areSummaries(w.partialSummaries)
      );
    }
    case 'round_recap': {
      const r: unknown = g.lastRoundRecap;
      return isRecord(r) && isPlayer(r.nextFirstPlayerIndex) && areSummaries(r.summaries);
    }
    case 'game_over':
      return areBonuses(g.finalBonuses);
    default:
      return false;
  }
}

/** Deep enough that anything accepted here can be rendered and played without crashing. */
export function isValidGameState(raw: unknown): raw is GameState {
  if (!isRecord(raw)) return false;
  const g = raw as Partial<GameState>;
  const count = Array.isArray(g.players) ? g.players.length : 0;
  return (
    typeof g.gameId === 'string' &&
    (g.mode === 'solo' || g.mode === 'pass_and_play' || g.mode === 'online') &&
    WALL_VARIANTS.includes(g.variant!) &&
    count >= 2 &&
    count <= 4 &&
    g.players!.every(isValidPlayer) &&
    isInt(g.activePlayerIndex) &&
    g.activePlayerIndex >= 0 &&
    g.activePlayerIndex < count &&
    Array.isArray(g.factories) &&
    g.factories.every(isTiles) &&
    isTiles(g.center) &&
    isTiles(g.bag) &&
    isTiles(g.lid) &&
    isInt(g.rngState) &&
    isInt(g.round) &&
    isInt(g.actionCounter) &&
    Array.isArray(g.winnerIndices) &&
    g.winnerIndices.every((i: unknown) => isInt(i) && i >= 0 && i < count) &&
    Array.isArray(g.log) &&
    g.log.every((e: unknown) => isRecord(e) && typeof e.textEn === 'string' && typeof e.textPt === 'string') &&
    hasPhaseData(g, count)
  );
}

function isValidReplayLog(raw: unknown): raw is ReplayLog {
  if (!isRecord(raw) || !isValidGameState(raw.start) || !Array.isArray(raw.actions)) return false;
  return raw.actions.every((entry: unknown) => {
    if (!isRecord(entry) || !isInt(entry.at) || !isRecord(entry.action)) return false;
    const { kind, move, col } = entry.action;
    if (kind === 'draft') return isRecord(move) && isTile(move.color) && isRecord(move.source) && isRecord(move.target);
    return kind === 'continue' || (kind === 'wall' && isInt(col));
  });
}

export function sanitizeBundle(raw: unknown): SavedBundle | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<SavedBundle>;
  if (!isValidGameState(b.state)) return null;
  const history = Array.isArray(b.history) ? b.history.filter(isValidGameState).slice(-MAX_UNDO) : [];
  return isValidReplayLog(b.replay) ? { state: b.state, history, replay: b.replay } : { state: b.state, history };
}

export function pushUndoHistory(history: GameState[], prev: GameState): GameState[] {
  return [...history, prev].slice(-MAX_UNDO);
}

export function loadActiveGame(): { id: string; savedAt: number; bundle: SavedBundle } | null {
  try {
    const text = localStorage.getItem(ACTIVE_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text) as { id?: string; savedAt?: number; bundle?: unknown };
    const bundle = sanitizeBundle(parsed.bundle);
    if (!bundle) return null;
    return {
      id: typeof parsed.id === 'string' ? parsed.id : createSaveId(),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      bundle,
    };
  } catch {
    return null;
  }
}

export function persistActiveGame(id: string, bundle: SavedBundle): number {
  const savedAt = Date.now();
  try {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, savedAt, bundle }));
  } catch {
    // Fallback without undo history if localStorage quota is tight
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, savedAt, bundle: { ...bundle, history: [] } }));
    } catch {
      // Ignore storage failures in private browsing
    }
  }
  return savedAt;
}

export function clearActiveGame(): void {
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Ignore
  }
}

export function listSaveSlots(): SaveSlot[] {
  try {
    const text = localStorage.getItem(SLOTS_KEY);
    if (!text) return [];
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    const out: SaveSlot[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const bundle = sanitizeBundle((item as SaveSlot).bundle);
      if (!bundle) continue;
      out.push({
        id: typeof item.id === 'string' ? item.id : createSaveId(),
        name: typeof item.name === 'string' ? item.name : 'Saved Palace',
        kind: item.kind === 'auto' ? 'auto' : 'manual',
        savedAt: typeof item.savedAt === 'number' ? item.savedAt : Date.now(),
        bundle,
      });
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export function upsertSaveSlot(slot: SaveSlot): SaveSlot[] {
  const existing = listSaveSlots().filter((s) => s.id !== slot.id);
  const next = [slot, ...existing].slice(0, MAX_MANUAL_SLOTS);
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function deleteSaveSlot(id: string): SaveSlot[] {
  const next = listSaveSlots().filter((s) => s.id !== id);
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function listReplays(): SavedReplay[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(REPLAYS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r: unknown): r is SavedReplay =>
        isRecord(r) && typeof r.gameId === 'string' && isInt(r.myIndex) && isValidReplayLog(r.log)
    );
  } catch {
    return [];
  }
}

export function saveReplay(replay: SavedReplay): void {
  let kept = [replay, ...listReplays().filter((r) => r.gameId !== replay.gameId)].slice(0, MAX_REPLAYS);
  // Drop the oldest matches until the rest fit in storage
  while (kept.length > 0) {
    try {
      localStorage.setItem(REPLAYS_KEY, JSON.stringify(kept));
      return;
    } catch {
      kept = kept.slice(0, -1);
    }
  }
}

/** Encode a game state into a compact copyable save code for cross-device sharing offline. */
export function encodeSaveCode(state: GameState): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `AZUL1:${btoa(binary)}`;
}

export function decodeSaveCode(code: string): GameState | null {
  try {
    const trimmed = code.trim();
    const payload = trimmed.startsWith('AZUL1:') ? trimmed.slice(6) : trimmed;
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
