import React from 'react';
import type { GameState } from '../types/game';
import type { AchievementDef } from '../engine/records';
import { getBoard } from '../engine/boards';
import { useLocale, WALL_LABELS } from '../i18n';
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

const TILE_HEX: Record<string, string> = {
  blue: '#2563eb',
  yellow: '#eab308',
  red: '#dc2626',
  black: '#334155',
  teal: '#0891b2',
};

/** Render a downloadable high-DPI PNG masterpiece summary card for the completed match. */
function downloadMasterpieceCard(state: GameState, pt: boolean): void {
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
  const sub = state.dailyKey
    ? `${pt ? 'Desafio Diário' : 'Daily Challenge'} · ${state.dailyKey}`
    : `${pt ? 'Rodadas' : 'Rounds'}: ${state.round} · ${WALL_LABELS[pt ? 'pt-BR' : 'en'][state.variant].short}`;
  ctx.fillText(sub, 52, 106);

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
      ctx.fillStyle = tile ? TILE_HEX[tile] : 'rgba(148,163,184,0.12)';
      ctx.fillRect(x, y, cell, cell);
      if (tile) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
      }
    }
  }

  // Standings on the left
  const bonuses = state.finalBonuses ?? [];
  const ranked = [...bonuses].sort((a, b) => b.totalScore - a.totalScore);
  ranked.forEach((b, idx) => {
    const p = state.players[b.playerIndex];
    const y = 170 + idx * 82;
    const isWin = state.winnerIndices.includes(b.playerIndex);
    ctx.fillStyle = isWin ? 'rgba(234,179,8,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(52, y - 34, 500, 68);
    ctx.fillStyle = isWin ? '#fde047' : '#f1f5f9';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(`${isWin ? '👑 ' : ''}${p.name}`, 70, y);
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
  const ranked = [...bonuses].sort((a, b) => b.totalScore - a.totalScore || b.completedRows - a.completedRows);
  const winners = state.winnerIndices.map((i) => state.players[i]?.name).join(' & ');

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
          className="score-table-wrapper rounded-xl border"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <table className="score-table text-sm">
            <thead>
              <tr style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-secondary)' }}>
                <th className="text-left px-3 py-2.5 font-semibold">{pt ? 'Jogador' : 'Player'}</th>
                <th className="text-right px-3 py-2.5 font-semibold">{pt ? 'Parede' : 'Wall'}</th>
                <th className="text-right px-3 py-2.5 font-semibold">{pt ? `Linhas (+${board.rowBonus})` : `Rows (+${board.rowBonus})`}</th>
                <th className="text-right px-3 py-2.5 font-semibold">{pt ? `Colunas (+${board.colBonus})` : `Cols (+${board.colBonus})`}</th>
                <th className="text-right px-3 py-2.5 font-semibold">{pt ? `5 Cores (+${board.colorBonus})` : `5-Sets (+${board.colorBonus})`}</th>
                <th className="text-right px-3 py-2.5 font-bold">{pt ? 'Total' : 'Total'}</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((b) => {
                const p = state.players[b.playerIndex];
                const isWinner = state.winnerIndices.includes(b.playerIndex);
                return (
                  <tr
                    key={p.id}
                    className="border-t"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: isWinner ? 'rgba(234, 179, 8, 0.1)' : undefined,
                    }}
                  >
                    <th className="text-left px-3 py-2.5 font-bold" style={{ background: 'inherit' }}>
                      {isWinner ? '👑 ' : ''}
                      {p.name}
                    </th>
                    <td className="text-right px-3 py-2.5" data-label={pt ? 'Parede' : 'Wall'}>
                      {b.wallScore}
                    </td>
                    <td className="text-right px-3 py-2.5" data-label={pt ? `Linhas (+${board.rowBonus})` : `Rows (+${board.rowBonus})`}>
                      +{b.rowBonus} <span className="text-xs opacity-65">({b.completedRows})</span>
                    </td>
                    <td className="text-right px-3 py-2.5" data-label={pt ? `Colunas (+${board.colBonus})` : `Cols (+${board.colBonus})`}>
                      +{b.colBonus} <span className="text-xs opacity-65">({b.completedCols})</span>
                    </td>
                    <td className="text-right px-3 py-2.5" data-label={pt ? `5 Cores (+${board.colorBonus})` : `5-Sets (+${board.colorBonus})`}>
                      +{b.colorBonus} <span className="text-xs opacity-65">({b.completedColors.length})</span>
                    </td>
                    <td
                      className="text-right px-3 py-2.5 font-display text-lg font-bold"
                      data-label="Total"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {b.totalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
