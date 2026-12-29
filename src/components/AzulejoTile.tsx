import React from 'react';
import type { FloorItem, TileColor } from '../types/game';
import { usePreferences } from '../preferences';
import type { TileStyleId } from '../tileStyles';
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
  /** Preview a specific tile style instead of the user's active preference. */
  tileStyle?: TileStyleId;
}

const SIZE_CLASSES: Record<NonNullable<AzulejoTileProps['size']>, string> = {
  xs: 'w-5 h-5 rounded-[4px]',
  sm: 'w-7 h-7 sm:w-8 sm:h-8 rounded-md',
  md: 'w-9 h-9 sm:w-11 sm:h-11 rounded-lg',
  lg: 'w-11 h-11 sm:w-13 sm:h-13 rounded-xl',
  /** Takes the size of its container */
  fill: 'w-full h-full rounded-[18%]',
};

interface ColorSpec {
  base: string;
  deep: string;
  border: string;
  motif: string;
  accent: string;
}

const PALETTE: Record<TileColor, ColorSpec> = {
  blue: { base: '#1d4ed8', deep: '#1e3a8a', border: '#93c5fd', motif: '#eff6ff', accent: '#60a5fa' },
  yellow: { base: '#eab308', deep: '#b45309', border: '#fef08a', motif: '#fffbeb', accent: '#f59e0b' },
  red: { base: '#dc2626', deep: '#881337', border: '#fca5a5', motif: '#fff1f2', accent: '#fb7185' },
  black: { base: '#272c38', deep: '#0f131a', border: '#94a3b8', motif: '#e2e8f0', accent: '#64748b' },
  teal: { base: '#0891b2', deep: '#155e75', border: '#a5f3fc', motif: '#ecfeff', accent: '#22d3ee' },
};

const CHOCOLATIER_PALETTE: Record<TileColor, ColorSpec> = {
  blue: { base: '#4338ca', deep: '#1e1b4b', border: '#a5b4fc', motif: '#eef2ff', accent: '#818cf8' },
  yellow: { base: '#d97706', deep: '#78350f', border: '#fde68a', motif: '#fffbeb', accent: '#fbbf24' },
  red: { base: '#be123c', deep: '#4c0519', border: '#fda4af', motif: '#fff1f2', accent: '#fb7185' },
  black: { base: '#4a2c20', deep: '#1c0f0a', border: '#d6b28e', motif: '#f5e6d3', accent: '#a87c5a' },
  teal: { base: '#0d9488', deep: '#115e59', border: '#99f6e4', motif: '#f0fdfa', accent: '#2dd4bf' },
};

const GLASS_PALETTE: Record<TileColor, ColorSpec> = {
  blue: { base: '#2563eb', deep: '#172554', border: '#60a5fa', motif: '#bfdbfe', accent: '#3b82f6' },
  yellow: { base: '#f59e0b', deep: '#78350f', border: '#fcd34d', motif: '#fef3c7', accent: '#fbbf24' },
  red: { base: '#e11d48', deep: '#4c0519', border: '#fb7185', motif: '#ffe4e6', accent: '#f43f5e' },
  black: { base: '#475569', deep: '#0f172a', border: '#cbd5e1', motif: '#e2e8f0', accent: '#94a3b8' },
  teal: { base: '#06b6d4', deep: '#083344', border: '#67e8f9', motif: '#cffafe', accent: '#22d3ee' },
};

const PORCELAIN_PALETTE: Record<TileColor, ColorSpec> = {
  blue: { base: '#1d4ed8', deep: '#1e3a8a', border: '#1d4ed8', motif: '#1d4ed8', accent: '#60a5fa' },
  yellow: { base: '#b45309', deep: '#78350f', border: '#d97706', motif: '#b45309', accent: '#f59e0b' },
  red: { base: '#b91c1c', deep: '#7f1d1d', border: '#dc2626', motif: '#b91c1c', accent: '#f87171' },
  black: { base: '#1f2937', deep: '#030712', border: '#1f2937', motif: '#1f2937', accent: '#6b7280' },
  teal: { base: '#0f766e', deep: '#134e4a', border: '#0d9488', motif: '#0f766e', accent: '#2dd4bf' },
};

