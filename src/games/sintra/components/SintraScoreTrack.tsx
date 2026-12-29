import React from 'react';
import { useLocale } from '../../../i18n';
import { SINTRA_BROKEN_PENALTIES, SINTRA_MAX_ROUNDS } from '../strips';
import type { SintraGameState } from '../types';
import { SINTRA_COLOR_VISUALS, SintraPaneTile } from './SintraPaneTile';

interface SintraScoreTrackProps {
  state: SintraGameState;
  compact?: boolean;
}

/**
 * Displays the 6-Round Bonus Color Indicator (current + upcoming rounds),
 * the Broken Glass Penalty Track (0..-18) with all players' markers, and Bag/Tower supply counts.
 */
export const SintraScoreTrack: React.FC<SintraScoreTrackProps> = ({ state, compact = false }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const curBonus = state.roundIndicator[0] ?? null;

  return (
    <section
      aria-label={pt ? 'Indicador de Rodada e Trilha de Vidro Quebrado' : 'Round Indicator and Broken Glass Track'}
      className={`surface-card rounded-2xl border ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'}`}
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      {/* Top Row: Round Bonus Indicator + Bag/Tower */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-[11px] font-bold uppercase tracking-wider shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {pt ? `Rodada ${state.round}/${SINTRA_MAX_ROUNDS}` : `Round ${state.round}/${SINTRA_MAX_ROUNDS}`}
          </span>
          <div className="flex items-center gap-1" title={pt ? 'Cor bônus de cada rodada (+1 pt por vidro ao completar faixa)' : 'Round bonus colors (+1 pt per matching pane on completion)'}>
            {state.roundIndicator.map((color, idx) => {
              const roundNum = state.round + idx;
              const isCurrent = idx === 0;
              return (
                <div
                  key={`${roundNum}-${idx}`}
                  className={`flex flex-col items-center rounded-lg px-1 py-0.5 border ${
                    isCurrent ? 'ring-2 ring-amber-400 shadow-sm' : 'opacity-70'
                  }`}
                  style={{
                    background: isCurrent ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <span className="text-[9px] font-bold leading-none mb-0.5" style={{ color: 'var(--text-muted)' }}>
                    R{roundNum}
                  </span>
                  <SintraPaneTile color={color} size={compact ? 'xxs' : 'xs'} />
                </div>
              );
            })}
          </div>
          {curBonus && !compact && (
            <span className="text-xs font-semibold hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
              +1/{pt ? SINTRA_COLOR_VISUALS[curBonus].pt : SINTRA_COLOR_VISUALS[curBonus].en}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          <span title={pt ? 'Vidros na bolsa' : 'Panes in bag'}>🎒 {state.bag.length}</span>
          <span title={pt ? 'Torre de vidro (descarte)' : 'Glass tower discard'}>🗼 {state.tower.length}</span>
        </div>
      </div>

      {/* Broken Glass Track (0, -1, -2, -4, -6, -8, -11, -14, -18) */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            💔 {pt ? 'Trilha de Vidro Quebrado (fim do jogo · -18 reinicia)' : 'Broken Glass Track (end-game penalty · wraps past -18)'}
          </span>
        </div>
        <div className="grid grid-cols-9 gap-1">
          {SINTRA_BROKEN_PENALTIES.map((pen, stepIdx) => {
            const playersHere = state.players.filter((p) => p.brokenStep === stepIdx);
            const isDanger = stepIdx >= 6;
            return (
              <div
                key={stepIdx}
                className="rounded-lg py-1 px-0.5 border flex flex-col items-center justify-between min-h-[40px]"
                style={{
                  background: isDanger
                    ? 'rgba(225, 29, 72, 0.16)'
                    : stepIdx === 0
                      ? 'var(--bg-surface-alt)'
                      : 'var(--bg-slot)',
                  borderColor:
                    playersHere.length > 0
                      ? 'var(--accent-primary)'
                      : isDanger
                        ? 'rgba(244, 63, 94, 0.45)'
                        : 'var(--border-subtle)',
                }}
              >
                <span
                  className={`text-[10px] font-extrabold leading-none ${
                    pen === 0 ? 'opacity-70' : isDanger ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {pen === 0 ? '0' : `-${pen}`}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-0.5 mt-1">
                  {playersHere.map((p) => (
                    <span
                      key={p.id}
                      className="w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold ring-1 ring-black/50"
                      style={{ background: p.accentColor, color: '#0f172a' }}
                      title={`${p.name}: -${pen}${p.wrappedBrokenPenalty > 0 ? ` (+${p.wrappedBrokenPenalty} wrapped)` : ''}`}
                    >
                      {p.name.charAt(0).toUpperCase()}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
