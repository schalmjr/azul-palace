import React from 'react';
import type { GameState } from '../types/game';
import type { AchievementDef } from '../engine/records';
import { getBoard } from '../engine/boards';
import { expansionsToKeys } from '../engine/constants';
import { rankFinalScores } from '../engine/rules';
import { getPreferences } from '../preferences';
import { TILE_STYLE_SWATCHES } from '../tileStyles';
import { EXPANSION_LABELS, useLocale, WALL_LABELS } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface FinalScoreModalProps {
  open: boolean;
  state: GameState;
  newAchievements: AchievementDef[];
  onClose: () => void;
  onPlayAgain: () => void;
  /** Missing while there is no replay to show. */
  onWatchReplay?: () => void;
  /** Only after a Daily Challenge. */
  onOpenLeaderboard?: () => void;
  onGoHome: () => void;
}

/** Render a downloadable high-DPI PNG masterpiece summary card for the completed match. */
function downloadMasterpieceCard(state: GameState, pt: boolean): void {
  const locale = pt ? 'pt-BR' : 'en';
  const swatches = TILE_STYLE_SWATCHES[getPreferences().tileStyle];
  const tileHex: Record<string, string> = {
    blue: swatches.blue,
    yellow: swatches.yellow,
    red: swatches.red,
    black: swatches.black,
    teal: swatches.teal,
    joker: '#fef3c7',
  };
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#0c1528');
  grad.addColorStop(1, '#1a2947');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Royal gold double border
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 920, 500);
  ctx.strokeStyle = 'rgba(234,179,8,0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(30, 30, 900, 480);

  // Header
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('AZUL PALACE', 52, 78);
  ctx.fillStyle = '#eab308';
  ctx.font = '16px system-ui, sans-serif';
  const expTags = expansionsToKeys(state.expansions).map(
    (k) => `${EXPANSION_LABELS[locale][k].icon} ${EXPANSION_LABELS[locale][k].short}`
  );
  const sub = state.dailyKey
    ? `${pt ? 'Desafio Diário' : 'Daily Challenge'} · ${state.dailyKey}`
    : `${pt ? 'Rodadas' : 'Rounds'}: ${state.round} · ${WALL_LABELS[locale][state.variant].short}${
        expTags.length > 0 ? ` · ${expTags.join(' · ')}` : ''
      }`;
  ctx.fillText(sub, 52, 106, 530);

  // Draw Winner's 5x5 Wall on the right
  const hero = state.players[state.winnerIndices[0] ?? 0];
  const wallX = 610;
  const wallY = 120;
  const cell = 54;
  const gap = 8;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(wallX - 16, wallY - 16, cell * 5 + gap * 4 + 32, cell * 5 + gap * 4 + 32);

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const tile = hero.wall[r][c];
      const x = wallX + c * (cell + gap);
      const y = wallY + r * (cell + gap);
      ctx.fillStyle = tile ? tileHex[tile] : 'rgba(148,163,184,0.12)';
      ctx.fillRect(x, y, cell, cell);
      if (tile) {
        ctx.strokeStyle = tile === 'joker' ? '#d97706' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
        if (tile === 'joker') {
          ctx.fillStyle = '#d97706';
          ctx.font = 'bold 26px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText('★', x + cell / 2, y + cell / 2 + 9);
          ctx.textAlign = 'left';
        }
      }
    }
  }

  // Standings on the left
  rankFinalScores(state.finalBonuses ?? []).forEach((b, idx) => {
    const p = state.players[b.playerIndex];
    const y = 170 + idx * 82;
    const isWin = state.winnerIndices.includes(b.playerIndex);
    ctx.fillStyle = isWin ? 'rgba(234,179,8,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(52, y - 34, 500, 68);
    ctx.fillStyle = isWin ? '#fde047' : '#f1f5f9';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(`${isWin ? '👑 ' : ''}${p.name}`, 70, y, 390);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(
      `${pt ? 'Parede' : 'Wall'} ${b.wallScore}  •  ${pt ? 'Linhas' : 'Rows'} +${b.rowBonus}  •  ${pt ? 'Colunas' : 'Cols'} +${b.colBonus}  •  ${pt ? 'Cores' : 'Sets'} +${b.colorBonus}`,
      70,
      y + 22
    );
    ctx.fillStyle = '#eab308';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${b.totalScore}`, 534, y + 8);
    ctx.textAlign = 'left';
  });

  const link = document.createElement('a');
  link.download = `azul-palace-${Date.now().toString(36)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const FinalScoreModal: React.FC<FinalScoreModalProps> = ({
  open,
  state,
  newAchievements,
  onClose,
  onPlayAgain,
  onWatchReplay,
  onOpenLeaderboard,
  onGoHome,
}) => {
  const pt = useLocale() === 'pt-BR';
  const bonuses = state.finalBonuses ?? [];
  if (!open || bonuses.length === 0) return null;

  const board = getBoard(state.variant);
  const ranked = rankFinalScores(bonuses);
  const winners = state.winnerIndices.map((i) => state.players[i]?.name).join(' & ');
  const ranks = ranked.reduce<number[]>((acc, cur, idx) => {
    const prev = ranked[idx - 1];
    const rank = prev && prev.totalScore === cur.totalScore && prev.completedRows === cur.completedRows
      ? acc[idx - 1]
      : idx + 1;
    acc.push(rank);
    return acc;
  }, []);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Obras do Palácio Concluídas!' : 'Royal Palace Complete!'}
      subtitle={
        state.winnerIndices.length > 1
          ? pt
            ? `Vitória compartilhada: ${winners}!`
            : `Shared victory: ${winners}!`
          : pt
            ? `Vencedor: ${winners} 👑`
            : `Winner: ${winners} 👑`
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Responsive Score Breakdown Table (Modern Web Guidance @container pattern) */}
        <div
          tabIndex={0}
          role="region"
          aria-label={pt ? 'Tabela de pontuação final' : 'Final score breakdown table'}
          className="score-table-wrapper"
        >
          <div className="score-table-frame">
            <table className="score-table text-sm">
              <thead>
                <tr>
                  <th scope="col" className="score-col-player">{pt ? 'Jogador' : 'Player'}</th>
                  <th scope="col">{pt ? 'Parede' : 'Wall'}</th>
                  <th scope="col">{pt ? `Linhas (+${board.rowBonus})` : `Rows (+${board.rowBonus})`}</th>
                  <th scope="col">{pt ? `Colunas (+${board.colBonus})` : `Cols (+${board.colBonus})`}</th>
                  <th scope="col">{pt ? `5 Cores (+${board.colorBonus})` : `5-Sets (+${board.colorBonus})`}</th>
                  <th scope="col">{pt ? 'Total' : 'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((b, idx) => {
                  const p = state.players[b.playerIndex];
                  const isWinner = state.winnerIndices.includes(b.playerIndex);
                  return (
                    <tr
                      key={p.id}
                      className={isWinner ? 'score-row-winner' : undefined}
                    >
                      <th scope="row" className="score-cell-player">
                        <span className="score-player-inner">
                          {isWinner ? (
                            <span aria-hidden="true" className="score-rank-crown">👑</span>
                          ) : (
                            <span className="score-rank-num">{ranks[idx]}</span>
                          )}
                          <span className="score-player-name">{p.name}</span>
                        </span>
                      </th>
                      <td className="score-cell-stat score-cell-wall" data-label={pt ? 'Parede' : 'Wall'}>
                        <span className="score-val">{b.wallScore}</span>
                      </td>
                      <td className="score-cell-stat score-cell-rows" data-label={pt ? 'Linhas' : 'Rows'}>
                        <span className={`score-val ${b.rowBonus === 0 ? 'score-val-zero' : ''}`}>+{b.rowBonus}</span>
                        <span className="score-sub">{b.completedRows}×{board.rowBonus}</span>
                      </td>
                      <td className="score-cell-stat score-cell-cols" data-label={pt ? 'Colunas' : 'Cols'}>
                        <span className={`score-val ${b.colBonus === 0 ? 'score-val-zero' : ''}`}>+{b.colBonus}</span>
                        <span className="score-sub">{b.completedCols}×{board.colBonus}</span>
                      </td>
                      <td className="score-cell-stat score-cell-sets" data-label={pt ? '5 Cores' : '5-Sets'}>
                        <span className={`score-val ${b.colorBonus === 0 ? 'score-val-zero' : ''}`}>+{b.colorBonus}</span>
                        <span className="score-sub">{b.completedColors.length}×{board.colorBonus}</span>
                      </td>
                      <td className="score-cell-total" data-label="Total">
                        <span className="score-total-num">{b.totalScore}</span>
                        <span className="score-total-unit"> pts</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Newly Unlocked Achievements */}
        {newAchievements.length > 0 && (
          <div
            className="rounded-xl p-3.5 border"
            style={{ background: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.4)' }}
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
              {pt ? 'Novas Conquistas Desbloqueadas!' : 'New Achievements Unlocked!'}
            </h2>
            <div className="flex flex-wrap gap-2">
              {newAchievements.map((a) => (
                <span
                  key={a.id}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1.5"
                  style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  <span>{a.icon}</span>
                  <span>{pt ? a.titlePt : a.titleEn}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {(onWatchReplay || onOpenLeaderboard) && (
          <div className="flex flex-wrap gap-2">
            {onWatchReplay && (
              <button
                type="button"
                onClick={onWatchReplay}
                className="flex-1 min-w-40 px-4 py-2.5 rounded-xl text-sm font-bold border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                💡 {pt ? 'Ver melhor jogada perdida' : 'See your best missed move'}
              </button>
            )}
            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex-1 min-w-40 px-4 py-2.5 rounded-xl text-sm font-bold border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                🏅 {pt ? 'Placar dos amigos' : 'Friends leaderboard'}
              </button>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => downloadMasterpieceCard(state, pt)}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            🖼️ {pt ? 'Baixar Cartão (PNG)' : 'Download Summary Card'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoHome}
              className="px-4 py-2 rounded-xl text-sm font-semibold border transition-colors hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {pt ? 'Início' : 'Home'}
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-5 py-2 rounded-xl text-sm font-bold shadow-lg cursor-pointer"
              style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              {pt ? 'Jogar Novamente' : 'Play Again'}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
};
