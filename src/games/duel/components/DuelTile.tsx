import React from 'react';
import type { DuelColor, DuelSpaceType } from '../types';

export interface DuelColorVisual {
  en: string;
  pt: string;
  bg: string;
  bgEnd: string;
  border: string;
  ink: string;
  glow: string;
}

export const DUEL_COLOR_VISUALS: Record<DuelColor, DuelColorVisual> = {
  blue: {
    en: 'Dark Blue',
    pt: 'Azul Escuro',
    bg: '#1d4ed8',
    bgEnd: '#1e1b4b',
    border: '#93c5fd',
    ink: '#eff6ff',
    glow: 'rgba(59, 130, 246, 0.5)',
  },
  cyan: {
    en: 'Light Blue',
    pt: 'Azul Claro',
    bg: '#06b6d4',
    bgEnd: '#0e7490',
    border: '#a5f3fc',
    ink: '#083344',
    glow: 'rgba(34, 211, 238, 0.5)',
  },
  yellow: {
    en: 'Yellow',
    pt: 'Amarelo',
    bg: '#facc15',
    bgEnd: '#b45309',
    border: '#fef08a',
    ink: '#422006',
    glow: 'rgba(250, 204, 21, 0.5)',
  },
  red: {
    en: 'Red',
    pt: 'Vermelho',
    bg: '#dc2626',
    bgEnd: '#7f1d1d',
    border: '#fca5a5',
    ink: '#fef2f2',
    glow: 'rgba(248, 113, 113, 0.5)',
  },
  black: {
    en: 'Black',
    pt: 'Preto',
    bg: '#334155',
    bgEnd: '#0f172a',
    border: '#cbd5e1',
    ink: '#f8fafc',
    glow: 'rgba(148, 163, 184, 0.4)',
  },
};

const SIZE_PX: Record<'xxs' | 'xs' | 'sm' | 'md', number> = {
  xxs: 15,
  xs: 21,
  sm: 28,
  md: 34,
};

interface DuelTileProps {
  type: DuelSpaceType;
  size?: 'xxs' | 'xs' | 'sm' | 'md';
  ghost?: boolean;
  selected?: boolean;
  highlight?: boolean;
  className?: string;
}

/**
 * Sleek round acrylic SVG tile for Azul Duel (2025) with colorblind-safe celestial motifs,
 * rainbow Joker space, and auto-fill Gold Star Special tile.
 */
