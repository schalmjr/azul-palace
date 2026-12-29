import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DraftSource, GameState, SpecialFactory, Tile, TileColor } from '../types/game';
import { ALL_TILES, TILE_COLORS } from '../engine/constants';
import { getDistinctTiles } from '../engine/rules';
import { describeSpecialFactory, TILE_LABELS, useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import { spots } from './TileFlights';

export interface SelectedDraft {
  source: DraftSource;
  color: Tile;
  withJokers?: boolean;
  count: number;
  jokerCount?: number;
}

interface FactoryAreaProps {
  state: GameState;
  interactive: boolean;
  interactiveSplit?: boolean;
  selected: SelectedDraft | null;
  coachHighlight?: { source: DraftSource; color: Tile; withJokers?: boolean } | null;
  onSelect: (draft: SelectedDraft | null) => void;
  onApplySplit?: (assignment: Partial<Record<Tile, 'left' | 'right'>>) => void;
  compact?: boolean;
}

const MAGNET_DOT: Record<TileColor, string> = {
  blue: '#2563eb',
  yellow: '#eab308',
  red: '#dc2626',
  black: '#1e293b',
  teal: '#06b6d4',
};

function sameSource(a: DraftSource, b: DraftSource): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'factory' && b.kind === 'factory') return a.index === b.index;
  return true;
}

const DISPLAY_GAP = 8;
const LABEL_SPACE = 12; // Room for number pill on top and optional Special Factory badge on bottom
const MAX_DIAMETER = { compact: 160, wide: 116 };

/** The column count that makes `count` round displays as large as possible in the given space. */
function fitDisplays(
  count: number,
  width: number,
  height: number,
  maxDiameter: number
): { columns: number; diameter: number } {
  let best = { columns: 5, diameter: 0 };
  for (const columns of [5, 4, 3]) {
    const rows = Math.ceil(count / columns);
    const diameter = Math.floor(
      Math.min(
        maxDiameter,
        (width - (columns - 1) * DISPLAY_GAP) / columns,
        (height - LABEL_SPACE - (rows - 1) * DISPLAY_GAP) / rows
      )
    );
    if (diameter > best.diameter) best = { columns, diameter };
  }
  return best;
}

function renderSpecialBadge(spec: SpecialFactory, compact: boolean, pt: boolean): React.ReactNode {
  switch (spec.kind) {
    case 'extra_tile':
      return <span>+1</span>;
    case 'magnet':
      return (
        <span className="inline-flex items-center gap-0.5">
          <span>🧲</span>
          <span
            className="inline-block w-2 h-2 rounded-full border border-white/80"
            style={{ background: MAGNET_DOT[spec.color] }}
          />
        </span>
      );
    case 'keep':
      return <span>{compact ? '📌' : pt ? '📌 Fica' : '📌 Keep'}</span>;
    case 'split':
      return <span>{compact ? '⇄' : pt ? '⇄ Div.' : '⇄ Split'}</span>;
    case 'floor_shield':
      return <span>🛡0</span>;
  }
}

