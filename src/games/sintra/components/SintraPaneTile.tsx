import React from 'react';
import type { SintraColor, SintraPatternSlot } from '../types';

export interface SintraColorVisual {
  en: string;
  pt: string;
  bg: string;
  bgEnd: string;
  border: string;
  ink: string;
  glow: string;
  symbol: string;
}

export const SINTRA_COLOR_VISUALS: Record<SintraColor, SintraColorVisual> = {
  blue: {
    en: 'Blue',
    pt: 'Azul',
    bg: '#0284c7',
    bgEnd: '#1e3a8a',
    border: '#7dd3fc',
    ink: '#f0f9ff',
    glow: 'rgba(56, 189, 248, 0.55)',
    symbol: '◆',
  },
  yellow: {
    en: 'Yellow',
    pt: 'Amarelo',
    bg: '#facc15',
    bgEnd: '#ca8a04',
    border: '#fef08a',
    ink: '#422006',
    glow: 'rgba(250, 204, 21, 0.55)',
    symbol: '☀',
  },
  pink: {
    en: 'Pink',
    pt: 'Rosa',
    bg: '#ec4899',
    bgEnd: '#9d174d',
    border: '#f9a8d4',
    ink: '#fdf2f8',
    glow: 'rgba(244, 114, 182, 0.55)',
    symbol: '✿',
  },
  orange: {
    en: 'Orange',
    pt: 'Laranja',
    bg: '#f97316',
    bgEnd: '#9a3412',
    border: '#fdba74',
    ink: '#fff7ed',
    glow: 'rgba(251, 146, 60, 0.55)',
    symbol: '▲',
  },
  white: {
    en: 'White',
    pt: 'Branco',
    bg: '#f1f5f9',
    bgEnd: '#cbd5e1',
    border: '#ffffff',
    ink: '#1e293b',
    glow: 'rgba(226, 232, 240, 0.55)',
    symbol: '◎',
  },
};

const SIZE_PX: Record<'xxs' | 'xs' | 'sm' | 'md' | 'lg', number> = {
  xxs: 16,
  xs: 22,
  sm: 30,
  md: 38,
  lg: 46,
};

interface SintraPaneTileProps {
  color: SintraPatternSlot;
  size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
  ghost?: boolean;
  highlight?: boolean;
  selected?: boolean;
  className?: string;
}

/**
 * Translucent jewel-toned stained-glass pane SVG with leaded-glass bevel
 * and distinct geometric inner motif for colorblind accessibility.
 */
export const SintraPaneTile: React.FC<SintraPaneTileProps> = ({
  color,
  size = 'md',
  ghost = false,
  highlight = false,
  selected = false,
  className = '',
}) => {
  const px = SIZE_PX[size];
  const isWild = color === 'wild';
  const vis = isWild ? null : SINTRA_COLOR_VISUALS[color];

  const gradId = `sg-${color}-${size}-${ghost ? 'g' : 'f'}`;
  const start = isWild ? '#94a3b8' : vis!.bg;
  const end = isWild ? '#475569' : vis!.bgEnd;
  const border = isWild ? '#e2e8f0' : vis!.border;
  const ink = isWild ? '#f8fafc' : vis!.ink;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none transition-transform ${
        selected ? 'scale-110 ring-2 ring-amber-300 rounded-md' : ''
      } ${highlight ? 'ring-2 ring-cyan-300 rounded-md animate-pulse' : ''} ${className}`}
      style={{
        width: px,
        height: px,
        filter:
          !ghost && vis
            ? `drop-shadow(0 2px 4px ${vis.glow})`
            : undefined,
      }}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 40 40"
        aria-hidden="true"
        className="block overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={start} stopOpacity={ghost ? 0.32 : 0.96} />
            <stop offset="100%" stopColor={end} stopOpacity={ghost ? 0.24 : 0.96} />
          </linearGradient>
        </defs>

        {/* Outer leaded-glass square frame */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="6"
          fill={`url(#${gradId})`}
          stroke={ghost ? border : '#0f172a'}
          strokeWidth={ghost ? 1.8 : 2}
          strokeDasharray={ghost ? '4 2.5' : undefined}
        />

        {/* Inner bevel shine for filled glass panes */}
        {!ghost && (
          <>
            <rect
              x="5"
              y="5"
              width="30"
              height="30"
              rx="4"
              fill="none"
              stroke={border}
              strokeOpacity="0.65"
              strokeWidth="1.2"
            />
            {/* Diagonal cathedral light sheen */}
            <path
              d="M7 18 L18 7 L25 7 L7 25 Z"
              fill="#ffffff"
              fillOpacity={color === 'white' ? 0.55 : 0.24}
            />
          </>
        )}

        {/* Colorblind-friendly geometric leaded motif */}
        {color === 'blue' && (
          <polygon
            points="20,9 30,20 20,31 10,20"
            fill="none"
            stroke={ink}
            strokeOpacity={ghost ? 0.65 : 0.85}
            strokeWidth="2.2"
          />
        )}
        {color === 'yellow' && (
          <g stroke={ink} strokeOpacity={ghost ? 0.65 : 0.85} strokeWidth="2.1" fill="none">
            <circle cx="20" cy="20" r="6" />
            <path d="M20 9v3M20 28v3M9 20h3M28 20h3" strokeLinecap="round" />
          </g>
        )}
        {color === 'pink' && (
          <g stroke={ink} strokeOpacity={ghost ? 0.65 : 0.85} strokeWidth="2" fill="none">
            <circle cx="20" cy="14" r="3.2" />
            <circle cx="20" cy="26" r="3.2" />
            <circle cx="14" cy="20" r="3.2" />
            <circle cx="26" cy="20" r="3.2" />
          </g>
        )}
        {color === 'orange' && (
          <polygon
            points="20,10 30,28 10,28"
            fill="none"
            stroke={ink}
            strokeOpacity={ghost ? 0.65 : 0.85}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        )}
        {color === 'white' && (
          <g stroke={ink} strokeOpacity={ghost ? 0.65 : 0.8} strokeWidth="2" fill="none">
            <circle cx="20" cy="20" r="8" />
            <circle cx="20" cy="20" r="3" />
          </g>
        )}
        {color === 'wild' && (
          <g stroke={ink} strokeOpacity="0.9" strokeWidth="2" fill="none">
            <path d="M20 9 L23 17 L31 20 L23 23 L20 31 L17 23 L9 20 L17 17 Z" />
          </g>
        )}
      </svg>
    </span>
  );
};

export const SintraStartPlayerToken: React.FC<{ size?: 'xs' | 'sm' | 'md' }> = ({ size = 'sm' }) => {
  const px = SIZE_PX[size];
  return (
    <span
      className="inline-flex items-center justify-center rounded-md font-extrabold border-2 shadow-sm shrink-0 select-none"
      style={{
        width: px,
        height: px,
        background: 'linear-gradient(135deg, #0f172a, #1e293b)',
        borderColor: '#fbbf24',
        color: '#fde68a',
        fontSize: Math.max(10, Math.round(px * 0.44)),
      }}
      title="Starting Player Tile (-1 Broken Glass step)"
    >
      1
    </span>
  );
};
