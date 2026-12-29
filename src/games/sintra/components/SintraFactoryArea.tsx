import React from 'react';
import { useLocale } from '../../../i18n';
import { SINTRA_COLORS } from '../strips';
import type { SintraColor, SintraGameState, SintraMove } from '../types';
import { SINTRA_COLOR_VISUALS, SintraPaneTile, SintraStartPlayerToken } from './SintraPaneTile';

export interface SintraSelectedDraft {
  source: 'factory' | 'center';
  factoryIndex?: number;
  color: SintraColor;
  count: number;
}

interface SintraFactoryAreaProps {
  state: SintraGameState;
  interactive: boolean;
  selected: SintraSelectedDraft | null;
  coachMove: SintraMove | null;
  onSelect: (draft: SintraSelectedDraft | null) => void;
  compact?: boolean;
}

function groupByColor(tiles: readonly SintraColor[]): Array<{ color: SintraColor; count: number }> {
  const counts = new Map<SintraColor, number>();
  for (const t of tiles) counts.set(t, (counts.get(t) ?? 0) + 1);
  return SINTRA_COLORS.filter((c) => (counts.get(c) ?? 0) > 0).map((color) => ({
    color,
    count: counts.get(color)!,
  }));
}

export const SintraFactoryArea: React.FC<SintraFactoryAreaProps> = ({
  state,
  interactive,
  selected,
  coachMove,
  onSelect,
  compact = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const coachDraft = coachMove && coachMove.kind === 'draft' ? coachMove : null;

  const isSelected = (source: 'factory' | 'center', color: SintraColor, factoryIndex?: number) =>
    selected !== null &&
    selected.source === source &&
    selected.color === color &&
    (source === 'center' || selected.factoryIndex === factoryIndex);

  const isCoachTarget = (source: 'factory' | 'center', color: SintraColor, factoryIndex?: number) =>
    coachDraft !== null &&
    coachDraft.source === source &&
    coachDraft.color === color &&
    (source === 'center' || coachDraft.factoryIndex === factoryIndex);

  const handleToggle = (source: 'factory' | 'center', color: SintraColor, count: number, factoryIndex?: number) => {
    if (!interactive) return;
    if (isSelected(source, color, factoryIndex)) {
      onSelect(null);
    } else {
      onSelect({ source, factoryIndex, color, count });
    }
  };

  const centerGroups = groupByColor(state.center);

  return (
    <section
      aria-label={pt ? 'Fábricas e Centro da Mesa' : 'Factories and Center of Table'}
      className={`surface-card rounded-2xl border ${compact ? 'p-2.5 space-y-2.5' : 'p-3.5 space-y-3'}`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          🏭 {pt ? 'Fábricas de Vidro' : 'Glass Factories'}
        </h2>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="text-[11px] font-semibold px-2 py-0.5 rounded-lg border cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            ✕ {pt ? 'Cancelar seleção' : 'Clear selection'}
          </button>
        )}
      </div>

      {/* Factories Grid */}
      <div
        className={`grid gap-2 ${
          state.factories.length <= 5
            ? 'grid-cols-3 sm:grid-cols-5'
            : state.factories.length <= 7
              ? 'grid-cols-4 sm:grid-cols-4'
              : 'grid-cols-3 sm:grid-cols-5'
        }`}
      >
        {state.factories.map((tiles, fIdx) => {
          const groups = groupByColor(tiles);
          const isEmpty = tiles.length === 0;
          return (
            <div
              key={fIdx}
              className={`rounded-2xl border p-2 flex flex-col items-center justify-center min-h-[76px] transition-opacity ${
                isEmpty ? 'opacity-35' : ''
              }`}
              style={{
                background: 'var(--bg-slot)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <span className="text-[9px] font-bold uppercase mb-1 opacity-60" style={{ color: 'var(--text-muted)' }}>
                F{fIdx + 1}
              </span>
              {isEmpty ? (
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  —
                </span>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1">
                  {groups.map(({ color, count }) => {
                    const sel = isSelected('factory', color, fIdx);
                    const coach = isCoachTarget('factory', color, fIdx);
                    const labelColor = pt ? SINTRA_COLOR_VISUALS[color].pt : SINTRA_COLOR_VISUALS[color].en;
                    return (
                      <button
                        key={color}
                        type="button"
                        disabled={!interactive}
                        onClick={() => handleToggle('factory', color, count, fIdx)}
                        aria-pressed={sel}
                        aria-label={`${pt ? 'Pegar' : 'Draft'} ${count} ${labelColor} ${pt ? 'da Fábrica' : 'from Factory'} ${fIdx + 1}`}
                        className={`relative rounded-lg p-0.5 transition-transform ${
                          interactive ? 'cursor-pointer hover:scale-105 active:scale-95' : 'cursor-default'
                        }`}
                      >
                        <SintraPaneTile
                          color={color}
                          size={compact ? 'xs' : 'sm'}
                          selected={sel}
                          highlight={coach && !sel}
                        />
                        {count > 1 && (
                          <span
                            className="absolute -top-1 -right-1 text-[10px] font-extrabold rounded-full w-4 h-4 flex items-center justify-center shadow ring-1 ring-black/60"
                            style={{ background: '#0f172a', color: '#fde68a' }}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Center of the Table */}
      <div
        className="rounded-xl border p-2.5 flex flex-wrap items-center gap-2 min-h-[54px]"
        style={{
          background: 'var(--bg-surface-alt)',
          borderColor: state.center.length > 0 ? 'var(--border-strong)' : 'var(--border-subtle)',
        }}
      >
        <span className="text-[10px] font-bold uppercase tracking-wider mr-1" style={{ color: 'var(--text-muted)' }}>
          {pt ? 'Centro' : 'Center'}
        </span>

        {state.centerHasFirstPlayerToken && <SintraStartPlayerToken size={compact ? 'xs' : 'sm'} />}

        {centerGroups.length === 0 ? (
          <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Vazio' : 'Empty'}
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {centerGroups.map(({ color, count }) => {
              const sel = isSelected('center', color);
              const coach = isCoachTarget('center', color);
              const labelColor = pt ? SINTRA_COLOR_VISUALS[color].pt : SINTRA_COLOR_VISUALS[color].en;
              return (
                <button
                  key={color}
                  type="button"
                  disabled={!interactive}
                  onClick={() => handleToggle('center', color, count)}
                  aria-pressed={sel}
                  aria-label={`${pt ? 'Pegar' : 'Draft'} ${count} ${labelColor} ${pt ? 'do Centro' : 'from Center'}`}
                  className={`relative flex items-center gap-1 rounded-xl px-1.5 py-1 border transition-transform ${
                    interactive ? 'cursor-pointer hover:scale-105 active:scale-95' : 'cursor-default'
                  }`}
                  style={{
                    background: sel ? 'var(--bg-surface)' : 'var(--bg-slot)',
                    borderColor: sel ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <SintraPaneTile
                    color={color}
                    size={compact ? 'xs' : 'sm'}
                    selected={sel}
                    highlight={coach && !sel}
                  />
                  <span className="text-xs font-extrabold pr-0.5" style={{ color: 'var(--text-primary)' }}>
                    ×{count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