export const FactoryArea: React.FC<FactoryAreaProps> = ({
  state,
  interactive,
  interactiveSplit = false,
  selected,
  coachHighlight,
  onSelect,
  onApplySplit,
  compact = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [hovered, setHovered] = useState<{ source: DraftSource; color: Tile } | null>(null);
  const [splitChoices, setSplitChoices] = useState<Partial<Record<Tile, 'left' | 'right'>>>({});

  const pendingSplit = state.phase === 'factory_split' ? state.pendingFactorySplit ?? null : null;
  const splitDistinct = pendingSplit ? getDistinctTiles(pendingSplit.remaining) : [];

  useEffect(() => {
    if (!pendingSplit) {
      setSplitChoices({});
      return;
    }
    const init: Partial<Record<Tile, 'left' | 'right'>> = {};
    for (const tile of getDistinctTiles(pendingSplit.remaining)) {
      init[tile] = 'left';
    }
    setSplitChoices(init);
  }, [pendingSplit?.factoryIndex, state.actionCounter]);

  // Phones fit the displays to the free height too; wider screens can scroll
  const fitRef = useRef<HTMLDivElement>(null);
  const displayCount = state.factories.length;
  const [fit, setFit] = useState({ columns: 5, diameter: 0 });
  useLayoutEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const measure = () => {
      const next = compact
        ? fitDisplays(displayCount, el.clientWidth, el.clientHeight, MAX_DIAMETER.compact)
        : fitDisplays(displayCount, el.clientWidth, Infinity, MAX_DIAMETER.wide);
      setFit((prev) => (prev.columns === next.columns && prev.diameter === next.diameter ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [compact, displayCount]);

  const getPool = (source: DraftSource): Tile[] =>
    source.kind === 'factory' ? state.factories[source.index] ?? [] : state.center;

  const handlePick = (source: DraftSource, clicked: Tile) => {
    if (!interactive) return;
    const pool = getPool(source);
    const clickedCount = pool.filter((t) => t === clicked).length;
    if (clickedCount <= 0) return;
    const jokersHere = pool.filter((t) => t === 'joker').length;

    if (selected && sameSource(selected.source, source)) {
      // Two-way Joker pairing: tap Joker while a regular color is selected (toggles +Joker)
      if (selected.color !== 'joker' && clicked === 'joker') {
        const regCount = pool.filter((t) => t === selected.color).length;
        if (selected.withJokers) {
          onSelect({ source, color: selected.color, count: regCount });
        } else {
          onSelect({
            source,
            color: selected.color,
            withJokers: true,
            count: regCount + jokersHere,
            jokerCount: jokersHere,
          });
        }
        return;
      }
      // Two-way Joker pairing: tap regular color while Joker-only is selected (pairs color + Joker)
      if (selected.color === 'joker' && clicked !== 'joker') {
        onSelect({
          source,
          color: clicked,
          withJokers: true,
          count: clickedCount + jokersHere,
          jokerCount: jokersHere,
        });
        return;
      }
      // Clicking the already-selected color toggles selection off
      if (selected.color === clicked) {
        onSelect(null);
        return;
      }
    }

    if (clicked === 'joker') {
      onSelect({ source, color: 'joker', count: jokersHere, jokerCount: jokersHere });
    } else {
      onSelect({ source, color: clicked, count: clickedCount });
    }
  };

  // Group center tiles cleanly by tile type (including Joker when present)
  const centerGroups = ALL_TILES.map((color) => ({
    color,
    count: state.center.filter((t) => t === color).length,
  })).filter((g) => g.count > 0);

  return (
    <section
      aria-label={pt ? 'Fábricas e Centro da Mesa' : 'Factories and Center Table'}
      className={`flex flex-col ${compact ? 'phone-stack flex-1' : 'gap-3'}`}
    >
      {/* Header row with Bag & Box Lid counts (phones show them in the top bar) */}
      <div className={compact ? 'hidden' : 'flex items-center justify-between gap-2 flex-wrap px-0.5'}>
        <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          {pt ? 'Fábricas de Azulejos' : 'Factory Displays'}
        </h2>
        <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span data-spot={compact ? undefined : spots.bag} title={pt ? 'Azulejos restantes na sacola' : 'Tiles remaining in the bag'}>
            🎒 {pt ? 'Sacola' : 'Bag'}: <strong style={{ color: 'var(--text-primary)' }}>{state.bag.length}</strong>
          </span>
          <span title={pt ? 'Azulejos descartados na tampa da caixa' : 'Discarded tiles in the box lid'}>
            📦 {pt ? 'Tampa' : 'Lid'}: <strong style={{ color: 'var(--text-primary)' }}>{state.lid.length}</strong>
          </span>
        </div>
      </div>

      {/* Circular Factory Display Coasters */}
      <div
        ref={fitRef}
        className={`factory-fit ${compact ? 'factory-fit-compact' : ''}`}
        data-factories={displayCount}
      >
        <div
          className="factory-fit-grid"
          style={
            {
              '--d': `${fit.diameter}px`,
              width: fit.columns * fit.diameter + (fit.columns - 1) * DISPLAY_GAP,
            } as React.CSSProperties
          }
        >
          {state.factories.map((tiles, idx) => {
            const source: DraftSource = { kind: 'factory', index: idx };
            const special = state.factorySpecials?.[idx] ?? null;
            const specialMeta = special ? describeSpecialFactory(special, locale) : null;
            const isEmpty = tiles.length === 0;
            const isSourceSelected = selected && sameSource(selected.source, source);
            const isCoachSource = coachHighlight && sameSource(coachHighlight.source, source);
            const isSplitLeft = pendingSplit?.leftIndex === idx;
            const isSplitRight = pendingSplit?.rightIndex === idx;
            const activeHoverColor =
              hovered && sameSource(hovered.source, source) ? hovered.color : null;
            const tileGridCount = tiles.length >= 7 ? '7' : tiles.length > 4 ? '5' : '4';

            return (
              <div
                key={idx}
                title={specialMeta ? `${specialMeta.title}: ${specialMeta.detail}` : undefined}
                className={`surface-coaster relative rounded-full aspect-square flex flex-col items-center justify-center transition-[opacity,scale,box-shadow] ${
                  special ? 'surface-coaster-special' : ''
                } ${isEmpty && !isSplitLeft && !isSplitRight ? 'opacity-35 scale-95' : 'shadow-md'} ${
                  isSourceSelected ? 'ring-2 ring-amber-400' : ''
                } ${isSplitLeft || isSplitRight ? 'ring-2 ring-sky-400 animate-pulse-ring' : ''} ${
                  isCoachSource && !selected ? 'animate-pulse-ring ring-2 ring-amber-400/80' : ''
                }`}
                aria-label={`${pt ? 'Fábrica' : 'Factory'} ${idx + 1}${specialMeta ? ` (${specialMeta.title})` : ''}`}
              >
                <span
                  className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap"
                  style={{
                    background: isSplitLeft || isSplitRight ? '#0284c7' : 'var(--bg-surface)',
                    color: isSplitLeft || isSplitRight ? '#ffffff' : 'var(--text-muted)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {isSplitLeft ? `← ${idx + 1}` : isSplitRight ? `${idx + 1} →` : idx + 1}
                </span>

                {special && specialMeta && (
                  <span
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow z-10"
                    style={{
                      background:
                        special.kind === 'floor_shield'
                          ? '#059669'
                          : special.kind === 'extra_tile'
                            ? '#d97706'
                            : 'var(--bg-surface)',
                      color:
                        special.kind === 'floor_shield' || special.kind === 'extra_tile'
                          ? '#ffffff'
                          : 'var(--accent-primary)',
                      border: '1px solid var(--accent-primary)',
                    }}
                    title={`${specialMeta.title}: ${specialMeta.detail}`}
                  >
                    {renderSpecialBadge(special, compact, pt)}
                  </span>
                )}

                {isEmpty ? (
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Vazia' : 'Empty'}
                  </span>
                ) : (
                  <div className="factory-fit-tiles" data-count={tileGridCount}>
                    {tiles.map((color, tIdx) => {
                      const colorCount = tiles.filter((t) => t === color).length;
                      const isPicked = Boolean(
                        isSourceSelected &&
                          (selected?.color === color || (selected?.withJokers && color === 'joker'))
                      );
                      const isPairableJoker = Boolean(
                        isSourceSelected &&
                          selected?.color !== 'joker' &&
                          !selected?.withJokers &&
                          color === 'joker'
                      );
                      const isPairableColor = Boolean(
                        isSourceSelected && selected?.color === 'joker' && color !== 'joker'
                      );
                      const isHoveredColor = activeHoverColor === color;
                      const isDimmed =
                        (isSourceSelected && !isPicked && !isPairableJoker && !isPairableColor) ||
                        (!isSourceSelected && activeHoverColor !== null && activeHoverColor !== color);
                      const isCoachTile = Boolean(
                        isCoachSource &&
                          !selected &&
                          (coachHighlight?.color === color || (coachHighlight?.withJokers && color === 'joker'))
                      );

                      return (
                        <button
                          key={tIdx}
                          type="button"
                          data-spot={spots.factoryTile(idx, tIdx)}
                          disabled={!interactive}
                          draggable={interactive}
                          onDragStart={(e) => {
                            if (!interactive) return;
                            const nextDraft: SelectedDraft =
                              isPicked && selected
                                ? selected
                                : {
                                    source,
                                    color,
                                    count: colorCount,
                                    ...(color === 'joker' && { jokerCount: colorCount }),
                                  };
                            onSelect(nextDraft);
                            e.dataTransfer.setData('text/plain', JSON.stringify(nextDraft));
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onClick={() => handlePick(source, color)}
                          onMouseEnter={() => interactive && setHovered({ source, color })}
                          onMouseLeave={() => setHovered(null)}
                          title={
                            isPairableJoker
                              ? pt
                                ? 'Toque para somar Coringa(s) à seleção'
                                : 'Tap to also take Joker(s)'
                              : isPairableColor
                                ? pt
                                  ? `Toque para combinar ${TILE_LABELS[locale][color]} + Coringa`
                                  : `Tap to pair ${TILE_LABELS[locale][color]} + Joker`
                                : undefined
                          }
                          aria-label={`${pt ? 'Pegar' : 'Take'} ${colorCount} ${TILE_LABELS[locale][color]} (${pt ? 'Fábrica' : 'Factory'} ${idx + 1})`}
                          className={`p-0 bg-transparent border-0 rounded-lg focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer disabled:cursor-default ${
                            isPairableJoker ? 'ring-1 ring-amber-300/80' : ''
                          }`}
                        >
                          <AzulejoTile
                            color={color}
                            size="fill"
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
      </div>

      {/* Inline Special Factory 4 (Split to Neighbors) Chooser */}
      {pendingSplit && interactiveSplit && onApplySplit && (
        <div
          className="surface-card rounded-2xl p-2.5 sm:p-3 border space-y-2"
          style={{ borderColor: 'var(--accent-primary)', background: 'rgba(14, 165, 233, 0.12)' }}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            <span>
              ⇄{' '}
              {pt
                ? `Dividir sobras da Fábrica ${pendingSplit.factoryIndex + 1}`
                : `Split Factory ${pendingSplit.factoryIndex + 1} leftovers`}
            </span>
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              {pt
                ? `F${pendingSplit.leftIndex + 1} ← / → F${pendingSplit.rightIndex + 1}`
                : `F${pendingSplit.leftIndex + 1} ← / → F${pendingSplit.rightIndex + 1}`}
            </span>
          </div>

          {splitDistinct.length === 1 ? (
            (() => {
              const onlyTile = splitDistinct[0];
              const qty = pendingSplit.remaining.length;
              return (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <AzulejoTile color={onlyTile} size="xs" />
                    <span>
                      ×{qty} {TILE_LABELS[locale][onlyTile]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onApplySplit({ [onlyTile]: 'left' })}
                      className="min-h-8 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      ← {pt ? 'Fábrica' : 'Factory'} {pendingSplit.leftIndex + 1}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplySplit({ [onlyTile]: 'right' })}
                      className="min-h-8 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      {pt ? 'Fábrica' : 'Factory'} {pendingSplit.rightIndex + 1} →
                    </button>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="space-y-1.5">
              {splitDistinct.map((tile) => {
                const qty = pendingSplit.remaining.filter((t) => t === tile).length;
                const dir = splitChoices[tile] ?? 'left';
                return (
                  <div key={tile} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AzulejoTile color={tile} size="xs" />
                      <span>
                        ×{qty} {TILE_LABELS[locale][tile]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={dir === 'left'}
                        onClick={() => setSplitChoices((prev) => ({ ...prev, [tile]: 'left' }))}
                        className={`min-h-7 px-2.5 py-0.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          dir === 'left' ? 'ring-2 ring-amber-400' : 'opacity-65'
                        }`}
                        style={{
                          background: dir === 'left' ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                          borderColor: dir === 'left' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        ← F{pendingSplit.leftIndex + 1}
                      </button>
                      <button
                        type="button"
                        aria-pressed={dir === 'right'}
                        onClick={() => setSplitChoices((prev) => ({ ...prev, [tile]: 'right' }))}
                        className={`min-h-7 px-2.5 py-0.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          dir === 'right' ? 'ring-2 ring-amber-400' : 'opacity-65'
                        }`}
                        style={{
                          background: dir === 'right' ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                          borderColor: dir === 'right' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        F{pendingSplit.rightIndex + 1} →
                      </button>
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const normalized: Partial<Record<Tile, 'left' | 'right'>> = {};
                    for (const t of splitDistinct) normalized[t] = splitChoices[t] ?? 'left';
                    onApplySplit(normalized);
                  }}
                  className="min-h-8 px-3.5 py-1 rounded-xl text-xs font-bold cursor-pointer shadow"
                  style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                >
                  {pt ? 'Confirmar Divisão' : 'Confirm Split'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Center of Table Tray */}
      <div
        className={`surface-card rounded-2xl transition-all ${compact ? 'px-2 py-1' : 'p-3 sm:p-3.5'} ${
          selected?.source.kind === 'center' ? 'ring-2 ring-amber-400' : ''
        } ${coachHighlight?.source.kind === 'center' && !selected ? 'animate-pulse-ring ring-2 ring-amber-400/80' : ''}`}
      >
        <div className={compact ? 'hidden' : 'flex items-center justify-between gap-2 mb-2'}>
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

        <div className={`flex items-center ${compact ? 'center-tray gap-1' : 'flex-wrap gap-2 min-h-[3rem]'}`}>
          {state.centerHasFirstMarker && (
            <div
              className={`flex items-center border-r ${compact ? 'pr-1.5' : 'pr-2'}`}
              style={{ borderColor: 'var(--border-subtle)' }}
              title={pt ? '1º a pegar do Centro leva o marcador (-1)' : 'First to draft from the Center takes the marker (-1)'}
            >
              <span data-spot={spots.center('first')} className="inline-flex">
                <AzulejoTile color="first" size={compact ? 'sm' : 'md'} />
              </span>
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
              const isPicked = Boolean(
                selected?.source.kind === 'center' &&
                  (selected.color === color || (selected.withJokers && color === 'joker'))
              );
              const isPairableJoker = Boolean(
                selected?.source.kind === 'center' &&
                  selected.color !== 'joker' &&
                  !selected.withJokers &&
                  color === 'joker'
              );
              const isPairableColor = Boolean(
                selected?.source.kind === 'center' && selected.color === 'joker' && color !== 'joker'
              );
              const isCoachTile = Boolean(
                coachHighlight?.source.kind === 'center' &&
                  !selected &&
                  (coachHighlight.color === color || (coachHighlight.withJokers && color === 'joker'))
              );
              const isHoveredColor = hovered?.source.kind === 'center' && hovered.color === color;

              return (
                <button
                  key={color}
                  type="button"
                  disabled={!interactive}
                  draggable={interactive}
                  onDragStart={(e) => {
                    if (!interactive) return;
                    const nextDraft: SelectedDraft =
                      isPicked && selected
                        ? selected
                        : {
                            source,
                            color,
                            count,
                            ...(color === 'joker' && { jokerCount: count }),
                          };
                    onSelect(nextDraft);
                    e.dataTransfer.setData('text/plain', JSON.stringify(nextDraft));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={() => handlePick(source, color)}
                  onMouseEnter={() => interactive && setHovered({ source, color })}
                  onMouseLeave={() => setHovered(null)}
                  title={
                    isPairableJoker
                      ? pt
                        ? 'Toque para somar Coringa(s) à seleção'
                        : 'Tap to also take Joker(s)'
                      : isPairableColor
                        ? pt
                          ? `Toque para combinar ${TILE_LABELS[locale][color]} + Coringa`
                          : `Tap to pair ${TILE_LABELS[locale][color]} + Joker`
                        : undefined
                  }
                  aria-label={`${pt ? 'Pegar' : 'Take'} ${count} ${TILE_LABELS[locale][color]} (${pt ? 'Centro' : 'Center'})`}
                  className={`flex items-center rounded-xl border transition-all cursor-pointer disabled:cursor-default ${
                    compact ? 'flex-1 min-w-0 justify-center gap-1 self-stretch max-w-20' : 'gap-1 px-2 py-1.5'
                  } ${
                    isPicked
                      ? 'border-amber-400 bg-amber-500/15 scale-103'
                      : isPairableJoker || isPairableColor
                        ? 'border-amber-300/70 bg-amber-500/8'
                        : isCoachTile
                          ? 'border-amber-400/80 bg-amber-500/10'
                          : 'border-transparent hover:bg-white/6'
                  }`}
                >
                  <div data-spot={spots.center(color)} className="flex items-center -space-x-2">
                    {Array.from({ length: compact ? 1 : Math.min(count, 5) }, (_, i) => (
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
                    className={`text-xs font-bold rounded-md ${compact ? '' : 'ml-1.5 px-1.5 py-0.5'}`}
                    style={{ background: compact ? undefined : 'var(--bg-slot)', color: 'var(--text-primary)' }}
                  >
                    ×{count}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Shared Double-Score Markers Supply Strip */}
      {state.expansions?.doubleScoreMarkers && (
        <div
          className={`surface-card rounded-xl flex items-center justify-between gap-2 ${compact ? 'px-2 py-1' : 'px-3 py-2'}`}
          title={
            pt
              ? 'Marcadores ×2: uma vez por partida, dobre os pontos ao colocar uma cor disponível na parede.'
              : 'Double-Score Markers: once per match, double a tile score by claiming its matching ×2 marker.'
          }
        >
          <span className="text-[11px] font-bold uppercase tracking-wider shrink-0" style={{ color: 'var(--accent-primary)' }}>
            ×2 {compact ? '' : pt ? 'Marcadores' : 'Markers'}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {TILE_COLORS.map((c) => {
              const available = state.doubleMarkers?.includes(c) ?? false;
              return (
                <span
                  key={c}
                  className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 border text-[10px] font-bold transition-opacity ${
                    available ? 'opacity-100' : 'opacity-28 line-through'
                  }`}
                  style={{
                    background: 'var(--bg-slot)',
                    borderColor: available ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  aria-label={`${TILE_LABELS[locale][c]} ×2 ${available ? (pt ? 'disponível' : 'available') : pt ? 'usado' : 'claimed'}`}
                >
                  <AzulejoTile color={c} size="xs" dimmed={!available} />
                  <span>×2</span>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
