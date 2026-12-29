import React from 'react';
import { useLocale } from '../../../i18n';
import {
  canResetGlazier,
  getLeftmostActiveStrip,
  getReachableColumnsForColor,
  previewDraftPlacement,
} from '../rules';
import {
  getActivePattern,
  getReversePattern,
  SINTRA_BROKEN_PENALTIES,
  SINTRA_ORNAMENT_PAIRS,
  SINTRA_ORNAMENT_POINTS,
  SINTRA_WINDOW_VALUES,
} from '../strips';
import type { SintraColor, SintraGameState, SintraMove, SintraPlayer } from '../types';
import type { SintraSelectedDraft } from './SintraFactoryArea';
import { SINTRA_COLOR_VISUALS, SintraPaneTile } from './SintraPaneTile';

interface SintraPalaceBoardProps {
  state: SintraGameState;
  player: SintraPlayer;
  interactive: boolean;
  selected: SintraSelectedDraft | null;
  coachMove: SintraMove | null;
  onPlaceColumn: (targetColumn: number | 'floor') => void;
  onResetGlazier: () => void;
  compact?: boolean;
}

export const SintraPalaceBoard: React.FC<SintraPalaceBoardProps> = ({
  state,
  player,
  interactive,
  selected,
  coachMove,
  onPlaceColumn,
  onResetGlazier,
  compact = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const reachableCols =
    interactive && selected ? getReachableColumnsForColor(player, selected.color) : [];
  const mustFloor = interactive && selected !== null && reachableCols.length === 0;
  const resetAllowed = interactive && canResetGlazier(player);
  const leftmostActive = getLeftmostActiveStrip(player);
  const coachReset = coachMove?.kind === 'reset_glazier';
  const coachTargetCol = coachMove?.kind === 'draft' ? coachMove.targetColumn : null;
  const curBrokenPenalty = SINTRA_BROKEN_PENALTIES[player.brokenStep] ?? 0;

  return (
    <section
      aria-label={pt ? `Palácio de ${player.name}` : `${player.name}'s Palace Board`}
      className={`surface-card rounded-2xl border ${compact ? 'p-2.5 space-y-2' : 'p-3.5 sm:p-4 space-y-3'}`}
      style={{ borderColor: interactive ? 'var(--border-strong)' : 'var(--border-subtle)' }}
    >
      {/* Header Row: Player Name, Score, Broken Penalty, Reset Glazier Action */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 shadow"
            style={{ background: player.accentColor, color: '#0f172a' }}
            aria-hidden="true"
          >
            {player.avatar}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <strong className="text-sm sm:text-base truncate" style={{ color: 'var(--text-primary)' }}>
                {player.name}
              </strong>
              {player.hasFirstPlayerToken && (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{ background: '#fbbf24', color: '#0f172a' }}
                >
                  {pt ? '1º' : '1st'}
                </span>
              )}
            </div>
            <div className="text-[11px] flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
              <span>
                {pt ? 'Vidraceiro' : 'Glazier'}: Col {player.glazierPos + 1}
              </span>
              {curBrokenPenalty > 0 && (
                <span className="text-rose-400 font-semibold">💔 -{curBrokenPenalty}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!compact && resetAllowed && (
            <button
              type="button"
              onClick={onResetGlazier}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border shadow-sm cursor-pointer transition-all hover:brightness-110 ${
                coachReset ? 'ring-2 ring-cyan-300 animate-pulse' : ''
              }`}
              style={{
                background: coachReset ? '#0891b2' : 'var(--bg-surface-alt)',
                borderColor: coachReset ? '#67e8f9' : 'var(--accent-primary)',
                color: coachReset ? '#f0fdfa' : 'var(--text-primary)',
              }}
              title={
                pt
                  ? `Gastar o turno para recuar o Vidraceiro até a coluna ${leftmostActive + 1}`
                  : `Spend your turn to return the Glazier to column ${leftmostActive + 1}`
              }
            >
              ↩ {pt ? `Recuar Vidraceiro (Col ${leftmostActive + 1})` : `Reset Glazier → Col ${leftmostActive + 1}`}
            </button>
          )}
          <span
            className="text-sm sm:text-base font-extrabold px-3 py-1 rounded-full shrink-0"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {player.score} pts
          </span>
        </div>
      </div>

      {/* Compact Reset Glazier button for small screens */}
      {compact && resetAllowed && (
        <button
          type="button"
          onClick={onResetGlazier}
          className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
            coachReset ? 'ring-2 ring-cyan-300' : ''
          }`}
          style={{
            background: coachReset ? '#0891b2' : 'var(--bg-surface-alt)',
            borderColor: 'var(--accent-primary)',
            color: coachReset ? '#f0fdfa' : 'var(--text-primary)',
          }}
        >
          ↩ {pt ? `Recuar Vidraceiro → Col ${leftmostActive + 1}` : `Reset Glazier → Col ${leftmostActive + 1}`}
        </button>
      )}

      {/* Mandatory Floor Banner when no reachable strip accepts selected color */}
      {mustFloor && selected && (
        <div
          className="rounded-xl p-2.5 border flex flex-wrap items-center justify-between gap-2"
          style={{
            background: 'rgba(225, 29, 72, 0.14)',
            borderColor: 'rgba(244, 63, 94, 0.6)',
          }}
        >
          <span className="text-xs font-semibold text-rose-200">
            {pt
              ? `Nenhuma faixa a partir da Col ${player.glazierPos + 1} aceita esta cor. Recue o Vidraceiro ou descarte no Vidro Quebrado.`
              : `No strip at or right of Col ${player.glazierPos + 1} accepts this color. Reset your Glazier or drop panes to Broken Glass.`}
          </span>
          <button
            type="button"
            onClick={() => onPlaceColumn('floor')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white cursor-pointer hover:bg-rose-500 ${
              coachTargetCol === 'floor' ? 'ring-2 ring-cyan-300' : ''
            }`}
          >
            💔 {pt ? `Quebrar ${selected.count} vidro(s)` : `Break ${selected.count} pane${selected.count > 1 ? 's' : ''}`}
          </button>
        </div>
      )}

      {/* 8-Column Pattern Strips + Glazier Rail + Palace Windows */}
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-8 gap-1 sm:gap-1.5 min-w-[310px]">
          {player.strips.map((strip, colIdx) => {
            const isGlazierHere = player.glazierPos === colIdx;
            const isLeftLocked = colIdx < player.glazierPos && !strip.removed;
            const canPlaceHere = reachableCols.includes(colIdx);
            const isCoachCol = coachTargetCol === colIdx;
            const pattern = getActivePattern(strip);
            const reversePattern = getReversePattern(strip);
            const windowCol = player.windows[colIdx];

            const preview =
              canPlaceHere && selected
                ? previewDraftPlacement(state, player, selected.source, selected.color, selected.count, colIdx)
                : null;

            return (
              <div key={strip.stripId} className="flex flex-col items-center gap-1">
                {/* Glazier Pawn Rail */}
                <div className="h-6 flex items-center justify-center w-full">
                  {isGlazierHere ? (
                    <span
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[11px] font-extrabold shadow-md ring-2 ring-amber-300"
                      style={{ background: '#0f172a', color: '#fde68a' }}
                      title={pt ? 'Posição atual do Vidraceiro' : 'Current Glazier position'}
                    >
                      🧑‍🎨
                    </span>
                  ) : (
                    <span
                      className="text-[9px] font-mono opacity-45"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {colIdx + 1}
                    </span>
                  )}
                </div>

                {/* Pattern Strip Column (Clickable Target when drafting) */}
                <button
                  type="button"
                  disabled={!canPlaceHere}
                  onClick={() => canPlaceHere && onPlaceColumn(colIdx)}
                  aria-label={
                    strip.removed
                      ? `${pt ? 'Coluna' : 'Column'} ${colIdx + 1} (${pt ? 'concluída' : 'completed'})`
                      : `${pt ? 'Coluna' : 'Column'} ${colIdx + 1}${canPlaceHere ? (pt ? ' — colocar vidros' : ' — place panes') : ''}`
                  }
                  className={`w-full rounded-xl border p-1 flex flex-col items-center gap-0.5 transition-all relative ${
                    strip.removed
                      ? 'opacity-30 border-dashed'
                      : isLeftLocked
                        ? 'opacity-45'
                        : canPlaceHere
                          ? 'cursor-pointer ring-2 ring-amber-400 hover:scale-[1.03] shadow-lg'
                          : 'cursor-default'
                  } ${isCoachCol && !strip.removed ? 'ring-2 ring-cyan-300' : ''}`}
                  style={{
                    background: canPlaceHere
                      ? 'var(--bg-surface-alt)'
                      : strip.removed
                        ? 'transparent'
                        : 'var(--bg-slot)',
                    borderColor: canPlaceHere
                      ? 'var(--accent-primary)'
                      : isGlazierHere
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                  }}
                >
                  {strip.removed ? (
                    <div className="h-[118px] sm:h-[144px] flex flex-col items-center justify-center text-center px-0.5">
                      <span className="text-sm opacity-80" aria-hidden="true">✨</span>
                      <span className="text-[8px] font-bold uppercase opacity-70" style={{ color: 'var(--text-muted)' }}>
                        {pt ? 'Pronto' : 'Done'}
                      </span>
                    </div>
                  ) : (
                    <>
                      {/* Strip side badge + mini reverse-side preview dots */}
                      <div
                        className="w-full flex items-center justify-between px-0.5 mb-0.5"
                        title={
                          strip.activeSide === 'A'
                            ? pt
                              ? '1ª face — os pontinhos mostram o verso'
                              : '1st side — dots preview the flipped reverse side'
                            : pt
                              ? '2ª face — completar remove a faixa'
                              : '2nd side — completing removes this strip'
                        }
                      >
                        <span
                          className="text-[8px] font-extrabold px-1 rounded"
                          style={{
                            background: strip.activeSide === 'A' ? 'rgba(56,189,248,0.2)' : 'rgba(244,114,182,0.25)',
                            color: strip.activeSide === 'A' ? '#7dd3fc' : '#f9a8d4',
                          }}
                        >
                          {strip.activeSide === 'A' ? '1' : '2'}
                        </span>
                        {strip.activeSide === 'A' && (
                          <div className="flex items-center gap-[1.5px]" aria-hidden="true">
                            {reversePattern.map((rc, rIdx) => (
                              <span
                                key={rIdx}
                                className="w-1.5 h-1.5 rounded-full"
                                style={{
                                  background:
                                    rc === 'wild'
                                      ? '#94a3b8'
                                      : rc === 'blue'
                                        ? '#38bdf8'
                                        : rc === 'yellow'
                                          ? '#facc15'
                                          : rc === 'pink'
                                            ? '#f472b6'
                                            : rc === 'orange'
                                              ? '#fb923c'
                                              : '#f1f5f9',
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 5 Vertical Pattern Spaces */}
                      {pattern.map((slotColor, slotIdx) => {
                        const placed = strip.slots[slotIdx];
                        return (
                          <div key={slotIdx} className="leading-none">
                            {placed ? (
                              <SintraPaneTile color={placed} size={compact ? 'xxs' : 'xs'} />
                            ) : (
                              <SintraPaneTile color={slotColor} size={compact ? 'xxs' : 'xs'} ghost />
                            )}
                          </div>
                        );
                      })}

                      {/* Live Draft Placement Preview Badge */}
                      {preview && (
                        <div className="mt-0.5 text-[9px] font-extrabold leading-tight text-center">
                          {preview.completesStrip ? (
                            <span className="text-emerald-300">
                              +{preview.windowPoints + preview.roundBonusPoints}★
                            </span>
                          ) : (
                            <span className="text-amber-300">+{preview.placedCount}</span>
                          )}
                          {preview.brokenCount > 0 && (
                            <span className="text-rose-400 ml-0.5">(-{preview.brokenCount})</span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </button>

                {/* Palace Window Frame (Top + Bottom Panes) + Column Point Value */}
                <div
                  className="w-full rounded-xl border p-1 flex flex-col items-center gap-0.5"
                  style={{
                    background: 'linear-gradient(180deg, rgba(15,23,42,0.55), rgba(15,23,42,0.85))',
                    borderColor:
                      windowCol.top && windowCol.bottom
                        ? '#fbbf24'
                        : windowCol.top
                          ? 'rgba(251,191,36,0.45)'
                          : 'var(--border-subtle)',
                  }}
                >
                  {/* Top Frame */}
                  <div className="h-[18px] sm:h-[22px] flex items-center justify-center">
                    {windowCol.top ? (
                      <SintraPaneTile color={windowCol.top} size={compact ? 'xxs' : 'xs'} />
                    ) : (
                      <span className="w-4 h-4 sm:w-5 sm:h-5 rounded border border-dashed border-slate-500/50 block" />
                    )}
                  </div>
                  {/* Bottom Frame */}
                  <div className="h-[18px] sm:h-[22px] flex items-center justify-center">
                    {windowCol.bottom ? (
                      <SintraPaneTile color={windowCol.bottom} size={compact ? 'xxs' : 'xs'} />
                    ) : (
                      <span className="w-4 h-4 sm:w-5 sm:h-5 rounded border border-dashed border-slate-500/50 block" />
                    )}
                  </div>
                  {/* Printed Cascade Value */}
                  <span
                    className="text-[10px] font-extrabold leading-none pt-0.5"
                    style={{ color: '#fde68a' }}
                    title={
                      pt
                        ? `Valor base ${SINTRA_WINDOW_VALUES[colIdx]} + janelas preenchidas à direita`
                        : `Base value ${SINTRA_WINDOW_VALUES[colIdx]} + filled windows to the right`
                    }
                  >
                    {SINTRA_WINDOW_VALUES[colIdx]}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Palace Side A Ornaments OR Side B Multiplier Summary Bar */}
        {state.boardSide === 'A' ? (
          <div className="grid grid-cols-4 gap-1.5 mt-2 min-w-[310px]">
            {SINTRA_ORNAMENT_PAIRS.map(([a, b], idx) => {
              let filled = 0;
              if (player.windows[a].top) filled++;
              if (player.windows[a].bottom) filled++;
              if (player.windows[b].top) filled++;
              if (player.windows[b].bottom) filled++;
              const pts = SINTRA_ORNAMENT_POINTS[filled] ?? 0;
              return (
                <div
                  key={idx}
                  className="rounded-lg px-2 py-1 border flex items-center justify-between text-[10px] font-bold"
                  style={{
                    background: pts > 0 ? 'rgba(251, 191, 36, 0.16)' : 'var(--bg-slot)',
                    borderColor: pts >= 10 ? '#fbbf24' : 'var(--border-subtle)',
                    color: pts > 0 ? '#fde68a' : 'var(--text-muted)',
                  }}
                >
                  <span>
                    ❖ {a + 1}-{b + 1} ({filled}/4)
                  </span>
                  <span>+{pts}</span>
                </div>
              );
            })}
          </div>
        ) : (
          (() => {
            const completedWindows = player.windows.filter((w) => w.top && w.bottom).length;
            const counts: Record<string, number> = {};
            for (const w of player.windows) {
              if (w.top) counts[w.top] = (counts[w.top] ?? 0) + 1;
              if (w.bottom) counts[w.bottom] = (counts[w.bottom] ?? 0) + 1;
            }
            let bestColor: SintraColor | null = null;
            let bestCount = 0;
            for (const [c, n] of Object.entries(counts)) {
              if (n > bestCount) {
                bestCount = n;
                bestColor = c as SintraColor;
              }
            }
            const estBonus = completedWindows * bestCount;
            const bestLabel = bestColor
              ? pt
                ? SINTRA_COLOR_VISUALS[bestColor].pt
                : SINTRA_COLOR_VISUALS[bestColor].en
              : '';
            return (
              <div
                className="rounded-xl px-3 py-1.5 mt-2 border flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  {pt ? 'Lado B — Bônus Atual:' : 'Side B — Current Multiplier:'}{' '}
                  <strong>
                    {completedWindows} {pt ? 'janelas completas' : 'completed windows'} × {bestCount}{' '}
                    {bestLabel ? `(${bestLabel})` : ''}
                  </strong>
                </span>
                <span className="font-extrabold text-amber-300">+{estBonus} pts</span>
              </div>
            );
          })()
        )}
      </div>
    </section>
  );
};
