import type { GameState } from '../types/game';

export interface SavedBundle {
  state: GameState;
  history: GameState[];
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
const MAX_UNDO = 40;
const MAX_MANUAL_SLOTS = 12;

export function createSaveId(): string {
  return `save-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function isValidGameState(raw: unknown): raw is GameState {
  if (!raw || typeof raw !== 'object') return false;
  const g = raw as Partial<GameState>;
  return (
    typeof g.gameId === 'string' &&
    Array.isArray(g.players) &&
    g.players.length >= 2 &&
    g.players.length <= 4 &&
    Array.isArray(g.factories) &&
    Array.isArray(g.center) &&
    typeof g.round === 'number' &&
    typeof g.phase === 'string'
  );
}

export function sanitizeBundle(raw: unknown): SavedBundle | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<SavedBundle>;
  if (!isValidGameState(b.state)) return null;
  const history = Array.isArray(b.history) ? b.history.filter(isValidGameState).slice(-MAX_UNDO) : [];
  return { state: b.state, history };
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
      localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, savedAt, bundle: { state: bundle.state, history: [] } }));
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
