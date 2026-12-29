/**
 * Extensible registry of Azul Palace standalone editions.
 *
 * Each playable sequel lives in its own isolated vertical slice under `src/games/<edition>/`
 * so Classic Azul saves, replays, Daily Challenge seeds, and online rooms are never affected
 * when new sequels are added.
 */

export type EditionId = 'classic' | 'summer_pavilion' | 'sintra' | 'queens_garden' | 'duel';

export type PlayableEditionId = 'classic' | 'summer_pavilion';

export type EditionStatus = 'available' | 'coming_soon';

export interface EditionMeta {
  id: EditionId;
  status: EditionStatus;
  year: number;
  icon: string;
  titleEn: string;
  titlePt: string;
  shortTitleEn: string;
  shortTitlePt: string;
  taglineEn: string;
  taglinePt: string;
  playerRangeEn: string;
  playerRangePt: string;
  accentHex: string;
  highlightsEn: readonly string[];
  highlightsPt: readonly string[];
}

export const EDITIONS: readonly EditionMeta[] = [
  {
    id: 'classic',
    status: 'available',
    year: 2017,
    icon: '🏛️',
    titleEn: 'Azul: Classic',
    titlePt: 'Azul: Clássico',
    shortTitleEn: 'Classic',
    shortTitlePt: 'Clássico',
    taglineEn: 'Draft square azulejos onto 5 pattern lines and tile the Royal Palace of Évora.',
    taglinePt: 'Escolha azulejos quadrados para 5 linhas de padrão e decore o Palácio Real de Évora.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#2563eb',
    highlightsEn: ['4 Wall Sides', '3 Expansions', 'Daily & Online'],
    highlightsPt: ['4 Paredes', '3 Expansões', 'Diário & Online'],
  },
  {
    id: 'summer_pavilion',
    status: 'available',
    year: 2019,
    icon: '✦',
    titleEn: 'Azul: Summer Pavilion',
    titlePt: 'Azul: Pavilhão de Verão',
    shortTitleEn: 'Summer Pavilion',
    shortTitlePt: 'Pavilhão de Verão',
    taglineEn: 'Six rounds of rotating wild colors, diamond tiles, 7 six-pointed stars, and bonus chains.',
    taglinePt: 'Seis rodadas com cor curinga rotativa, losangos, 7 estrelas de 6 pontas e cadeias de bônus.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#9333ea',
    highlightsEn: ['6 Wild Rounds', 'Colored & Monochrome', 'Pillar · Statue · Window'],
    highlightsPt: ['6 Rodadas Curinga', 'Colorido & Monocromático', 'Pilar · Estátua · Janela'],
  },
  {
    id: 'sintra',
    status: 'coming_soon',
    year: 2018,
    icon: '🪟',
    titleEn: 'Stained Glass of Sintra',
    titlePt: 'Vitrais de Sintra',
    shortTitleEn: 'Sintra',
    shortTitlePt: 'Sintra',
    taglineEn: 'Move your glazier across double-sided window panes to install stained glass.',
    taglinePt: 'Mova o vidraceiro por painéis dupla-face para montar vitrais coloridos.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#0891b2',
    highlightsEn: ['Double-Sided Panes', 'Glazier Pawn'],
    highlightsPt: ['Painéis Dupla-Face', 'Peão Vidraceiro'],
  },
  {
    id: 'queens_garden',
    status: 'coming_soon',
    year: 2021,
    icon: '🌿',
    titleEn: "Queen's Garden",
    titlePt: 'Jardim da Rainha',
    shortTitleEn: "Queen's Garden",
    shortTitlePt: 'Jardim da Rainha',
    taglineEn: 'Arrange hexagonal garden tiles by color and symbol to adorn the royal courtyard.',
    taglinePt: 'Combine peças hexagonais por cor e símbolo para projetar o jardim real.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#16a34a',
    highlightsEn: ['Hex Tiles', 'Color & Pattern Match'],
    highlightsPt: ['Peças Hexagonais', 'Cor & Símbolo'],
  },
  {
    id: 'duel',
    status: 'coming_soon',
    year: 2025,
    icon: '🌙',
    titleEn: 'Azul Duel',
    titlePt: 'Azul Duelo',
    shortTitleEn: 'Duel',
    shortTitlePt: 'Duelo',
    taglineEn: 'Head-to-head 2-player strategy with dome-plates and day/night factory stacks.',
    taglinePt: 'Estratégia frente a frente para 2 jogadores com cúpulas e pilhas de fábricas.',
    playerRangeEn: '2 players',
    playerRangePt: '2 jogadores',
    accentHex: '#d97706',
    highlightsEn: ['2-Player Exclusive', 'Dome Plates'],
    highlightsPt: ['Exclusivo 2 Jogadores', 'Placas de Cúpula'],
  },
] as const;

export const PLAYABLE_EDITIONS: readonly EditionMeta[] = EDITIONS.filter((e) => e.status === 'available');
export const UPCOMING_EDITIONS: readonly EditionMeta[] = EDITIONS.filter((e) => e.status === 'coming_soon');

export function getEditionMeta(id: EditionId): EditionMeta {
  return EDITIONS.find((e) => e.id === id) ?? EDITIONS[0];
}

export function isPlayableEdition(id: string): id is PlayableEditionId {
  return id === 'classic' || id === 'summer_pavilion';
}

const EDITION_STORAGE_KEY = 'azul-palace-edition-v1';

export function loadSelectedEdition(): PlayableEditionId {
  try {
    const raw = localStorage.getItem(EDITION_STORAGE_KEY);
    if (raw && isPlayableEdition(raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return 'classic';
}

export function saveSelectedEdition(id: PlayableEditionId): void {
  try {
    localStorage.setItem(EDITION_STORAGE_KEY, id);
  } catch {
    // Ignore storage errors
  }
}