export const DuelTile: React.FC<DuelTileProps> = ({
  type,
  size = 'sm',
  ghost = false,
  selected = false,
  highlight = false,
  className = '',
}) => {
  const px = SIZE_PX[size];
  const isJoker = type === 'joker';
  const isSpecial = type === 'special';
  const vis = !isJoker && !isSpecial ? DUEL_COLOR_VISUALS[type] : null;
  const gradId = `duel-${type}-${size}-${ghost ? 'g' : 'f'}`;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none transition-transform rounded-full ${
        selected ? 'scale-110 ring-2 ring-amber-300' : ''
      } ${highlight ? 'ring-2 ring-cyan-300 animate-pulse' : ''} ${className}`}
      style={{
        width: px,
        height: px,
        filter: !ghost && vis ? `drop-shadow(0 1px 3px ${vis.glow})` : undefined,
      }}
    >
      <svg width={px} height={px} viewBox="0 0 36 36" aria-hidden="true" className="block overflow-visible">
        <defs>
          {isJoker ? (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={ghost ? 0.55 : 1} />
              <stop offset="35%" stopColor="#facc15" stopOpacity={ghost ? 0.55 : 1} />
              <stop offset="70%" stopColor="#f43f5e" stopOpacity={ghost ? 0.55 : 1} />
              <stop offset="100%" stopColor="#a855f7" stopOpacity={ghost ? 0.55 : 1} />
            </linearGradient>
          ) : isSpecial ? (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity={ghost ? 0.28 : 1} />
              <stop offset="100%" stopColor="#d97706" stopOpacity={ghost ? 0.22 : 1} />
            </linearGradient>
          ) : (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={vis!.bg} stopOpacity={ghost ? 0.34 : 0.98} />
              <stop offset="100%" stopColor={vis!.bgEnd} stopOpacity={ghost ? 0.26 : 0.98} />
            </linearGradient>
          )}
        </defs>

        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill={`url(#${gradId})`}
          stroke={
            ghost
              ? isSpecial
                ? '#fbbf24'
                : isJoker
                  ? '#f8fafc'
                  : vis!.border
              : '#0f172a'
          }
          strokeWidth={ghost ? 1.8 : 1.8}
          strokeDasharray={ghost ? '3.5 2.5' : undefined}
        />

        {!ghost && (
          <circle
            cx="18"
            cy="18"
            r="12.8"
            fill="none"
            stroke={isSpecial ? '#fef3c7' : isJoker ? '#ffffff' : vis!.border}
            strokeOpacity="0.55"
            strokeWidth="1.1"
          />
        )}

        {/* Colorblind-safe geometric motifs */}
        {type === 'blue' && (
          <path
            d="M18 9 L21 15 L27 18 L21 21 L18 27 L15 21 L9 18 L15 15 Z"
            fill="none"
            stroke={vis!.ink}
            strokeOpacity={ghost ? 0.7 : 0.9}
            strokeWidth="1.9"
          />
        )}
        {type === 'cyan' && (
          <g fill="none" stroke={vis!.ink} strokeOpacity={ghost ? 0.7 : 0.9} strokeWidth="2">
            <path d="M11 15 Q18 11 25 15" strokeLinecap="round" />
            <path d="M11 21 Q18 17 25 21" strokeLinecap="round" />
          </g>
        )}
        {type === 'yellow' && (
          <g fill="none" stroke={vis!.ink} strokeOpacity={ghost ? 0.7 : 0.9} strokeWidth="2">
            <circle cx="18" cy="18" r="5" />
            <path d="M18 8v2.5M18 25.5V28M8 18h2.5M25.5 18H28" strokeLinecap="round" />
          </g>
        )}
        {type === 'red' && (
          <polygon
            points="18,9 26,18 18,27 10,18"
            fill="none"
            stroke={vis!.ink}
            strokeOpacity={ghost ? 0.7 : 0.9}
            strokeWidth="2"
          />
        )}
        {type === 'black' && (
          <path
            d="M21 11 A7.5 7.5 0 1 0 21 25 A5.5 5.5 0 1 1 21 11 Z"
            fill={vis!.ink}
            fillOpacity={ghost ? 0.65 : 0.9}
          />
        )}
        {isJoker && (
          <circle cx="18" cy="18" r="5.5" fill="none" stroke="#ffffff" strokeWidth="2.2" />
        )}
        {isSpecial && (
          <path
            d="M18 8 L20.7 15 L28 15.5 L22.2 20 L24 27 L18 23 L12 27 L13.8 20 L8 15.5 L15.3 15 Z"
            fill={ghost ? 'none' : '#78350f'}
            stroke={ghost ? '#fde68a' : '#fef3c7'}
            strokeWidth="1.6"
          />
        )}
      </svg>
    </span>
  );
};

export const DuelBonusChipBadge: React.FC<{ color: DuelColor; size?: 'xs' | 'sm' }> = ({
  color,
  size = 'xs',
}) => {
  const vis = DUEL_COLOR_VISUALS[color];
  const dim = size === 'xs' ? 18 : 24;
  return (
    <span
      className="inline-flex items-center justify-center rounded-md border font-extrabold shadow-sm shrink-0"
      style={{
        width: dim,
        height: dim,
        background: `linear-gradient(135deg, ${vis.bg}, ${vis.bgEnd})`,
        borderColor: vis.border,
        color: vis.ink,
        fontSize: size === 'xs' ? 9 : 11,
      }}
      title={`Bonus Chip: ${vis.en} (2 matching or 3 any = 1 tile)`}
    >
      ½
    </span>
  );
};

export const DuelFirstPlayerBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    className={`inline-flex items-center gap-0.5 rounded-full font-extrabold border shadow-sm shrink-0 ${
      compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
    }`}
    style={{
      background: 'linear-gradient(135deg, #1e293b, #0f172a)',
      borderColor: '#fbbf24',
      color: '#fde68a',
    }}
    title="Starting Player Token (-2 pts at end of round; wins tie-breaker!)"
  >
    ☀1st (-2)
  </span>
);
