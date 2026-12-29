import React from 'react';

/** Panel for one How to Play picture. The drawing is decorative: `caption` says the same in words. */
export const RulesFigure: React.FC<{ caption?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  caption,
  className = '',
  children,
}) => (
  <figure
    className={`rounded-xl border px-2 py-3 my-2 ${className}`}
    style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
  >
    <div aria-hidden="true" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-3">
      {children}
    </div>
    {caption && (
      <figcaption className="mt-2 text-center text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
        {caption}
      </figcaption>
    )}
  </figure>
);

export const FigureArrow: React.FC = () => (
  <span className="text-lg font-bold leading-none" style={{ color: 'var(--accent-primary)' }}>
    →
  </span>
);

/** Small score badge such as "+3". */
export const PointsBadge: React.FC<{ children: React.ReactNode; negative?: boolean }> = ({ children, negative = false }) => (
  <span
    className="inline-block rounded-full px-2 py-0.5 text-xs font-extrabold leading-tight whitespace-nowrap"
    style={
      negative
        ? { background: '#be123c', color: '#ffffff' }
        : { background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }
    }
  >
    {children}
  </span>
);

/** A drawing with a short label under it. */
export const Labeled: React.FC<{ label: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  label,
  className = '',
  children,
}) => (
  <div className={`flex flex-col items-center gap-1 ${className}`}>
    <div className="flex items-center justify-center gap-0.5">{children}</div>
    <span className="text-[11px] font-semibold leading-tight text-center" style={{ color: 'var(--text-primary)' }}>
      {label}
    </span>
  </div>
);

/** Highlight around the pieces the player takes. */
export const Picked: React.FC<{ children: React.ReactNode; round?: boolean }> = ({ children, round = false }) => (
  <span
    className={`inline-flex ${round ? 'rounded-full' : 'rounded-md'}`}
    style={{ boxShadow: '0 0 0 2px var(--bg-surface-alt), 0 0 0 4px var(--accent-primary)' }}
  >
    {children}
  </span>
);

/** Round factory display holding four pieces in a 2×2 grid. */
export const FactoryDisc: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="surface-coaster inline-grid grid-cols-[auto_auto] place-content-center place-items-center gap-2 rounded-full w-24 h-24 shrink-0">
    {children}
  </span>
);
