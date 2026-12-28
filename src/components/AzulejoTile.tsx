import React from 'react';
import type { FloorItem, TileColor } from '../types/game';
import { usePreferences } from '../preferences';
import { TILE_LABELS, useLocale } from '../i18n';

interface AzulejoTileProps {
  color: FloorItem;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'fill';
  ghost?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  animatePop?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AzulejoTileProps['size']>, string> = {
  xs: 'w-5 h-5 rounded-[4px]',
  sm: 'w-7 h-7 sm:w-8 sm:h-8 rounded-md',
  md: 'w-9 h-9 sm:w-11 sm:h-11 rounded-lg',
  lg: 'w-11 h-11 sm:w-13 sm:h-13 rounded-xl',
  /** Takes the size of its container */
  fill: 'w-full h-full rounded-[18%]',
};

const PALETTE: Record<TileColor, { base: string; deep: string; border: string; motif: string; accent: string }> = {
  blue: {
    base: '#1d4ed8',
    deep: '#1e3a8a',
    border: '#93c5fd',
    motif: '#eff6ff',
    accent: '#60a5fa',
  },
  yellow: {
    base: '#eab308',
    deep: '#b45309',
    border: '#fef08a',
    motif: '#fffbeb',
    accent: '#f59e0b',
  },
  red: {
    base: '#dc2626',
    deep: '#881337',
    border: '#fca5a5',
    motif: '#fff1f2',
    accent: '#fb7185',
  },
  black: {
    base: '#272c38',
    deep: '#0f131a',
    border: '#94a3b8',
    motif: '#e2e8f0',
    accent: '#64748b',
  },
  teal: {
    base: '#0891b2',
    deep: '#155e75',
    border: '#a5f3fc',
    motif: '#ecfeff',
    accent: '#22d3ee',
  },
};

/** Handcrafted SVG Portuguese azulejo ceramic tile with unique colorblind-safe geometric motifs. */
export const AzulejoTile: React.FC<AzulejoTileProps> = ({
  color,
  size = 'md',
  ghost = false,
  selected = false,
  dimmed = false,
  highlighted = false,
  animatePop = false,
  className = '',
}) => {
  const { showPatternSymbols, motion } = usePreferences();
  const locale = useLocale();
  const label = color === 'first' ? (locale === 'pt-BR' ? 'Marcador 1º Jogador' : 'First Player Marker') : TILE_LABELS[locale][color];

  const ringClass = selected
    ? 'ring-2 ring-amber-300 scale-108 shadow-lg shadow-amber-500/35 z-10'
    : highlighted
      ? 'ring-2 ring-sky-300 shadow-md shadow-sky-400/30'
      : '';

  const popClass = animatePop && motion !== 'off' ? 'animate-tile-pop' : '';

  if (color === 'first') {
    return (
      <span
        aria-label={label}
        title={label}
        className={`relative inline-flex items-center justify-center shrink-0 select-none transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${popClass} ${dimmed ? 'opacity-45' : ''} ${className}`}
        style={{
          background: 'linear-gradient(145deg, #fffdf5 0%, #f1e6cf 58%, #d7c39c 100%)',
          boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), inset 0 -2px 3px rgba(120,86,34,0.35), 0 2px 5px rgba(0,0,0,0.35)',
          border: '1.5px solid #ca8a04',
        }}
      >
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          <rect x="3.5" y="3.5" width="33" height="33" rx="4" fill="none" stroke="#b45309" strokeWidth="1.2" opacity="0.65" />
          <text
            x="20"
            y="27"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="700"
            fontSize="21"
            fill="#1e3a8a"
          >
            1
          </text>
          <circle cx="8" cy="8" r="1.4" fill="#ca8a04" />
          <circle cx="32" cy="8" r="1.4" fill="#ca8a04" />
          <circle cx="8" cy="32" r="1.4" fill="#ca8a04" />
          <circle cx="32" cy="32" r="1.4" fill="#ca8a04" />
        </svg>
      </span>
    );
  }

