import React from 'react';
import type { SpTileColor } from '../types';

export interface SpColorVisual {
  en: string;
  pt: string;
  bg: string;
  bgLight: string;
  bgDark: string;
  border: string;
  ink: string;
  motif: string;
  slotTint: string;
}

export const SP_COLOR_VISUALS: Record<SpTileColor, SpColorVisual> = {
  purple: {
    en: 'Purple',
    pt: 'Roxo',
    bg: '#7e22ce',
    bgLight: '#a855f7',
    bgDark: '#4c1d95',
    border: '#d8b4fe',
    ink: '#ffffff',
    motif: '#f3e8ff',
    slotTint: 'rgba(168, 85, 247, 0.24)',
  },
  green: {
    en: 'Green',
    pt: 'Verde',
    bg: '#15803d',
    bgLight: '#22c55e',
    bgDark: '#14532d',
    border: '#86efac',
    ink: '#ffffff',
    motif: '#dcfce7',
    slotTint: 'rgba(34, 197, 94, 0.22)',
  },
  orange: {
    en: 'Orange',
    pt: 'Laranja',
    bg: '#ea580c',
    bgLight: '#fb923c',
    bgDark: '#9a3412',
    border: '#fed7aa',
    ink: '#ffffff',
    motif: '#ffedd5',
    slotTint: 'rgba(251, 146, 60, 0.24)',
  },
  yellow: {
    en: 'Yellow',
    pt: 'Amarelo',
    bg: '#ca8a04',
    bgLight: '#facc15',
    bgDark: '#854d0e',
    border: '#fef08a',
    ink: '#1e1b0a',
    motif: '#fef9c3',
    slotTint: 'rgba(250, 204, 21, 0.24)',
  },
  blue: {
    en: 'Blue',
    pt: 'Azul',
    bg: '#1d4ed8',
    bgLight: '#3b82f6',
    bgDark: '#1e3a8a',
    border: '#93c5fd',
    ink: '#ffffff',
    motif: '#dbeafe',
    slotTint: 'rgba(59, 130, 246, 0.24)',
  },
  red: {
    en: 'Red',
    pt: 'Vermelho',
    bg: '#b91c1c',
    bgLight: '#ef4444',
    bgDark: '#7f1d1d',
    border: '#fca5a5',
    ink: '#ffffff',
    motif: '#fee2e2',
    slotTint: 'rgba(239, 68, 68, 0.24)',
  },
};

/** Distinct colorblind-safe SVG motif rendered centered at (0,0) inside a radius ~12 diamond. */
export function renderSpMotif(color: SpTileColor, scale = 1): React.ReactNode {
  const stroke = SP_COLOR_VISUALS[color].motif;
  switch (color) {
    case 'purple':
      // 4-point royal star rosette
      return (
        <g transform={`scale(${scale})`} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round">
          <path d="M0,-9 L2.4,-2.4 L9,0 L2.4,2.4 L0,9 L-2.4,2.4 L-9,0 L-2.4,-2.4 Z" fill={stroke} fillOpacity="0.28" />
          <circle cx="0" cy="0" r="2" fill={stroke} />
        </g>
      );
    case 'green':
      // Botanical quatrefoil leaf
      return (
        <g transform={`scale(${scale})`} fill="none" stroke={stroke} strokeWidth="1.6">
          <path d="M0,-9 C4,-4 4,4 0,9 C-4,4 -4,-4 0,-9 Z" fill={stroke} fillOpacity="0.26" />
          <line x1="0" y1="-7" x2="0" y2="7" />
        </g>
      );
    case 'orange':
      // Sunburst concentric diamond
      return (
        <g transform={`scale(${scale})`} fill="none" stroke={stroke} strokeWidth="1.6">
          <polygon points="0,-8 6,0 0,8 -6,0" fill={stroke} fillOpacity="0.22" />
          <circle cx="0" cy="0" r="2.6" fill={stroke} />
        </g>
      );
    case 'yellow':
      // Golden compass dots
      return (
        <g transform={`scale(${scale})`} fill="none" stroke="#713f12" strokeWidth="1.6">
          <circle cx="0" cy="0" r="5.5" fill="#fef08a" fillOpacity="0.45" />
          <line x1="0" y1="-8" x2="0" y2="8" />
          <line x1="-5" y1="0" x2="5" y2="0" />
        </g>
      );
    case 'blue':
      // Azulejo waves
      return (
        <g transform={`scale(${scale})`} fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round">
          <path d="M-5,-3 Q0,-7 5,-3" />
          <path d="M-6,1 Q0,-3 6,1" />
          <path d="M-5,5 Q0,1 5,5" />
        </g>
      );
    case 'red':
      // Crimson cross-lattice
      return (
        <g transform={`scale(${scale})`} fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round">
          <line x1="-4.5" y1="-4.5" x2="4.5" y2="4.5" />
          <line x1="4.5" y1="-4.5" x2="-4.5" y2="4.5" />
          <circle cx="0" cy="0" r="6" strokeOpacity="0.55" />
        </g>
      );
  }
}

