import React from 'react';
import { useLocale } from '../../../i18n';
import { DUEL_BONUS_CHIPS_PER_ROUND, DUEL_COLORS } from '../plates';
import { getMoonAccessibleCount } from '../rules';
import type { DuelAction, DuelColor, DuelGameState } from '../types';
import { DUEL_COLOR_VISUALS, DuelBonusChipBadge, DuelFirstPlayerBadge, DuelTile } from './DuelTile';

export interface DuelSelectedDraft {
  source: 'sun' | 'moon';
  factoryIndex?: number; // present when source === 'sun'
  color: DuelColor;
  count: number;
}

interface DuelFactoriesProps {
  state: DuelGameState;
  interactive: boolean;
  selected: DuelSelectedDraft | null;
  coachAction: DuelAction | null;
  onSelect: (draft: DuelSelectedDraft | null) => void;
  onTakeBonusChip: (factoryIndex: number) => void;
}

function groupColors(tiles: readonly DuelColor[]): Array<{ color: DuelColor; count: number }> {
  const counts = new Map<DuelColor, number>();
  for (const t of tiles) counts.set(t, (counts.get(t) ?? 0) + 1);
  return DUEL_COLORS.filter((c) => (counts.get(c) ?? 0) > 0).map((color) => ({
    color,
    count: counts.get(color)!,
  }));
}

