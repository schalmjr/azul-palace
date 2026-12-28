import { useSyncExternalStore } from 'react';
import type { WallVariant } from '../types/game';

export type Locale = 'en' | 'pt-BR';

const LOCALE_KEY = 'azul-palace-locale';
const listeners = new Set<() => void>();

let currentLocale: Locale = (() => {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved === 'pt-BR' || saved === 'en') return saved;
    if (navigator.language.toLowerCase().startsWith('pt')) return 'pt-BR';
  } catch {
    // Ignore
  }
  return 'en';
})();

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(next: Locale): void {
  if (currentLocale === next) return;
  currentLocale = next;
  try {
    localStorage.setItem(LOCALE_KEY, next);
  } catch {
    // Ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
  listeners.forEach((fn) => fn());
}

export function toggleLocale(): void {
  setLocale(currentLocale === 'en' ? 'pt-BR' : 'en');
}

export function useLocale(): Locale {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentLocale,
    () => 'en'
  );
}

export const TILE_LABELS: Record<'en' | 'pt-BR', Record<'blue' | 'yellow' | 'red' | 'black' | 'teal', string>> = {
  en: {
    blue: 'Cobalt',
    yellow: 'Gold',
    red: 'Crimson',
    black: 'Obsidian',
    teal: 'Turquoise',
  },
  'pt-BR': {
    blue: 'Cobalto',
    yellow: 'Ouro',
    red: 'Carmesim',
    black: 'Obsidiana',
    teal: 'Turquesa',
  },
};

export const WALL_LABELS: Record<Locale, Record<WallVariant, { name: string; short: string }>> = {
  en: {
    standard: { name: 'Standard Wall (Classic)', short: 'Standard Wall' },
    variant: { name: 'Gray Artisan Wall (Variant)', short: 'Gray Wall' },
    crystal_double: { name: 'Crystal Mosaic: Double Spaces', short: 'Crystal ×2' },
    crystal_bonus: { name: 'Crystal Mosaic: Big Bonuses', short: 'Crystal Bonus' },
  },
  'pt-BR': {
    standard: { name: 'Parede Padrão (Clássico)', short: 'Parede Padrão' },
    variant: { name: 'Parede Cinza (Livre)', short: 'Parede Cinza' },
    crystal_double: { name: 'Mosaico de Cristal: Espaços em Dobro', short: 'Cristal ×2' },
    crystal_bonus: { name: 'Mosaico de Cristal: Superbônus', short: 'Cristal Bônus' },
  },
};

export const DIFFICULTY_LABELS: Record<'en' | 'pt-BR', Record<'apprentice' | 'artisan' | 'master', { name: string; desc: string }>> = {
  en: {
    apprentice: { name: 'Apprentice', desc: 'Relaxed pace — great while learning the rules.' },
    artisan: { name: 'Artisan', desc: 'Balanced opponent — builds solid rows and columns.' },
    master: { name: 'Master Tiler', desc: 'Formidable strategist — plans several turns ahead and blocks your lines.' },
  },
  'pt-BR': {
    apprentice: { name: 'Aprendiz', desc: 'Ritmo tranquilo — ideal enquanto você aprende as regras.' },
    artisan: { name: 'Artesão', desc: 'Oponente equilibrado — constrói linhas e colunas sólidas.' },
    master: { name: 'Mestre Azulejista', desc: 'Estrategista formidável — planeja várias jogadas à frente e bloqueia suas linhas.' },
  },
};
