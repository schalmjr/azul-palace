import React from 'react';
import { getBoard, getPrintedColor } from '../engine/boards';
import { hasCompletedAnyRow, isFinalRecap } from '../engine/rules';
import type { GameState } from '../types/game';
import { useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import { ModalDialog } from './ModalDialog';

interface RoundRecapModalProps {
  state: GameState;
  canContinue: boolean;
  onContinue: () => void;
}

export const RoundRecapModal: React.FC<RoundRecapModalProps> = ({ state, canContinue, onContinue }) => {
  const pt = useLocale() === 'pt-BR';
  const recap = state.lastRoundRecap;
  const open = state.phase === 'round_recap' && recap !== null;

  if (!open || !recap) return null;

  const matchEnds = isFinalRecap(state);
  const nextStarter = state.players[recap.nextFirstPlayerIndex]?.name ?? '';
  const hasPrintedDouble = getBoard(state.variant).printedMultiplier === 2;

  return (
    <ModalDialog
      open={open}
      onClose={canContinue ? onContinue : () => {}}
      title={pt ? `Fim da Rodada ${recap.round} — Azulejamento` : `End of Round ${recap.round} — Wall-Tiling`}
      subtitle={
        matchEnds
          ? state.players.some((p) => hasCompletedAnyRow(p.wall))
            ? pt
              ? 'Uma linha horizontal completa foi concluída! Hora dos bônus finais.'
              : 'A complete horizontal row was finished! Final palace bonuses are tallied.'
            : !recap.triggersGameEnd
              ? pt
                ? 'Não há mais azulejos para distribuir, então a partida termina aqui. Hora dos bônus finais.'
                : 'There are no tiles left to deal, so the match ends here. Final palace bonuses are tallied.'
            : pt
              ? 'Ninguém mais consegue completar uma linha horizontal, então a partida termina aqui. Hora dos bônus finais.'
              : 'Nobody can complete a horizontal row anymore, so the match ends here. Final palace bonuses are tallied.'
          : pt
            ? `${nextStarter} começa a Rodada ${recap.round + 1}.`
            : `${nextStarter} goes first in Round ${recap.round + 1}.`
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3">
        {recap.summaries.map((sum) => {
          const p = state.players[sum.playerIndex];
          const net = sum.endScore - sum.startScore;
          return (
            <div
              key={p.id}
              className="rounded-xl p-3.5 border"
              style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <strong className="text-base" style={{ color: 'var(--text-primary)' }}>
                    {p.name}
                  </strong>
                  {!matchEnds && sum.tookFirstMarker && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ background: 'rgba(234, 179, 8, 0.2)', color: 'var(--accent-primary)' }}
                    >
                      ① {pt ? '1º na próxima' : '1st next round'}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold">
                  <span style={{ color: 'var(--text-muted)' }}>{sum.startScore}</span>
                  <span className="mx-1.5" style={{ color: 'var(--text-muted)' }}>→</span>
                  <span style={{ color: 'var(--accent-primary)' }}>{sum.endScore} pts</span>
                  <span className={`ml-1.5 text-xs ${net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    ({net >= 0 ? `+${net}` : net})
                  </span>
                </div>
              </div>

              {sum.placements.length === 0 ? (
                <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Nenhuma linha de padrão completa nesta rodada.' : 'No pattern lines completed this round.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {sum.placements.map((pl, idx) => {
                    const isCrystalDouble = hasPrintedDouble && getPrintedColor(state.variant, pl.row, pl.col) !== null;
                    const multBadge =
                      pl.doubleMarkerColor && isCrystalDouble
                        ? '⚡×4'
                        : pl.doubleMarkerColor
                          ? '⚡×2'
                          : pl.doubled
                            ? '×2'
                            : null;
                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                        style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
                      >
                        <AzulejoTile color={pl.color} size="xs" />
                        <span>
                          {pt ? `L${pl.row + 1}` : `R${pl.row + 1}`}:{' '}
                          <strong className="text-emerald-400">+{pl.points}</strong>
                          {multBadge && (
                            <span className="ml-1 font-bold text-amber-400">
                              {multBadge}
                            </span>
                          )}
                          {pl.horizontalRun > 1 && pl.verticalRun > 1 && (
                            <span className="ml-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              ({pl.horizontalRun}↔ + {pl.verticalRun}↕)
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {sum.floorShieldItem && (
                <div className="mt-2 flex items-center gap-2 text-xs text-emerald-400">
                  <span>
                    🛡 {pt ? 'Escudo do Chão (0 pts):' : 'Floor Shield (0 pts):'}
                  </span>
                  <AzulejoTile color={sum.floorShieldItem} size="xs" />
                </div>
              )}

              {sum.floorPenalty > 0 && (
                <div className="mt-2 flex items-center gap-2 text-xs text-rose-400">
                  <span>
                    {pt ? 'Penalidade do Chão:' : 'Floor Penalty:'} <strong>-{sum.floorPenalty}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    {sum.floorItems.map((item, i) => (
                      <AzulejoTile key={i} color={item} size="xs" />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            disabled={!canContinue}
            onClick={onContinue}
            autoFocus
            className="px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg transition-transform active:scale-98 cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {matchEnds
              ? pt
                ? 'Revelar Placar Final 🏆'
                : 'Reveal Final Scores 🏆'
              : pt
                ? `Iniciar Rodada ${recap.round + 1} →`
                : `Start Round ${recap.round + 1} →`}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
