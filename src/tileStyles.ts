import type { Tile } from './types/game';

export type TileStyleId = 'azulejo' | 'chocolatier' | 'stained_glass' | 'porcelain' | 'gemstone';

export interface TileStyleMeta {
  id: TileStyleId;
  nameEn: string;
  namePt: string;
  descEn: string;
  descPt: string;
}

export const TILE_STYLES: readonly TileStyleMeta[] = [
  {
    id: 'azulejo',
    nameEn: 'Royal Azulejos',
    namePt: 'Azulejos Reais',
    descEn: 'Classic Portuguese glazed ceramics with geometric stars & rosettes.',
    descPt: 'Cerâmica portuguesa clássica com estrelas e rosetas geométricas.',
  },
  {
    id: 'chocolatier',
    nameEn: 'Master Chocolatier',
    namePt: 'Mestre Chocolateiro',
    descEn: 'Artisan pralines, truffles, berry bonbons, dark cocoa & mint creams.',
    descPt: 'Pralinês, trufas, bombons de framboesa, cacau amargo e menta.',
  },
  {
    id: 'stained_glass',
    nameEn: 'Sintra Stained Glass',
    namePt: 'Vitrais de Sintra',
    descEn: 'Luminous leaded cathedral glass panes with bold dark cames.',
    descPt: 'Vitrais luminosos com molduras de chumbo e formas góticas.',
  },
  {
    id: 'porcelain',
    nameEn: 'Delft & Ming Porcelain',
    namePt: 'Porcelana Pintada',
    descEn: 'Crisp ivory porcelain tiles with vivid hand-painted underglaze emblems.',
    descPt: 'Porcelana marfim clara com brasões vibrantes pintados à mão.',
  },
  {
    id: 'gemstone',
    nameEn: 'Palace Jewels',
    namePt: 'Joias do Palácio',
    descEn: 'Faceted sapphire, citrine, ruby, onyx & aquamarine cuts.',
    descPt: 'Safira, citrino, rubi, ônix e água-marinha lapidados.',
  },
] as const;

export function isTileStyleId(v: unknown): v is TileStyleId {
  return typeof v === 'string' && TILE_STYLES.some((s) => s.id === v);
}

/** Mini-wall & PNG summary card swatches per tile style so previews match the active tile set. */
export const TILE_STYLE_SWATCHES: Record<TileStyleId, Record<Tile, string>> = {
  azulejo: {
    blue: '#2563eb',
    yellow: '#eab308',
    red: '#dc2626',
    black: '#334155',
    teal: '#06b6d4',
    joker: 'linear-gradient(135deg, #fde68a, #f5d0fe, #bae6fd)',
  },
  chocolatier: {
    blue: '#3730a3',
    yellow: '#d97706',
    red: '#be123c',
    black: '#3f2318',
    teal: '#0d9488',
    joker: 'linear-gradient(135deg, #fef3c7, #f59e0b, #fffbeb)',
  },
  stained_glass: {
    blue: '#1d4ed8',
    yellow: '#f59e0b',
    red: '#e11d48',
    black: '#475569',
    teal: '#0ea5e9',
    joker: 'linear-gradient(135deg, #60a5fa, #fde047, #f472b6, #34d399)',
  },
  porcelain: {
    blue: '#1e40af',
    yellow: '#ca8a04',
    red: '#b91c1c',
    black: '#1f2937',
    teal: '#0f766e',
    joker: 'linear-gradient(135deg, #fffbeb, #fcd34d, #e0f2fe)',
  },
  gemstone: {
    blue: '#2563eb',
    yellow: '#eab308',
    red: '#dc2626',
    black: '#1e293b',
    teal: '#06b6d4',
    joker: 'linear-gradient(135deg, #e0f2fe, #fce7f3, #fef08a)',
  },
};