const GEM_PALETTE: Record<TileColor, ColorSpec> = {
  blue: { base: '#2563eb', deep: '#1e3a8a', border: '#93c5fd', motif: '#dbeafe', accent: '#60a5fa' },
  yellow: { base: '#eab308', deep: '#92400e', border: '#fef08a', motif: '#fef9c3', accent: '#fde047' },
  red: { base: '#dc2626', deep: '#7f1d1d', border: '#fca5a5', motif: '#fee2e2', accent: '#f87171' },
  black: { base: '#334155', deep: '#020617', border: '#94a3b8', motif: '#e2e8f0', accent: '#64748b' },
  teal: { base: '#0891b2', deep: '#164e63', border: '#a5f3fc', motif: '#cffafe', accent: '#22d3ee' },
};

function renderClassicMotif(color: TileColor, p: ColorSpec): React.ReactNode {
  switch (color) {
    case 'blue':
      return (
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
      );
    case 'yellow':
      return (
        <g transform="translate(20 20)">
          <circle r="11" fill="none" stroke={p.motif} strokeWidth="1.6" strokeDasharray="3.2 2.4" opacity="0.9" />
          <polygon
            points="0,-12 2.5,-4.5 10,-6 4.5,-1 11,4 3.5,4.5 4,12 0,6 -4,12 -3.5,4.5 -11,4 -4.5,-1 -10,-6 -2.5,-4.5"
            fill={p.motif}
            opacity="0.88"
          />
          <circle r="4.3" fill={p.deep} />
          <circle r="2.1" fill={p.motif} />
        </g>
      );
    case 'red':
      return (
        <g transform="translate(20 20)">
          <circle cx="0" cy="-7" r="4.6" fill={p.motif} opacity="0.88" />
          <circle cx="0" cy="7" r="4.6" fill={p.motif} opacity="0.88" />
          <circle cx="-7" cy="0" r="4.6" fill={p.motif} opacity="0.88" />
          <circle cx="7" cy="0" r="4.6" fill={p.motif} opacity="0.88" />
          <circle r="4.2" fill={p.deep} />
          <circle r="2" fill={p.border} />
        </g>
      );
    case 'black':
      return (
        <g transform="translate(20 20)">
          <rect x="-8.5" y="-8.5" width="17" height="17" fill="none" stroke={p.motif} strokeWidth="2.1" opacity="0.9" />
          <rect
            x="-8.5"
            y="-8.5"
            width="17"
            height="17"
            transform="rotate(45)"
            fill="none"
            stroke={p.motif}
            strokeWidth="2.1"
            opacity="0.9"
          />
          <rect x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)" fill={p.motif} opacity="0.85" />
        </g>
      );
    case 'teal':
      return (
        <g transform="translate(20 20)" stroke={p.motif} strokeLinecap="round" strokeWidth="2.1">
          <line x1="0" y1="-11.5" x2="0" y2="11.5" />
          <line x1="-11.5" y1="0" x2="11.5" y2="0" />
          <line x1="-8" y1="-8" x2="8" y2="8" />
          <line x1="8" y1="-8" x2="-8" y2="8" />
          <circle r="3.4" fill={p.deep} stroke={p.motif} strokeWidth="1.6" />
        </g>
      );
  }
}

