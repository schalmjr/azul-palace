/**
 * Extensible registry of Azul Palace standalone editions.
 *
 * Each playable sequel lives in its own isolated vertical slice under `src/games/<edition>/`
 * so Classic Azul saves, replays, Daily Challenge seeds, and online rooms are never affected
 * when new sequels are added.
 */

export type EditionId = 'classic' | 'sintra' | 'summer_pavilion' | 'queens_garden' | 'duel';

export type PlayableEditionId = 'classic' | 'sintra' | 'summer_pavilion' | 'queens_garden' | 'duel';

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
    id: 'sintra',
    status: 'available',
    year: 2018,
    icon: '🪟',
    titleEn: 'Azul: Stained Glass of Sintra',
    titlePt: 'Azul: Vitrais de Sintra',
    shortTitleEn: 'Sintra',
    shortTitlePt: 'Sintra',
    taglineEn: 'Guide your Glazier across 8 double-sided pattern strips and score cascading stained-glass windows.',
    taglinePt: 'Guie seu Vidraceiro por 8 faixas dupla-face e pontue janelas de vitrais em cascata.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#0891b2',
    highlightsEn: ['Glazier Pawn', 'Double-Sided Strips', 'Side A & Side B'],
    highlightsPt: ['Peão Vidraceiro', 'Faixas Dupla-Face', 'Lado A & Lado B'],
  },
  {
    id: 'summer_pavilion',
    status: 'available',
    year: 2019,
    icon: '✦',
    titleEn: 'Azul: Summer Pavilion',
    titlePt: 'Azul: Pavilhão de Verão',
    shortTitleEn: 'Pavilion',
    shortTitlePt: 'Pavilhão',
    taglineEn: 'Six rounds of rotating wild colors, diamond tiles, 7 six-pointed stars, and bonus chains.',
    taglinePt: 'Seis rodadas com cor curinga rotativa, losangos, 7 estrelas de 6 pontas e cadeias de bônus.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#9333ea',
    highlightsEn: ['6 Wild Rounds', 'Colored & Monochrome', 'Pillar · Statue · Window'],
    highlightsPt: ['6 Rodadas Curinga', 'Colorido & Monocromático', 'Pilar · Estátua · Janela'],
  },
  {
    id: 'queens_garden',
    status: 'available',
    year: 2021,
    icon: '🌿',
    titleEn: "Azul: Queen's Garden",
    titlePt: 'Azul: Jardim da Rainha',
    shortTitleEn: 'Garden',
    shortTitlePt: 'Jardim',
    taglineEn: 'Arrange hexagonal tiles by color and pattern, expand with Pavilions, and score connected royal garden groups.',
    taglinePt: 'Combine hexágonos por cor e símbolo, expanda com Pavilhões e pontue grupos conectados no jardim real.',
    playerRangeEn: '2–4 players',
    playerRangePt: '2–4 jogadores',
    accentHex: '#16a34a',
    highlightsEn: ['Hex Tiles', 'Color & Pattern Match', 'Rotary Wheel'],
    highlightsPt: ['Peças Hexagonais', 'Cor & Símbolo', 'Roda de Pontuação'],
  },
  {
    id: 'duel',
    status: 'available',
    year: 2025,
    icon: '🌙',
    titleEn: 'Azul Duel',
    titlePt: 'Azul Duelo',
    shortTitleEn: 'Duel',
    shortTitlePt: 'Duelo',
    taglineEn: 'Head-to-head 2-player strategy with rotatable Dome-Plates, Sun/Moon factory stacks, and Scoring Tablets.',
    taglinePt: 'Estratégia 1v1 com Placas de Cúpula giratórias, fábricas Sol/Lua e Tábuas de Pontuação.',
    playerRangeEn: '2 players',
    playerRangePt: '2 jogadores',
    accentHex: '#d97706',
    highlightsEn: ['2-Player Exclusive', 'Dome Plates', 'Sun & Moon Stacks'],
    highlightsPt: ['Exclusivo 2 Jogadores', 'Placas de Cúpula', 'Pilhas Sol & Lua'],
  },
] as const;

export const PLAYABLE_EDITIONS: readonly EditionMeta[] = EDITIONS.filter((e) => e.status === 'available');
export const UPCOMING_EDITIONS: readonly EditionMeta[] = EDITIONS.filter((e) => e.status === 'coming_soon');

export function getEditionMeta(id: EditionId): EditionMeta {
  return EDITIONS.find((e) => e.id === id) ?? EDITIONS[0];
}

export function isPlayableEdition(id: string): id is PlayableEditionId {
  return (
    id === 'classic' ||
    id === 'sintra' ||
    id === 'summer_pavilion' ||
    id === 'queens_garden' ||
    id === 'duel'
  );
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
