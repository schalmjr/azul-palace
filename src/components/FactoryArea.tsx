import React, { useState } from 'react';
import type { DraftSource, GameState, TileColor } from '../types/game';
import { TILE_COLORS } from '../engine/constants';
import { TILE_LABELS, useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';

export interface SelectedDraft {
  source: DraftSource;
  color: TileColor;
  count: number;
}

interface FactoryAreaProps {
  state: GameState;
  interactive: boolean;
  selected: SelectedDraft | null;
  coachHighlight?: { source: DraftSource; color: TileColor } | null;
  onSelect: (draft: SelectedDraft | null) => void;
  compact?: boolean;
}

function sameSource(a: DraftSource, b: DraftSource): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'factory' && b.kind === 'factory') return a.index === b.index;
  return true;
}

export const FactoryArea: React.FC<FactoryAreaProps> = ({
  state,
  interactive,
  selected,
  coachHighlight,
  onSelect,
  compact = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [hovered, setHovered] = useState<{ source: DraftSource; color: TileColor } | null>(null);

  const handlePick = (source: DraftSource, color: TileColor, count: number) => {
    if (!interactive || count <= 0) return;
    if (selected && sameSource(selected.source, source) && selected.color === color) {
      onSelect(null);
    } else {
      onSelect({ source, color, count });
    }
  };

  // Group center tiles cleanly by color so players can count them at a glance
  const centerGroups = TILE_COLORS.map((color) => ({
    color,
    count: state.center.filter((t) => t === color).length,
  })).filter((g) => g.count > 0);

  return (
    <section aria-label={pt ? 'Fábricas e Centro da Mesa' : 'Factories and Center Table'} className="flex flex-col gap-3">
      {/* Header row with Bag & Box Lid counts */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-0.5">
        <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          {pt ? 'Fábricas de Azulejos' : 'Factory Displays'}
        </h2>
        <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span title={pt ? 'Azulejos restantes na sacola' : 'Tiles remaining in the bag'}>
            🎒 {pt ? 'Sacola' : 'Bag'}: <strong style={{ color: 'var(--text-primary)' }}>{state.bag.length}</strong>
          </span>
          <span title={pt ? 'Azulejos descartados na tampa da caixa' : 'Discarded tiles in the box lid'}>
            📦 {pt ? 'Tampa' : 'Lid'}: <strong style={{ color: 'var(--text-primary)' }}>{state.lid.length}</strong>
          </span>
        </div>
      </div>

      {/* Circular Factory Display Coasters */}
      <div
        className={`grid gap-2.5 sm:gap-3 ${
          state.factories.length <= 5
            ? 'grid-cols-3 sm:grid-cols-5'
            : state.factories.length <= 7
              ? 'grid-cols-4 sm:grid-cols-4 lg:grid-cols-4'
              : 'grid-cols-3 sm:grid-cols-5'
        }`}
      >
        {state.factories.map((tiles, idx) => {
          const source: DraftSource = { kind: 'factory', index: idx };
          const isEmpty = tiles.length === 0;
          const isSourceSelected = selected && sameSource(selected.source, source);
          const isCoachSource = coachHighlight && sameSource(coachHighlight.source, source);
          const activeHoverColor =
            hovered && sameSource(hovered.source, source) ? hovered.color : null;

          return (
            <div
              key={idx}
              className={`surface-coaster relative rounded-full aspect-square flex flex-col items-center justify-center p-2 sm:p-2.5 transition-all ${
                isEmpty ? 'opacity-35 scale-95' : 'shadow-md'
              } ${isSourceSelected ? 'ring-2 ring-amber-400' : ''} ${
                isCoachSource && !selected ? 'animate-pulse-ring ring-2 ring-amber-400/80' : ''
              }`}
              aria-label={`${pt ? 'Fábrica' : 'Factory'} ${idx + 1}`}
            >
              <span
                className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold px-1.5 py-0.2 rounded-full"
                style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}
              >
                {idx + 1}
              </span>

              {isEmpty ? (
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Vazia' : 'Empty'}
                </span>
              ) : (
                <div className="grid grid-cols-2 gap-1 sm:gap-1.5">
                  {tiles.map((color, tIdx) => {
                    const colorCount = tiles.filter((t) => t === color).length;
                    const isPicked = Boolean(isSourceSelected && selected?.color === color);
                    const isHoveredColor = activeHoverColor === color;
                    const isDimmed =
                      (isSourceSelected && selected?.color !== color) ||
                      (activeHoverColor !== null && activeHoverColor !== color);
                    const isCoachTile = Boolean(isCoachSource && coachHighlight?.color === color && !selected);

                    return (
                      <button
                        key={tIdx}
                        type="button"
                        disabled={!interactive}
                        draggable={interactive}
                        onDragStart={(e) => {
                          if (!interactive) return;
                          onSelect({ source, color, count: colorCount });
                          e.dataTransfer.setData('text/plain', JSON.stringify({ source, color, count: colorCount }));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={() => handlePick(source, color, colorCount)}
                        onMouseEnter={() => interactive && setHovered({ source, color })}
                        onMouseLeave={() => setHovered(null)}
                        aria-label={`${pt ? 'Pegar' : 'Take'} ${colorCount} ${TILE_LABELS[locale][color]} (${pt ? 'Fábrica' : 'Factory'} ${idx + 1})`}
                        className="p-0 bg-transparent border-0 rounded-lg focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer disabled:cursor-default"
                      >
                        <AzulejoTile
                          color={color}
                          size={compact ? 'sm' : 'md'}
                          selected={isPicked || isHoveredColor}
                          dimmed={isDimmed}
                          highlighted={isCoachTile}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Center of Table Tray */}
      <div
        className={`surface-card rounded-2xl p-3 sm:p-3.5 transition-all ${
          selected?.source.kind === 'center' ? 'ring-2 ring-amber-400' : ''
        } ${coachHighlight?.source.kind === 'center' && !selected ? 'animate-pulse-ring ring-2 ring-amber-400/80' : ''}`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              {pt ? 'Centro da Mesa' : 'Center of Table'}
            </span>
            {state.centerHasFirstMarker && (
              <span
                className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                style={{ background: 'rgba(234, 179, 8, 0.16)', color: 'var(--accent-primary)' }}
              >
                {pt ? '1º a pegar leva marcador (-1)' : 'First draft takes 1-marker (-1)'}
              </span>
            )}
          </div>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {state.center.length} {pt ? 'azulejos' : 'tiles'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-h-[3rem]">
          {state.centerHasFirstMarker && (
            <div className="flex items-center gap-1 pr-2 border-r" style={{ borderColor: 'var(--border-subtle)' }}>
              <AzulejoTile color="first" size={compact ? 'sm' : 'md'} />
            </div>
          )}

          {centerGroups.length === 0 ? (
            <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
              {pt
                ? 'As sobras das Fábricas aparecem aqui.'
                : 'Leftover tiles from Factory Displays spill here.'}
            </span>
          ) : (
            centerGroups.map(({ color, count }) => {
              const source: DraftSource = { kind: 'center' };
              const isPicked = selected?.source.kind === 'center' && selected.color === color;
              const isCoachTile = coachHighlight?.source.kind === 'center' && coachHighlight.color === color && !selected;
              const isHoveredColor = hovered?.source.kind === 'center' && hovered.color === color;

              return (
                <button
                  key={color}
                  type="button"
                  disabled={!interactive}
                  draggable={interactive}
                  onDragStart={(e) => {
                    if (!interactive) return;
                    onSelect({ source, color, count });
                    e.dataTransfer.setData('text/plain', JSON.stringify({ source, color, count }));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() => handlePick(source, color, count)}
                  onMouseEnter={() => interactive && setHovered({ source, color })}
                  onMouseLeave={() => setHovered(null)}
                  aria-label={`${pt ? 'Pegar' : 'Take'} ${count} ${TILE_LABELS[locale][color]} (${pt ? 'Centro' : 'Center'})`}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-xl border transition-all cursor-pointer disabled:cursor-default ${
                    isPicked
                      ? 'border-amber-400 bg-amber-500/15 scale-103'
                      : isCoachTile
                        ? 'border-amber-400/80 bg-amber-500/10'
                        : 'border-transparent hover:bg-white/6'
                  }`}
                >
                  <div className="flex items-center -space-x-2">
                    {Array.from({ length: Math.min(count, 5) }, (_, i) => (
                      <AzulejoTile
                        key={i}
                        color={color}
                        size={compact ? 'sm' : 'md'}
                        selected={isPicked || isHoveredColor}
                        highlighted={isCoachTile}
                      />
                    ))}
                  </div>
                  <span
                    className="ml-1.5 text-xs font-bold px-1.5 py-0.5 rounded-md"
                    style={{ background: 'var(--bg-slot)', color: 'var(--text-primary)' }}
                  >
                    ×{count}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
