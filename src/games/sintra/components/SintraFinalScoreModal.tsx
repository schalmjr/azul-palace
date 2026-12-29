import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import type { SintraGameState } from '../types';

interface SintraFinalScoreModalProps {
  open: boolean;
  state: SintraGameState;
  onClose: () => void;
  onNewGame: () => void;
  onBackHome: () => void;
}

export const SintraFinalScoreModal: React.FC<SintraFinalScoreModalProps> = ({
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
    .map((p, idx) => ({
      player: p,
      breakdown: breakdowns[idx],
      isWinner: state.winnerIndices.includes(idx),
    }))
    .sort((a, b) => {
      if (b.player.score !== a.player.score) return b.player.score - a.player.score;
      return (a.breakdown?.totalBrokenLoss ?? 0) - (b.breakdown?.totalBrokenLoss ?? 0);
    });

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Fim dos Vitrais de Sintra!' : 'Stained Glass of Sintra Complete!'}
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
          {ranked.map(({ player, breakdown, isWinner }, rank) => (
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
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 text-xs">
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Em Jogo' : 'In-Game'}</div>
                      <div className="font-bold">{breakdown.inGameScore}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">
                        {state.boardSide === 'A'
                          ? pt
                            ? 'Ornamentos'
                            : 'Ornaments'
                          : pt
                            ? 'Palácio (B)'
                            : 'Palace (B)'}
                      </div>
                      <div className="font-bold text-amber-300">+{breakdown.palaceBonus}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">
                        {pt ? `Sobras (${breakdown.leftoverPaneCount})` : `Leftovers (${breakdown.leftoverPaneCount})`}
                      </div>
                      <div className="font-bold text-emerald-300">+{breakdown.leftoverBonus}</div>
                    </div>
                    <div className="rounded-lg p-2 bg-black/20">
                      <div className="text-[10px] opacity-75">{pt ? 'Quebrados' : 'Broken'}</div>
                      <div className="font-bold text-rose-300">-{breakdown.brokenGlassPenalty}</div>
                    </div>
                  </div>
                  <div className="text-[11px] mt-2 opacity-80 flex items-center justify-between gap-2" style={{ color: 'var(--text-muted)' }}>
                    <span>{breakdown.palaceDetail}</span>
                    <span>
                      {pt ? 'Total quebrado:' : 'Total broken loss:'} -{breakdown.totalBrokenLoss}
                    </span>
                  </div>
                </>
              )}
            </div>
          ))}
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
            🪟 {pt ? 'Nova Partida' : 'Play Again'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
