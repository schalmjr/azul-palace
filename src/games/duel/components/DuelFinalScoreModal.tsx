import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import { DUEL_SCORING_TABLETS } from '../plates';
import type { DuelGameState } from '../types';
import { DuelFirstPlayerBadge } from './DuelTile';

interface DuelFinalScoreModalProps {
  open: boolean;
  state: DuelGameState;
  onClose: () => void;
  onNewGame: () => void;
  onBackHome: () => void;
}

export const DuelFinalScoreModal: React.FC<DuelFinalScoreModalProps> = ({
  open,
  state,
  onClose,
  onNewGame,
  onBackHome,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const breakdowns = state.finalBreakdowns;
  const winner = state.winnerIndex !== null ? state.players[state.winnerIndex] : null;

  const ranked = ([0, 1] as const)
    .map((idx) => ({
      idx,
      player: state.players[idx],
      breakdown: breakdowns?.[idx],
      isWinner: state.winnerIndex === idx,
    }))
    .sort((a, b) => (a.isWinner ? -1 : b.isWinner ? 1 : b.player.score - a.player.score));

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Fim do Azul Duelo!' : 'Azul Duel Complete!'}
      subtitle={
        winner
          ? pt
            ? `Vencedor: ${winner.name} (${winner.score} pts)`
            : `Winner: ${winner.name} (${winner.score} pts)`
          : ''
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
                  {player.hasFirstPlayerToken && <DuelFirstPlayerBadge compact />}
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
                  {breakdown.tablets.map((t) => {
                    const meta = DUEL_SCORING_TABLETS[t.tabletId];
                    return (
                      <div key={t.tabletId} className="rounded-lg p-2 bg-black/20">
                        <div className="text-[10px] opacity-75 truncate">
                          {meta.icon} {pt ? meta.titlePt : meta.titleEn}
                        </div>
                        <div className={`font-bold ${t.points < 0 ? 'text-rose-300' : 'text-amber-300'}`}>
                          {t.points >= 0 ? `+${t.points}` : t.points}
                        </div>
                      </div>
                    );
                  })}
                </div>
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
            🌙 {pt ? 'Novo Duelo' : 'Play Again'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