interface SpDiamondTileProps {
  color: SpTileColor;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isWild?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  badge?: string | number;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const SIZE_DIMS = {
  xs: { w: 22, h: 32 },
  sm: { w: 28, h: 42 },
  md: { w: 34, h: 50 },
  lg: { w: 42, h: 62 },
};

export const SpDiamondTile: React.FC<SpDiamondTileProps> = ({
  color,
  size = 'md',
  isWild = false,
  selected = false,
  dimmed = false,
  badge,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const vis = SP_COLOR_VISUALS[color];
  const dims = SIZE_DIMS[size];
  const gradId = `sp-tile-${color}-${size}`;

  const svg = (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox="0 0 40 58"
      aria-hidden={onClick ? true : undefined}
      role={onClick ? undefined : 'img'}
      aria-label={onClick ? undefined : ariaLabel ?? vis.en}
      className="block drop-shadow-sm select-none"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={vis.bgLight} />
          <stop offset="55%" stopColor={vis.bg} />
          <stop offset="100%" stopColor={vis.bgDark} />
        </linearGradient>
      </defs>
      {/* Outer 60°/120° diamond body */}
      <polygon
        points="20,2 38,29 20,56 2,29"
        fill={`url(#${gradId})`}
        stroke={isWild ? '#fde047' : vis.border}
        strokeWidth={isWild ? 2.8 : 1.6}
      />
      {/* Inner faceted highlight bevel */}
      <polygon
        points="20,6 34,29 20,52 6,29"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1"
      />
      {/* Colorblind-safe geometric motif */}
      <g transform="translate(20, 29)">{renderSpMotif(color, 1.05)}</g>
      {/* Wild round golden star emblem */}
      {isWild && (
        <g transform="translate(20, 12)">
          <circle cx="0" cy="0" r="6" fill="#fef08a" stroke="#854d0e" strokeWidth="1" />
          <text
            x="0"
            y="3"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="900"
            fill="#713f12"
          >
            ★
          </text>
        </g>
      )}
    </svg>
  );

  const wrapperClass = `relative inline-flex items-center justify-center transition-transform ${
    selected ? 'scale-110 -translate-y-0.5 drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]' : ''
  } ${dimmed ? 'opacity-40' : ''} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? vis.en}
        className={`${wrapperClass} cursor-pointer hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-md`}
      >
        {svg}
        {badge !== undefined && (
          <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-950/90 text-white text-[10px] font-bold flex items-center justify-center border border-white/25">
            {badge}
          </span>
        )}
      </button>
    );
  }

  return (
    <span className={wrapperClass}>
      {svg}
      {badge !== undefined && (
        <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-950/90 text-white text-[10px] font-bold flex items-center justify-center border border-white/25">
          {badge}
        </span>
      )}
    </span>
  );
};

/** Distinct white/navy diamond Start Player token for Summer Pavilion. */
export const SpStartPlayerToken: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const dims = size === 'sm' ? { w: 24, h: 36 } : { w: 30, h: 44 };
  return (
    <svg
      width={dims.w}
      height={dims.h}
      viewBox="0 0 40 58"
      role="img"
      aria-label="Start Player Token"
      className="block drop-shadow-md select-none shrink-0"
    >
      <polygon points="20,2 38,29 20,56 2,29" fill="#f8fafc" stroke="#1e3a8a" strokeWidth="2.4" />
      <polygon points="20,7 33,29 20,51 7,29" fill="none" stroke="#3b82f6" strokeWidth="1.2" />
      <text x="20" y="34" textAnchor="middle" fontSize="16" fontWeight="900" fill="#1e3a8a">
        1
      </text>
    </svg>
  );
};