function renderChocolatierMotif(color: TileColor, p: ColorSpec): React.ReactNode {
  switch (color) {
    case 'blue':
      // Blueberry ganache truffle swirl + pearl dots
      return (
        <g transform="translate(20 20)">
          <circle r="11.5" fill={p.deep} opacity="0.45" />
          <path
            d="M0,-9 C6,-9 9,-4 7,1 C5,6 -1,8 -5,5 C-9,2 -8,-4 -4,-6 C0,-8 4,-5 3,-1 C2,2 -1,3 -2,1"
            fill="none"
            stroke={p.motif}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="-9.5" cy="-9.5" r="1.5" fill={p.border} />
          <circle cx="9.5" cy="9.5" r="1.5" fill={p.border} />
        </g>
      );
    case 'yellow':
      // Caramel praline with diagonal drizzle & hazelnut core
      return (
        <g>
          <path d="M5 14 L14 5 M5 25 L25 5 M15 35 L35 15 M26 35 L35 26" stroke={p.motif} strokeWidth="1.8" opacity="0.55" strokeLinecap="round" />
          <circle cx="20" cy="20" r="6.8" fill={p.deep} stroke={p.border} strokeWidth="1.8" />
          <circle cx="18.2" cy="18.2" r="2.1" fill={p.motif} opacity="0.9" />
        </g>
      );
    case 'red':
      // Raspberry bonbon heart/truffle emblem
      return (
        <g transform="translate(20 20)">
          <path
            d="M0,10 C-1,8 -10,2 -10,-3.5 C-10,-7.5 -6.8,-10 -3.5,-10 C-1.4,-10 0,-8.5 0,-7 C0,-8.5 1.4,-10 3.5,-10 C6.8,-10 10,-7.5 10,-3.5 C10,2 1,8 0,10 Z"
            fill={p.motif}
            opacity="0.9"
          />
          <path d="M-4,-4 C-2,-6 0,-4 0,-2" fill="none" stroke={p.deep} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'black':
      // Dark espresso scored chocolate squares + gold leaf
      return (
        <g>
          <rect x="6" y="6" width="12.5" height="12.5" rx="2" fill={p.deep} stroke={p.border} strokeWidth="1.3" opacity="0.9" />
          <rect x="21.5" y="6" width="12.5" height="12.5" rx="2" fill={p.deep} stroke={p.border} strokeWidth="1.3" opacity="0.9" />
          <rect x="6" y="21.5" width="12.5" height="12.5" rx="2" fill={p.deep} stroke={p.border} strokeWidth="1.3" opacity="0.9" />
          <rect x="21.5" y="21.5" width="12.5" height="12.5" rx="2" fill={p.deep} stroke={p.border} strokeWidth="1.3" opacity="0.9" />
          <polygon points="20,14 22,18 26,20 22,22 20,26 18,22 14,20 18,18" fill="#fbbf24" />
        </g>
      );
    case 'teal':
      // Mint pistachio twin leaves
      return (
        <g transform="translate(20 20)">
          <path d="M0,10 C-9,6 -11,-4 -3,-10 C2,-6 3,3 0,10 Z" fill={p.motif} opacity="0.9" />
          <path d="M0,10 C9,6 11,-4 3,-10 C-2,-6 -3,3 0,10 Z" fill={p.border} opacity="0.88" />
          <line x1="0" y1="-6" x2="0" y2="10" stroke={p.deep} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
  }
}

function renderStainedGlassMotif(color: TileColor, p: ColorSpec): React.ReactNode {
  const lead = '#0f172a';
  switch (color) {
    case 'blue':
      // Lancet diamond panes
      return (
        <g>
          <polygon points="20,4 34,20 20,36 6,20" fill={p.accent} opacity="0.65" stroke={lead} strokeWidth="2.2" />
          <polygon points="20,10 28,20 20,30 12,20" fill={p.motif} opacity="0.82" stroke={lead} strokeWidth="1.8" />
          <line x1="20" y1="4" x2="20" y2="36" stroke={lead} strokeWidth="1.5" />
          <line x1="6" y1="20" x2="34" y2="20" stroke={lead} strokeWidth="1.5" />
        </g>
      );
    case 'yellow':
      // Sun-rose cathedral panes
      return (
        <g transform="translate(20 20)">
          <circle r="13.5" fill={p.accent} opacity="0.55" stroke={lead} strokeWidth="2.2" />
          <line x1="0" y1="-14" x2="0" y2="14" stroke={lead} strokeWidth="1.8" />
          <line x1="-14" y1="0" x2="14" y2="0" stroke={lead} strokeWidth="1.8" />
          <line x1="-10" y1="-10" x2="10" y2="10" stroke={lead} strokeWidth="1.6" />
          <line x1="10" y1="-10" x2="-10" y2="10" stroke={lead} strokeWidth="1.6" />
          <circle r="5.2" fill={p.motif} stroke={lead} strokeWidth="2" />
        </g>
      );
    case 'red':
      // Gothic pointed arch window
      return (
        <g>
          <path d="M9,34 L9,19 C9,11 20,5 20,5 C20,5 31,11 31,19 L31,34 Z" fill={p.accent} opacity="0.6" stroke={lead} strokeWidth="2.2" />
          <path d="M14,34 L14,20 C14,15 20,11 20,11 C20,11 26,15 26,20 L26,34 Z" fill={p.motif} opacity="0.78" stroke={lead} strokeWidth="1.8" />
          <line x1="9" y1="22" x2="31" y2="22" stroke={lead} strokeWidth="1.8" />
        </g>
      );
    case 'black':
      // Leaded quatrefoil square panes
      return (
        <g>
          <rect x="6" y="6" width="28" height="28" fill="none" stroke={lead} strokeWidth="2.2" />
          <line x1="6" y1="6" x2="34" y2="34" stroke={lead} strokeWidth="2" />
          <line x1="34" y1="6" x2="6" y2="34" stroke={lead} strokeWidth="2" />
          <rect x="13.5" y="13.5" width="13" height="13" fill={p.motif} opacity="0.85" stroke={lead} strokeWidth="2" />
        </g>
      );
    case 'teal':
      // Leaded chevron wave panes
      return (
        <g>
          <path d="M4,15 L12,9 L20,15 L28,9 L36,15" fill="none" stroke={lead} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M4,24 L12,18 L20,24 L28,18 L36,24" fill={p.motif} fillOpacity="0.45" stroke={lead} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M4,33 L12,27 L20,33 L28,27 L36,33" fill="none" stroke={lead} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="20" cy="18" r="3.4" fill={p.motif} stroke={lead} strokeWidth="1.8" />
        </g>
      );
  }
}

function renderPorcelainMotif(color: TileColor, p: ColorSpec): React.ReactNode {
  return (
    <g>
      <circle cx="7" cy="7" r="1.7" fill={p.motif} opacity="0.7" />
      <circle cx="33" cy="7" r="1.7" fill={p.motif} opacity="0.7" />
      <circle cx="7" cy="33" r="1.7" fill={p.motif} opacity="0.7" />
      <circle cx="33" cy="33" r="1.7" fill={p.motif} opacity="0.7" />
      {renderClassicMotif(color, { ...p, deep: '#fffdf8' })}
    </g>
  );
}

function renderGemstoneMotif(color: TileColor, p: ColorSpec): React.ReactNode {
  switch (color) {
    case 'blue':
      // Octagonal emerald-cut sapphire
      return (
        <g>
          <polygon points="12,5 28,5 35,12 35,28 28,35 12,35 5,28 5,12" fill={p.deep} opacity="0.45" stroke={p.border} strokeWidth="1.3" />
          <polygon points="15,11 25,11 29,15 29,25 25,29 15,29 11,25 11,15" fill={p.accent} stroke={p.motif} strokeWidth="1.4" />
          <line x1="12" y1="5" x2="15" y2="11" stroke={p.motif} strokeWidth="1" opacity="0.7" />
          <line x1="28" y1="5" x2="25" y2="11" stroke={p.motif} strokeWidth="1" opacity="0.7" />
          <line x1="35" y1="28" x2="29" y2="25" stroke={p.motif} strokeWidth="1" opacity="0.7" />
          <line x1="5" y1="28" x2="11" y2="25" stroke={p.motif} strokeWidth="1" opacity="0.7" />
          <path d="M15,14 L22,14 L15,21 Z" fill="#ffffff" opacity="0.5" />
        </g>
      );
    case 'yellow':
      // Cushion-cut citrine
      return (
        <g>
          <rect x="6" y="6" width="28" height="28" rx="8" fill={p.deep} opacity="0.35" stroke={p.border} strokeWidth="1.3" />
          <polygon points="20,9 31,20 20,31 9,20" fill={p.accent} stroke={p.motif} strokeWidth="1.5" />
          <polygon points="20,14 26,20 20,26 14,20" fill={p.motif} opacity="0.85" />
        </g>
      );
    case 'red':
      // Crown-cut ruby hexagon
      return (
        <g>
          <polygon points="20,5 33,12.5 33,27.5 20,35 7,27.5 7,12.5" fill={p.deep} opacity="0.45" stroke={p.border} strokeWidth="1.3" />
          <polygon points="20,11 27,15.5 27,24.5 20,29 13,24.5 13,15.5" fill={p.accent} stroke={p.motif} strokeWidth="1.4" />
          <line x1="20" y1="5" x2="20" y2="11" stroke={p.motif} strokeWidth="1.1" opacity="0.75" />
          <line x1="33" y1="12.5" x2="27" y2="15.5" stroke={p.motif} strokeWidth="1.1" opacity="0.75" />
          <line x1="7" y1="12.5" x2="13" y2="15.5" stroke={p.motif} strokeWidth="1.1" opacity="0.75" />
          <path d="M15,16 L22,14 L18,22 Z" fill="#ffffff" opacity="0.5" />
        </g>
      );
    case 'black':
      // Step-cut onyx diamond bevel
      return (
        <g>
          <polygon points="20,4 36,20 20,36 4,20" fill={p.deep} opacity="0.7" stroke={p.border} strokeWidth="1.5" />
          <polygon points="20,10 30,20 20,30 10,20" fill={p.accent} opacity="0.65" stroke={p.motif} strokeWidth="1.4" />
          <polygon points="20,15 25,20 20,25 15,20" fill={p.motif} opacity="0.9" />
        </g>
      );
    case 'teal':
      // Marquise-cut aquamarine
      return (
        <g>
          <path d="M20,4 C30,11 30,29 20,36 C10,29 10,11 20,4 Z" fill={p.deep} opacity="0.45" stroke={p.border} strokeWidth="1.4" />
          <path d="M20,10 C25.5,14.5 25.5,25.5 20,30 C14.5,25.5 14.5,14.5 20,10 Z" fill={p.accent} stroke={p.motif} strokeWidth="1.4" />
          <line x1="20" y1="4" x2="20" y2="36" stroke={p.motif} strokeWidth="1" opacity="0.55" />
          <path d="M17,14 L21,12 L19,21 Z" fill="#ffffff" opacity="0.55" />
        </g>
      );
  }
}

/** Handcrafted SVG ceramic / chocolatier / stained-glass / porcelain / jewel tile with colorblind-safe motifs. */
export const AzulejoTile: React.FC<AzulejoTileProps> = ({
  color,
  size = 'md',
  ghost = false,
  selected = false,
  dimmed = false,
  highlighted = false,
  animatePop = false,
  className = '',
  tileStyle: tileStyleOverride,
}) => {
  const { showPatternSymbols, motion, tileStyle: prefTileStyle } = usePreferences();
  const activeStyle = tileStyleOverride ?? prefTileStyle;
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
    const jokerBg =
      activeStyle === 'chocolatier'
        ? 'linear-gradient(135deg, #fffbeb 0%, #fde68a 45%, #d97706 100%)'
        : activeStyle === 'stained_glass'
          ? 'linear-gradient(135deg, #dbeafe 0%, #fef08a 35%, #fbcfe8 68%, #a7f3d0 100%)'
          : activeStyle === 'gemstone'
            ? 'linear-gradient(135deg, #ecfeff 0%, #f5d0fe 48%, #fef08a 100%)'
            : 'linear-gradient(135deg, #fffdf7 0%, #f3e8ff 34%, #fef3c7 66%, #dbeafe 100%)';

    return (
      <span
        aria-label={ghost ? `${label} (${locale === 'pt-BR' ? 'guia' : 'guide'})` : label}
        title={label}
        className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${popClass} ${
          ghost ? 'opacity-35 saturate-75' : dimmed ? 'opacity-40 scale-95' : 'opacity-100'
        } ${className}`}
        style={{
          background: jokerBg,
          boxShadow: ghost
            ? 'inset 0 0 0 1px rgba(251,191,36,0.45)'
            : 'inset 0 1.5px 2px rgba(255,255,255,0.95), inset 0 -2px 3px rgba(180,83,9,0.32), 0 2px 7px rgba(234,179,8,0.35)',
          border: `1.5px solid ${activeStyle === 'stained_glass' ? '#0f172a' : ghost ? 'rgba(251,191,36,0.45)' : '#f59e0b'}`,
        }}
      >
        <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
          {activeStyle === 'stained_glass' ? (
            <g>
              <rect x="2" y="2" width="18" height="18" fill="#3b82f6" opacity="0.45" stroke="#0f172a" strokeWidth="1.6" />
              <rect x="20" y="2" width="18" height="18" fill="#f43f5e" opacity="0.45" stroke="#0f172a" strokeWidth="1.6" />
              <rect x="2" y="20" width="18" height="18" fill="#06b6d4" opacity="0.45" stroke="#0f172a" strokeWidth="1.6" />
              <rect x="20" y="20" width="18" height="18" fill="#f59e0b" opacity="0.45" stroke="#0f172a" strokeWidth="1.6" />
              <polygon
                transform="translate(20 20)"
                points="0,-11 3,-3 11,0 3,3 0,11 -3,3 -11,0 -3,-3"
                fill="#fef08a"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            </g>
          ) : (
            <>
              {!ghost && <path d="M0 0 L40 0 L0 26 Z" fill="#ffffff" opacity="0.32" />}
              <rect x="3" y="3" width="34" height="34" rx="4" fill="none" stroke="#d97706" strokeWidth="1.1" opacity="0.55" />
              <circle cx="8" cy="8" r="2.1" fill="#1d4ed8" />
              <circle cx="32" cy="8" r="2.1" fill="#dc2626" />
              <circle cx="8" cy="32" r="2.1" fill="#0891b2" />
              <circle cx="32" cy="32" r="2.1" fill="#1e293b" />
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
            </>
          )}
        </svg>
      </span>
    );
  }

  const p =
    activeStyle === 'chocolatier'
      ? CHOCOLATIER_PALETTE[color]
      : activeStyle === 'stained_glass'
        ? GLASS_PALETTE[color]
        : activeStyle === 'porcelain'
          ? PORCELAIN_PALETTE[color]
          : activeStyle === 'gemstone'
            ? GEM_PALETTE[color]
            : PALETTE[color];

  const isPorcelain = activeStyle === 'porcelain';
  const isGlass = activeStyle === 'stained_glass';

  const background = isPorcelain
    ? 'linear-gradient(145deg, #ffffff 0%, #f8f5ee 65%, #e8e0d2 100%)'
    : isGlass
      ? `radial-gradient(circle at 35% 30%, ${p.accent} 0%, ${p.base} 52%, ${p.deep} 100%)`
      : `linear-gradient(145deg, ${p.base} 0%, ${p.deep} 100%)`;

  const borderStyle = isPorcelain
    ? `${size === 'xs' ? '2px' : '2.5px'} solid ${ghost ? 'rgba(255,255,255,0.28)' : p.border}`
    : isGlass
      ? `1.5px solid ${ghost ? 'rgba(255,255,255,0.2)' : '#0f172a'}`
      : `1.5px solid ${ghost ? 'rgba(255,255,255,0.2)' : p.border}`;

  const boxShadow = ghost
    ? 'inset 0 0 0 1px rgba(255,255,255,0.22)'
    : isPorcelain
      ? 'inset 0 1px 2px rgba(255,255,255,0.95), inset 0 -1.5px 2px rgba(0,0,0,0.16), 0 2px 5px rgba(0,0,0,0.3)'
      : isGlass
        ? `inset 0 0 0 1.5px ${p.border}, inset 0 2px 4px rgba(255,255,255,0.35), 0 2px 6px rgba(0,0,0,0.45)`
        : 'inset 0 1.5px 1.5px rgba(255,255,255,0.42), inset 0 -2px 3px rgba(0,0,0,0.4), 0 2px 6px rgba(0,0,0,0.38)';

  return (
    <span
      aria-label={ghost ? `${label} (${locale === 'pt-BR' ? 'guia' : 'guide'})` : label}
      title={label}
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-hidden transition-transform duration-150 ${SIZE_CLASSES[size]} ${ringClass} ${popClass} ${
        ghost ? 'opacity-26 saturate-75' : dimmed ? 'opacity-40 scale-95' : 'opacity-100'
      } ${className}`}
      style={{
        background,
        boxShadow,
        border: borderStyle,
      }}
    >
      <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
        {/* Glaze / specular highlight */}
        {!ghost && !isPorcelain && (
          <path d="M0 0 L40 0 L0 26 Z" fill="#ffffff" opacity={isGlass ? '0.2' : '0.14'} />
        )}
        {/* Delicate inner rim */}
        {!isGlass && (
          <rect
            x="3"
            y="3"
            width="34"
            height="34"
            rx="4"
            fill="none"
            stroke={p.motif}
            strokeWidth={isPorcelain ? '1.2' : '0.9'}
            opacity={isPorcelain ? '0.45' : '0.32'}
          />
        )}

        {showPatternSymbols && activeStyle === 'azulejo' && renderClassicMotif(color, p)}
        {showPatternSymbols && activeStyle === 'chocolatier' && renderChocolatierMotif(color, p)}
        {showPatternSymbols && activeStyle === 'stained_glass' && renderStainedGlassMotif(color, p)}
        {(showPatternSymbols || isPorcelain) && activeStyle === 'porcelain' && renderPorcelainMotif(color, p)}
        {showPatternSymbols && activeStyle === 'gemstone' && renderGemstoneMotif(color, p)}
      </svg>
    </span>
  );
};
