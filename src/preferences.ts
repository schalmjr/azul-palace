import { useSyncExternalStore } from 'react';

export type MotionSpeed = 'normal' | 'fast' | 'off';

/**
 * What a phone shows: your board with an opponent's, only your own board, or larger tiles on a
 * page that scrolls.
 */
export type PhoneView = 'both' | 'mine' | 'scroll';

export interface Preferences {
  fxVolume: number; // 0..100
  musicVolume: number; // 0..100
  motion: MotionSpeed;
  showPatternSymbols: boolean; // Always-on geometric pattern accessibility aid
  autoShowRecap: boolean;
  phoneView: PhoneView;
}

const PREF_KEY = 'azul-palace-prefs-v1';
const DEFAULTS: Preferences = {
  fxVolume: 80,
  musicVolume: 0,
  motion: 'normal',
  showPatternSymbols: true,
  autoShowRecap: true,
  phoneView: 'both',
};

const listeners = new Set<() => void>();

let cached: Preferences = (() => {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) };
  } catch {
    return DEFAULTS;
  }
})();

export function getPreferences(): Preferences {
  return cached;
}

export function updatePreferences(patch: Partial<Preferences>): void {
  cached = { ...cached, ...patch };
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(cached));
  } catch {
    // Ignore
  }
  listeners.forEach((fn) => fn());
}

export function subscribeToPreferences(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribeToPreferences, () => cached, () => DEFAULTS);
}
