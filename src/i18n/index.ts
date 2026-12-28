import { useSyncExternalStore } from 'react';
import type { ExpansionKey, SpecialFactory, Tile, WallVariant } from '../types/game';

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

export const TILE_LABELS: Record<'en' | 'pt-BR', Record<Tile, string>> = {
  en: {
    blue: 'Cobalt',
    yellow: 'Gold',
    red: 'Crimson',
    black: 'Obsidian',
    teal: 'Turquoise',
    joker: 'Joker',
  },
  'pt-BR': {
    blue: 'Cobalto',
    yellow: 'Ouro',
    red: 'Carmesim',
    black: 'Obsidiana',
    teal: 'Turquesa',
    joker: 'Coringa',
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

export const EXPANSION_LABELS: Record<Locale, Record<ExpansionKey, { icon: string; name: string; short: string; desc: string }>> = {
  en: {
    joker_tiles: {
      icon: '★',
      name: 'Joker Tiles',
      short: 'Jokers',
      desc: 'Wild tiles pair with any color, but do not count for 5-of-a-color bonuses.',
    },
    special_factories: {
      icon: '✦',
      name: 'Special Factories',
      short: 'Special Factories',
      desc: 'Each round flips golden coasters with 5 powers (+1 tile, magnet, keep, split, 0-shield).',
    },
    double_markers: {
      icon: '×2',
      name: 'Double-Score Markers',
      short: 'Markers',
      desc: '5 shared color ×2 tokens claimed in turn order during wall-tiling (once per match).',
    },
  },
  'pt-BR': {
    joker_tiles: {
      icon: '★',
      name: 'Azulejos Coringa',
      short: 'Coringas',
      desc: 'Coringas combinam com qualquer cor, mas não contam para o bônus de 5 cores.',
    },
    special_factories: {
      icon: '✦',
      name: 'Fábricas Especiais',
      short: 'Fábricas Especiais',
      desc: 'Cada rodada vira fábricas douradas com 5 poderes (+1, ímã, manter, dividir, escudo 0).',
    },
    double_markers: {
      icon: '×2',
      name: 'Marcadores de Dobro',
      short: 'Marcadores',
      desc: '5 fichas ×2 por cor disputadas em ordem no azulejamento (uma vez por partida).',
    },
  },
};

export function describeSpecialFactory(spec: SpecialFactory, locale: Locale): { badge: string; title: string; detail: string } {
  const pt = locale === 'pt-BR';
  switch (spec.kind) {
    case 'extra_tile':
      return {
        badge: '+1',
        title: pt ? 'Fábrica +1 Azulejo' : '+1 Tile Factory',
        detail: pt ? 'Recebe 1 azulejo extra da sacola no início da rodada.' : 'Starts the round with 1 extra tile from the bag.',
      };
    case 'magnet': {
      const c = TILE_LABELS[locale][spec.color];
      return {
        badge: '🧲',
        title: pt ? `Ímã (${c})` : `Magnet (${c})`,
        detail: pt
          ? `Puxa 1 azulejo ${c} de cada fábrica vizinha no início da rodada.`
          : `Pulls 1 ${c} tile from each adjacent factory at round start.`,
      };
    }
    case 'keep':
      return {
        badge: pt ? 'Fica' : 'Keep',
        title: pt ? 'Mantém Sobras' : 'Keep Leftovers',
        detail: pt
          ? 'Os azulejos que sobrarem ficam nesta fábrica em vez de ir ao Centro.'
          : 'Leftover tiles remain on this factory instead of spilling to the Center.',
      };
    case 'split':
      return {
        badge: '⇄',
        title: pt ? 'Dividir Vizinhos' : 'Split to Neighbors',
        detail: pt
          ? 'As sobras vão para as fábricas vizinhas (sem dividir a mesma cor).'
          : 'Move leftovers to the adjacent left/right factories (without splitting a color).',
      };
    case 'floor_shield':
      return {
        badge: '🛡0',
        title: pt ? 'Escudo do Chão (0)' : 'Floor Shield (0)',
        detail: pt
          ? 'Quem pegar daqui ganha 1 espaço extra de 0 pontos no Chão nesta rodada.'
          : 'Drafting here grants a 0-penalty extra Floor slot for this round.',
      };
  }
}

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
