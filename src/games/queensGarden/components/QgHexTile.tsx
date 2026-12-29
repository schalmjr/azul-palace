import React from 'react';
import { QG_FEATURE_JOKERS, QG_PATTERN_VALUE } from '../hex';
import type { QgColor, QgFeature, QgPattern } from '../types';

export interface QgColorVisual {
  en: string;
  pt: string;
  bg: string;
  bgEnd: string;
  border: string;
  ink: string;
}

export const QG_COLOR_VISUALS: Record<QgColor, QgColorVisual> = {
  purple: {
    en: 'Purple',
    pt: 'Roxo',
    bg: '#5b21b6',
    bgEnd: '#2e1065',
    border: '#a78bfa',
    ink: '#faf5ff',
  },
  blue: {
    en: 'Blue',
    pt: 'Azul',
    bg: '#2563eb',
    bgEnd: '#1e3a8a',
    border: '#93c5fd',
    ink: '#eff6ff',
  },
  green: {
    en: 'Dark Green',
    pt: 'Verde Escuro',
    bg: '#15803d',
    bgEnd: '#14532d',
    border: '#86efac',
    ink: '#f0fdf4',
  },
  lime: {
    en: 'Light Green',
    pt: 'Verde Claro',
    bg: '#84cc16',
    bgEnd: '#4d7c0f',
    border: '#d9f99d',
    ink: '#1a2e05',
  },
  yellow: {
    en: 'Yellow',
    pt: 'Amarelo',
    bg: '#facc15',
    bgEnd: '#ca8a04',
    border: '#fef08a',
    ink: '#422006',
  },
  lavender: {
    en: 'Lavender',
    pt: 'Lilás',
    bg: '#d8a9f5',
    bgEnd: '#b57edc',
    border: '#f3e8ff',
    ink: '#3b0764',
  },
};

export const QG_PATTERN_VISUALS: Record<QgPattern, { en: string; pt: string; icon: string }> = {
  tree: { en: 'Tree', pt: 'Árvore', icon: '🌲' },
  bird: { en: 'Bird', pt: 'Pássaro', icon: '🐦' },
  butterfly: { en: 'Butterfly', pt: 'Borboleta', icon: '🦋' },
  flower: { en: 'Flower', pt: 'Flor', icon: '🌺' },
  star: { en: 'Star', pt: 'Estrela', icon: '✦' },
  mosaic: { en: 'Mosaic', pt: 'Mosaico', icon: '❖' },
};

export const QG_FEATURE_VISUALS: Record<QgFeature, { en: string; pt: string; icon: string; jokers: number }> = {
  fountain: { en: 'Fountain', pt: 'Fonte', icon: '⛲', jokers: QG_FEATURE_JOKERS.fountain },
  statue: { en: 'Statue', pt: 'Estátua', icon: '🗿', jokers: QG_FEATURE_JOKERS.statue },
  pavilion: { en: 'Pavilion', pt: 'Pavilhão', icon: '🏛️', jokers: QG_FEATURE_JOKERS.pavilion },
  bench: { en: 'Bench', pt: 'Banco', icon: '🪑', jokers: QG_FEATURE_JOKERS.bench },
};

const SIZE_PX: Record<'xs' | 'sm' | 'md', number> = {
  xs: 24,
  sm: 34,
  md: 42,
};

interface QgHexTileProps {
  color: QgColor;
  pattern: QgPattern;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  highlight?: boolean;
  dim?: boolean;
}

/** Pointy-top botanical hexagon SVG tile showing color, pattern icon, and cost/value (1..6). */
export const QgHexTileSvg: React.FC<QgHexTileProps> = ({
  color,
  pattern,
  size = 'sm',
  selected = false,
  highlight = false,
  dim = false,
}) => {
  const px = SIZE_PX[size];
  const vis = QG_COLOR_VISUALS[color];
  const pat = QG_PATTERN_VISUALS[pattern];
  const val = QG_PATTERN_VALUE[pattern];
  const gradId = `qg-${color}-${pattern}-${size}`;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none transition-transform ${
        selected ? 'scale-110 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]' : ''
      } ${highlight ? 'animate-pulse drop-shadow-[0_0_6px_rgba(34,211,238,0.9)]' : ''} ${
        dim ? 'opacity-45' : ''
      }`}
      style={{ width: px, height: px }}
      title={`${vis.en} ${pat.en} (cost/value ${val})`}
    >
      <svg width={px} height={px} viewBox="0 0 44 44" aria-hidden="true" className="block overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={vis.bg} />
            <stop offset="100%" stopColor={vis.bgEnd} />
          </linearGradient>
        </defs>
        <polygon
          points="22,2 40,12 40,32 22,42 4,32 4,12"
          fill={`url(#${gradId})`}
          stroke={selected ? '#fbbf24' : highlight ? '#67e8f9' : vis.border}
          strokeWidth={selected || highlight ? 2.6 : 1.7}
        />
        <text
          x="22"
          y={size === 'xs' ? '24' : '22'}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={size === 'xs' ? '14' : '15'}
          fill={vis.ink}
        >
          {pat.icon}
        </text>
        {size !== 'xs' && (
          <text
            x="22"
            y="34"
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="800"
            fill={vis.ink}
            opacity="0.92"
          >
            {val}
          </text>
        )}
      </svg>
    </span>
  );
};

export const QgJokerHexBadge: React.FC<{ count?: number }> = ({ count }) => (
  <span
    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border shadow-sm"
    style={{
      background: 'linear-gradient(135deg, #f8fafc, #94a3b8)',
      borderColor: '#fde68a',
      color: '#0f172a',
    }}
    title="Joker Hex (substitutes for any missing tile when paying placement costs; +1 pt if kept at game end)"
  >
    🃏 {count !== undefined ? `×${count}` : 'Joker'}
  </span>
);