export const DuelFactories: React.FC<DuelFactoriesProps> = ({
  state,
  interactive,
  selected,
  coachAction,
  onSelect,
  onTakeBonusChip,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const curPlayer = state.players[state.currentPlayerIndex];
  const canTakeChip = interactive && curPlayer.bonusTakenThisRound < DUEL_BONUS_CHIPS_PER_ROUND;

  const isSunSelected = (factoryIndex: number, color: DuelColor) =>
    selected?.source === 'sun' && selected.factoryIndex === factoryIndex && selected.color === color;
  const isMoonSelected = (color: DuelColor) => selected?.source === 'moon' && selected.color === color;

  const moonOffers = DUEL_COLORS.map((color) => ({
    color,
    count: getMoonAccessibleCount(state.factories, color),
  })).filter((x) => x.count > 0);

  return (
    <section
      aria-label={pt ? 'Fábricas Sol e Lua' : 'Sun and Moon Factories'}
      className="surface-card rounded-2xl border p-3 space-y-3"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          ☀️🌙 {pt ? 'Fábricas Sol & Lua' : 'Sun & Moon Factories'}
        </h2>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="text-[11px] font-semibold px-2 py-0.5 rounded-lg border cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            ✕ {pt ? 'Limpar' : 'Clear'}
          </button>
        )}
      </div>

      {/* 5 Factories: Factory 0 (Large) spans full top row; Factories 1..4 in 2×2 grid */}
      <div className="space-y-2">
        {/* Large Factory (F1) */}
        {(() => {
          const large = state.factories[0];
          const sunGroups = groupColors(large.sun);
          const moonGroups = groupColors(large.moon);
          return (
            <div
              className="rounded-2xl border p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2"
              style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-strong)' }}
            >
              {/* Large Sun Side */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase text-amber-300">
                    ☀️ {pt ? 'Fábrica Grande — Sol' : 'Large Factory — Sun'}
                  </span>
                </div>
                {sunGroups.length === 0 ? (
                  <span className="text-[11px] italic opacity-60" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Vazio' : 'Empty'}
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sunGroups.map(({ color, count }) => {
                      const sel = isSunSelected(0, color);
                      const coach =
                        coachAction?.kind === 'draft_sun' &&
                        coachAction.factoryIndex === 0 &&
                        coachAction.color === color;
                      return (
                        <button
                          key={color}
                          type="button"
                          disabled={!interactive}
                          onClick={() =>
                            onSelect(sel ? null : { source: 'sun', factoryIndex: 0, color, count })
                          }
                          aria-pressed={sel}
                          aria-label={`${pt ? 'Pegar' : 'Draft'} ${count} ${pt ? DUEL_COLOR_VISUALS[color].pt : DUEL_COLOR_VISUALS[color].en} ${pt ? 'do Sol Grande' : 'from Large Sun'}`}
                          className={`relative rounded-full p-0.5 transition-transform ${
                            interactive ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                          }`}
                        >
                          <DuelTile type={color} size="sm" selected={sel} highlight={coach && !sel} />
                          {count > 1 && (
                            <span
                              className="absolute -top-1 -right-1 text-[9px] font-extrabold rounded-full w-4 h-4 flex items-center justify-center ring-1 ring-black/60"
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

              {/* Large Moon Side (Unstacked — all colors accessible!) */}
              <div className="space-y-1.5 sm:border-l sm:border-white/10 sm:pl-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase text-sky-300">
                    🌙 {pt ? 'Lua Grande (todas acessíveis)' : 'Large Moon (unstacked)'}
                  </span>
                  {state.largeFactoryHasFirstToken && <DuelFirstPlayerBadge compact />}
                </div>
                {moonGroups.length === 0 ? (
                  <span className="text-[11px] italic opacity-60 block" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Vazio' : 'Empty'}
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {moonGroups.map(({ color, count }) => {
                      const sel = isMoonSelected(color);
                      const colorName = pt ? DUEL_COLOR_VISUALS[color].pt : DUEL_COLOR_VISUALS[color].en;
                      return (
                        <button
                          key={color}
                          type="button"
                          disabled={!interactive}
                          aria-pressed={sel}
                          aria-label={
                            pt
                              ? `Coletar ${colorName} da Lua Grande (${count})`
                              : `Collect ${colorName} from Large Moon (${count})`
                          }
                          onClick={() =>
                            onSelect(
                              sel
                                ? null
                                : {
                                    source: 'moon',
                                    color,
                                    count: getMoonAccessibleCount(state.factories, color),
                                  }
                            )
                          }
                          className={`relative rounded-full p-0.5 ${interactive ? 'cursor-pointer hover:scale-105' : ''}`}
                        >
                          <DuelTile type={color} size="sm" selected={sel} />
                          {count > 1 && (
                            <span
                              className="absolute -top-1 -right-1 text-[9px] font-extrabold rounded-full w-4 h-4 flex items-center justify-center ring-1 ring-black/60"
                              style={{ background: '#0f172a', color: '#7dd3fc' }}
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
            </div>
          );
        })()}

        {/* 4 Small Factories (2×2 Grid) */}
        <div className="grid grid-cols-2 gap-2">
          {state.factories.slice(1).map((f) => {
            const sunGroups = groupColors(f.sun);
            const topMoon = f.moon.length > 0 ? f.moon[f.moon.length - 1] : null;
            const coachChip = coachAction?.kind === 'take_bonus_chip' && coachAction.factoryIndex === f.id;
            return (
              <div
                key={f.id}
                className="rounded-2xl border p-2 flex flex-col justify-between gap-2"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
              >
                {/* Small Sun */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-bold uppercase text-amber-300/90">
                      ☀️ F{f.id + 1} {pt ? 'Sol' : 'Sun'}
                    </span>
                    {!f.bonusRevealed && f.bonusChip && (
                      <span
                        className="text-[9px] opacity-60"
                        title={pt ? 'Ficha Bônus oculta sob a pilha da Lua' : 'Face-down Bonus Chip under Moon stack'}
                      >
                        🎴
                      </span>
                    )}
                  </div>
                  {sunGroups.length === 0 ? (
                    <span className="text-[10px] italic opacity-50" style={{ color: 'var(--text-muted)' }}>
                      —
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {sunGroups.map(({ color, count }) => {
                        const sel = isSunSelected(f.id, color);
                        const coach =
                          coachAction?.kind === 'draft_sun' &&
                          coachAction.factoryIndex === f.id &&
                          coachAction.color === color;
                        return (
                          <button
                            key={color}
                            type="button"
                            disabled={!interactive}
                            onClick={() =>
                              onSelect(sel ? null : { source: 'sun', factoryIndex: f.id, color, count })
                            }
                            aria-pressed={sel}
                            aria-label={`${pt ? 'Pegar' : 'Draft'} ${count} ${pt ? DUEL_COLOR_VISUALS[color].pt : DUEL_COLOR_VISUALS[color].en} F${f.id + 1}`}
                            className={`relative rounded-full p-0.5 transition-transform ${
                              interactive ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                            }`}
                          >
                            <DuelTile type={color} size="xs" selected={sel} highlight={coach && !sel} />
                            {count > 1 && (
                              <span
                                className="absolute -top-1 -right-1 text-[9px] font-extrabold rounded-full w-3.5 h-3.5 flex items-center justify-center ring-1 ring-black/60"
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

                {/* Small Moon LIFO Stack OR Revealed Bonus Chip */}
                <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-1 min-h-[28px]">
                  <span className="text-[9px] font-bold uppercase text-sky-300/90 shrink-0">🌙</span>
                  {f.moon.length > 0 ? (
                    <div
                      className="flex items-center gap-1 flex-wrap justify-end"
                      title={pt ? 'Pilha da Lua (última à direita está no TOPO!)' : 'Moon LIFO stack (rightmost tile is on TOP!)'}
                    >
                      {f.moon.map((tile, tIdx) => {
                        const isTop = tIdx === f.moon.length - 1;
                        return (
                          <span
                            key={tIdx}
                            className={isTop ? 'ring-1 ring-sky-300 rounded-full' : 'opacity-45'}
                          >
                            <DuelTile type={tile} size="xxs" selected={isTop && topMoon !== null && isMoonSelected(topMoon)} />
                          </span>
                        );
                      })}
                    </div>
                  ) : f.bonusRevealed && f.bonusChip ? (
                    <button
                      type="button"
                      disabled={!canTakeChip}
                      onClick={() => onTakeBonusChip(f.id)}
                      aria-label={
                        pt
                          ? `Pegar Ficha Bônus ${DUEL_COLOR_VISUALS[f.bonusChip].pt} da Fábrica ${f.id + 1}`
                          : `Claim ${DUEL_COLOR_VISUALS[f.bonusChip].en} Bonus Chip from Factory ${f.id + 1}`
                      }
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold transition-transform ${
                        canTakeChip ? 'cursor-pointer hover:scale-105' : 'opacity-50 cursor-not-allowed'
                      } ${coachChip ? 'ring-2 ring-cyan-300 animate-pulse' : ''}`}
                      style={{
                        background: 'var(--bg-surface-alt)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <DuelBonusChipBadge color={f.bonusChip} size="xs" />
                      <span>{pt ? 'Pegar' : 'Claim'}</span>
                    </button>
                  ) : (
                    <span className="text-[10px] opacity-40" style={{ color: 'var(--text-muted)' }}>
                      —
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Moon Collection Bar (Collect all top-of-stack matching tiles across all 5 factories!) */}
      <div
        className="rounded-xl border p-2 flex flex-wrap items-center gap-1.5 min-h-[44px]"
        style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mr-1">
          🌙 {pt ? 'Coletar das Luas:' : 'Collect Moon Tops:'}
        </span>
        {moonOffers.length === 0 ? (
          <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Nenhuma peça na Lua ainda' : 'No Moon tiles yet'}
          </span>
        ) : (
          moonOffers.map(({ color, count }) => {
            const sel = isMoonSelected(color);
            const coach = coachAction?.kind === 'draft_moon' && coachAction.color === color;
            const colorName = pt ? DUEL_COLOR_VISUALS[color].pt : DUEL_COLOR_VISUALS[color].en;
            return (
              <button
                key={color}
                type="button"
                disabled={!interactive}
                onClick={() => onSelect(sel ? null : { source: 'moon', color, count })}
                aria-pressed={sel}
                aria-label={
                  pt
                    ? `Coletar ${count} peças ${colorName} do topo das Luas`
                    : `Collect ${count} ${colorName} tiles from Moon tops`
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-xl border text-xs font-extrabold transition-transform ${
                  interactive ? 'cursor-pointer hover:scale-105' : 'cursor-default'
                } ${coach && !sel ? 'ring-2 ring-cyan-300 animate-pulse' : ''}`}
                style={{
                  background: sel ? 'var(--bg-surface)' : 'var(--bg-slot)',
                  borderColor: sel ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <DuelTile type={color} size="xs" selected={sel} />
                <span>×{count}</span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};
