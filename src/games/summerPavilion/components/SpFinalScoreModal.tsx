import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import type { SpGameState } from '../types';
import { SP_COLOR_VISUALS } from './SpDiamondTile';

interface SpFinalScoreModalProps {
  open: boolean;
  state: SpGameState;
  onClose: () => void;
  onNewGame: () => void;
  onBackHome: () => void;
}

export const SpFinalScoreModal: React.FC<SpFinalScoreModalProps> = ({
  open,
  state,
  onClose,
  onNewGame,
  onBackHome,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const breakdowns = state.finalBreakdowns ?? [];
  const winners = state.winnerIndices.map((i) => state.players[i]?.name).filter(Boolean);

  const ranked = state.players
    .map((p, idx) => ({ player: p, breakdown: breakdowns[idx], isWinner: state.winnerIndices.includes(idx) }))
    .sort((a, b) => b.player.score - a.player.score);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Fim do Pavilhão de Verão!' : 'Summer Pavilion Complete!'}
      subtitle={
        winners.length > 1
          ? pt
            ? `Vitória compartilhada: ${winners.join(' & ')}`
            : `Shared victory: ${winners.join(' & ')}`
          : pt
            ? `Vencedor: ${winners[0] ?? ''}`
            : `Winner: ${winners[0] ?? ''}`
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="space-y-2.5">
          {ranked.map(({ player, breakdown, isWinner }, rank) => {
            const starTotal = breakdown?.completedStars.reduce((s, c) => s + c.points, 0) ?? 0;
            const numTotal = breakdown?.completedNumbers.reduce((s, n) => s + n.points, 0) ?? 0;
            return (
              <div
                key={player.id}
                className={`rounded-2xl p-3.5 border ${isWinner ? 'ring-2 ring-amber-400' : ''}`}
                style={{
                  background: isWinner ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: isWinner ? 'var(--accent-primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg">{isWinner ? '🏆' : `#${rank + 1}`}</span>
                    <span className="text-base">{player.avatar}</span>
                    <strong className="text-sm sm:text-base truncate" style={{ color: 'var(--text-primary)' }}>
                      {player.name}
                    </strong>
                  </div>
                  <span
                    className="text-base sm:text-lg font-extrabold px-3 py-1 rounded-full"
                    style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                  >
                    {player.score} pts
                  </span>
                </div>

                {breakdown && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 text-xs">
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Em Jogo' : 'In-Game'}</div>
                      <div className="font-bold">{breakdown.inGameScore}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Estrelas' : 'Stars'}</div>
                      <div className="font-bold text-amber-300">+{starTotal}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Conj. 1–4' : '1–4 Sets'}</div>
                      <div className="font-bold text-emerald-300">+{numTotal}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Sobras' : 'Leftovers'}</div>
                      <div className="font-bold text-rose-300">-{breakdown.unusedCornerPenalty}</div>
                    </div>
                  </div>
                )}

                {breakdown && (breakdown.completedStars.length > 0 || breakdown.completedNumbers.length > 0) && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {breakdown.completedStars.map((st, idx) => (
                      <span
                        key={`${st.starId}-${idx}`}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={
                          st.kind === 'multicolor'
                            ? { background: '#4338ca', color: '#ffffff' }
                            : { background: SP_COLOR_VISUALS[st.kind].bg, color: SP_COLOR_VISUALS[st.kind].ink }
                        }
                      >
                        ★ {st.kind === 'multicolor' ? (pt ? 'Multi' : 'Multi') : pt ? SP_COLOR_VISUALS[st.kind].pt : SP_COLOR_VISUALS[st.kind].en} +{st.points}
                      </span>
                    ))}
                    {breakdown.completedNumbers.map((n) => (
                      <span
                        key={n.value}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white"
                      >
                        7×#{n.value} +{n.points}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {pt ? 'Início' : 'Home'}
          </button>
          <button
            type="button"
            onClick={onNewGame}
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg cursor-pointer hover:brightness-110"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            ✦ {pt ? 'Nova Partida' : 'Play Again'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