  if (color === 'joker') {
    return (
      <span
        aria-label={ghost ? `${label} (${locale === 'pt-BR' ? 'guia' : 'guide'})` : label}
        title={label}
        className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${popClass} ${
          ghost ? 'opacity-35 saturate-75' : dimmed ? 'opacity-40 scale-95' : 'opacity-100'
        } ${className}`}
        style={{
          background: 'linear-gradient(135deg, #fffdf7 0%, #f3e8ff 34%, #fef3c7 66%, #dbeafe 100%)',
          boxShadow: ghost
            ? 'inset 0 0 0 1px rgba(251,191,36,0.45)'
            : 'inset 0 1.5px 2px rgba(255,255,255,0.95), inset 0 -2px 3px rgba(180,83,9,0.32), 0 2px 7px rgba(234,179,8,0.35)',
          border: `1.5px solid ${ghost ? 'rgba(251,191,36,0.45)' : '#f59e0b'}`,
        }}
      >
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          {!ghost && <path d="M0 0 L40 0 L0 26 Z" fill="#ffffff" opacity="0.32" />}
          <rect x="3" y="3" width="34" height="34" rx="4" fill="none" stroke="#d97706" strokeWidth="1.1" opacity="0.55" />
          {/* Four corner color pips symbolizing all Azul colors */}
          <circle cx="8" cy="8" r="2.1" fill="#1d4ed8" />
          <circle cx="32" cy="8" r="2.1" fill="#dc2626" />
          <circle cx="8" cy="32" r="2.1" fill="#0891b2" />
          <circle cx="32" cy="32" r="2.1" fill="#1e293b" />
          {/* Royal golden 8-point starburst */}
          <g transform="translate(20 20)">
            <polygon
              points="0,-13 2.9,-3.3 13,0 2.9,3.3 0,13 -2.9,3.3 -13,0 -2.9,-3.3"
              fill="#d97706"
            />
            <polygon
              points="0,-9.5 2.2,-2.4 9.5,0 2.2,2.4 0,9.5 -2.2,2.4 -9.5,0 -2.2,-2.4"
              transform="rotate(45)"
              fill="#facc15"
            />
            <circle r="3.4" fill="#fffbeb" stroke="#b45309" strokeWidth="1.1" />
          </g>
        </svg>
      </span>
    );
  }

  const p = PALETTE[color];

  return (
    <span
      aria-label={ghost ? `${label} (${locale === 'pt-BR' ? 'guia' : 'guide'})` : label}
      title={label}
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${popClass} ${
        ghost ? 'opacity-26 saturate-75' : dimmed ? 'opacity-40 scale-95' : 'opacity-100'
      } ${className}`}
      style={{
        background: `linear-gradient(145deg, ${p.base} 0%, ${p.deep} 100%)`,
        boxShadow: ghost
          ? 'inset 0 0 0 1px rgba(255,255,255,0.22)'
          : `inset 0 1.5px 1.5px rgba(255,255,255,0.42), inset 0 -2px 3px rgba(0,0,0,0.4), 0 2px 6px rgba(0,0,0,0.38)`,
        border: `1.5px solid ${ghost ? 'rgba(255,255,255,0.2)' : p.border}`,
      }}
    >
      <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
        {/* Glaze diagonal highlight */}
        {!ghost && (
          <path d="M0 0 L40 0 L0 26 Z" fill="#ffffff" opacity="0.14" />
        )}
        {/* Delicate inner ceramic rim */}
        <rect x="3" y="3" width="34" height="34" rx="4" fill="none" stroke={p.motif} strokeWidth="0.9" opacity="0.32" />

        {showPatternSymbols && color === 'blue' && (
          /* Cobalt 8-Point Azulejo Compass Star */
          <g transform="translate(20 20)">
            <polygon points="0,-13 3.2,-3.2 13,0 3.2,3.2 0,13 -3.2,3.2 -13,0 -3.2,-3.2" fill={p.motif} opacity="0.92" />
            <polygon
              points="0,-9 2.4,-2.4 9,0 2.4,2.4 0,9 -2.4,2.4 -9,0 -2.4,-2.4"
              transform="rotate(45)"
              fill={p.accent}
              opacity="0.9"
            />
            <circle r="3" fill={p.deep} />
          </g>
        )}

        {showPatternSymbols && color === 'yellow' && (
          /* Golden Sunburst Medallion */
          <g transform="translate(20 20)">
            <circle r="11" fill="none" stroke={p.motif} strokeWidth="1.6" strokeDasharray="3.2 2.4" opacity="0.9" />
            <polygon points="0,-12 2.5,-4.5 10,-6 4.5,-1 11,4 3.5,4.5 4,12 0,6 -4,12 -3.5,4.5 -11,4 -4.5,-1 -10,-6 -2.5,-4.5" fill={p.motif} opacity="0.88" />
            <circle r="4.3" fill={p.deep} />
            <circle r="2.1" fill={p.motif} />
          </g>
        )}

        {showPatternSymbols && color === 'red' && (
          /* Crimson Moorish Rosette */
          <g transform="translate(20 20)">
            <circle cx="0" cy="-7" r="4.6" fill={p.motif} opacity="0.88" />
            <circle cx="0" cy="7" r="4.6" fill={p.motif} opacity="0.88" />
            <circle cx="-7" cy="0" r="4.6" fill={p.motif} opacity="0.88" />
            <circle cx="7" cy="0" r="4.6" fill={p.motif} opacity="0.88" />
            <circle r="4.2" fill={p.deep} />
            <circle r="2" fill={p.border} />
          </g>
        )}

        {showPatternSymbols && color === 'black' && (
          /* Obsidian Interlocking Diamond Knot */
          <g transform="translate(20 20)">
            <rect x="-8.5" y="-8.5" width="17" height="17" fill="none" stroke={p.motif} strokeWidth="2.1" opacity="0.9" />
            <rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)" fill="none" stroke={p.motif} strokeWidth="2.1" opacity="0.9" />
            <rect x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)" fill={p.motif} opacity="0.85" />
          </g>
        )}

        {showPatternSymbols && color === 'teal' && (
          /* Turquoise Atlantic Snowflake */
          <g transform="translate(20 20)" stroke={p.motif} strokeLinecap="round" strokeWidth="2.1">
            <line x1="0" y1="-11.5" x2="0" y2="11.5" />
            <line x1="-11.5" y1="0" x2="11.5" y2="0" />
            <line x1="-8" y1="-8" x2="8" y2="8" />
            <line x1="8" y1="-8" x2="-8" y2="8" />
            <circle r="3.4" fill={p.deep} stroke={p.motif} strokeWidth="1.6" />
          </g>
        )}
      </svg>
    </span>
  );
};
