export type ThemeId = 'evora' | 'lisbon' | 'sintra' | 'porto' | 'ceramic';

export interface ThemeMeta {
  id: ThemeId;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
  swatches: [string, string, string];
  isLight?: boolean;
}

export const THEMES: readonly ThemeMeta[] = [
  {
    id: 'evora',
    nameEn: 'Royal Évora',
    namePt: 'Évora Real',
    descEn: 'Deep midnight indigo, cobalt azulejo & burnished gold.',
    descPt: 'Índigo profundo, azulejo cobalto e ouro envelhecido.',
    swatches: ['#0c1528', '#2563eb', '#eab308'],
  },
  {
    id: 'lisbon',
    nameEn: 'Lisbon Sun',
    namePt: 'Sol de Lisboa',
    descEn: 'Warm limestone daylight, terracotta & Atlantic blue.',
    descPt: 'Calcário ensolarado, terracota e azul atlântico.',
    swatches: ['#f5efe6', '#1d4ed8', '#c2410c'],
    isLight: true,
  },
  {
    id: 'sintra',
    nameEn: 'Sintra Courtyard',
    namePt: 'Pátio de Sintra',
    descEn: 'Lush emerald tilework, mossy stone & antique brass.',
    descPt: 'Esmeralda exuberante, pedra antiga e latão dourado.',
    swatches: ['#0b1c18', '#059669', '#d97706'],
  },
  {
    id: 'porto',
    nameEn: 'Porto Cellar',
    namePt: 'Adega do Porto',
    descEn: 'Warm slate charcoal, ruby wine accents & gilded amber.',
    descPt: 'Ardósia quente, tons de vinho rubi e âmbar dourado.',
    swatches: ['#1a1116', '#be123c', '#f59e0b'],
  },
  {
    id: 'ceramic',
    nameEn: 'High-Contrast Porcelain',
    namePt: 'Porcelana Alto Contraste',
    descEn: 'Ultra-crisp obsidian slate with vivid colorblind-friendly tiles.',
    descPt: 'Contraste máximo com padrões geométricos super nítidos.',
    swatches: ['#090d16', '#38bdf8', '#fde047'],
  },
];

const THEME_KEY = 'azul-palace-theme';

export function loadTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY) as ThemeId | null;
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch {
    // Ignore
  }
  return 'evora';
}

export function applyTheme(theme: ThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
    const meta = THEMES.find((t) => t.id === theme);
    document.documentElement.style.colorScheme = meta?.isLight ? 'light' : 'dark';
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
