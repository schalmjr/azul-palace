import React from 'react';
import { useLocale } from '../../../i18n';
import { SINTRA_BROKEN_PENALTIES, SINTRA_WINDOW_VALUES } from '../strips';
import type { SintraGameState } from '../types';
import { SintraPaneTile } from './SintraPaneTile';

interface SintraOpponentBoardProps {
  state: SintraGameState;
  playerIndex: number;
  isCurrentTurn: boolean;
}

/**
 * Live compact Palace overview for opponents (visible on both desktop and phone)
 * showing Glazier position, filled strip progress, Palace window panes, score, and broken penalty.
 */
export const SintraOpponentBoard: React.FC<SintraOpponentBoardProps> = ({
  state,
  playerIndex,
  isCurrentTurn,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const player = state.players[playerIndex];
  const brokenPen = SINTRA_BROKEN_PENALTIES[player.brokenStep] ?? 0;

  return (
    <article
      aria-label={pt ? `Tabuleiro de ${player.name}` : `${player.name}'s board`}
      className={`surface-card rounded-2xl border p-2.5 space-y-2 transition-all ${
        isCurrentTurn ? 'ring-2 ring-amber-400' : ''
      }`}
      style={{ borderColor: isCurrentTurn ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0"
            style={{ background: player.accentColor, color: '#0f172a' }}
            aria-hidden="true"
          >
            {player.avatar}
          </span>
          <strong className="text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
            {player.name}
          </strong>
          {isCurrentTurn && (
            <span className="text-[10px] font-bold text-amber-300 shrink-0">
              {pt ? '• vez' : '• turn'}
            </span>
          )}
          {player.hasFirstPlayerToken && (
            <span className="text-[9px] font-bold px-1 rounded bg-amber-400 text-slate-950 shrink-0">
              1st
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {brokenPen > 0 && <span className="text-rose-400 font-bold">-{brokenPen}</span>}
          <span
            className="font-extrabold px-2 py-0.5 rounded-full"
            style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-primary)' }}
          >
            {player.score} pts
          </span>
        </div>
      </div>

      {/* Compact 8-Column Strip Progress & Windows */}
      <div className="grid grid-cols-8 gap-1">
        {player.strips.map((strip, colIdx) => {
          const filledCount = strip.slots.filter((s) => s !== null).length;
          const isGlazier = player.glazierPos === colIdx;
          const win = player.windows[colIdx];
          return (
            <div
              key={strip.stripId}
              className={`rounded-lg border p-1 flex flex-col items-center gap-0.5 ${
                strip.removed ? 'opacity-45' : ''
              }`}
              style={{
                background: 'var(--bg-slot)',
                borderColor: isGlazier ? '#fbbf24' : 'var(--border-subtle)',
              }}
            >
              <span className="text-[9px] leading-none h-3 flex items-center">
                {isGlazier ? '🧑‍🎨' : colIdx + 1}
              </span>
              {/* Strip fill meter (5 tiny pip dots) */}
              <div className="flex flex-col gap-[2px] py-0.5" title={`${filledCount}/5`}>
                {strip.removed ? (
                  <span className="text-[9px] opacity-70">✨</span>
                ) : (
                  strip.slots.map((slot, sIdx) => (
                    <span
                      key={sIdx}
                      className="w-2.5 h-1.5 rounded-sm block"
                      style={{
                        background: slot
                          ? slot === 'blue'
                            ? '#38bdf8'
                            : slot === 'yellow'
                              ? '#facc15'
                              : slot === 'pink'
                                ? '#f472b6'
                                : slot === 'orange'
                                  ? '#fb923c'
                                  : '#f1f5f9'
                          : 'rgba(148, 163, 184, 0.25)',
                      }}
                    />
                  ))
                )}
              </div>
              {/* Mini Window Top + Bottom */}
              <div className="flex flex-col items-center gap-[2px] pt-0.5 border-t border-white/10 w-full">
                {win.top ? (
                  <SintraPaneTile color={win.top} size="xxs" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-slate-500/40 block" />
                )}
                {win.bottom ? (
                  <SintraPaneTile color={win.bottom} size="xxs" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-slate-500/40 block" />
                )}
                <span className="text-[8px] font-bold text-amber-300/80 leading-none">
                  {SINTRA_WINDOW_VALUES[colIdx]}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
};
