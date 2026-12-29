import React from 'react';
import { useLocale } from '../../../i18n';
import { axialToPixel } from '../hex';
import type { QgGameState } from '../types';
import { QG_COLOR_VISUALS } from './QgHexTile';

interface QgOpponentBoardProps {
  state: QgGameState;
  playerIndex: number;
  isCurrentTurn: boolean;
}

const MINI_R = 11;
function miniHexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export const QgOpponentBoard: React.FC<QgOpponentBoardProps> = ({
  state,
  playerIndex,
  isCurrentTurn,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const player = state.players[playerIndex];
  const plantedCount = Object.values(player.cells).filter((c) => c.tile !== null).length;

  return (
    <article
      aria-label={pt ? `Jardim de ${player.name}` : `${player.name}'s garden`}
      className={`surface-card rounded-2xl border p-2.5 space-y-1.5 transition-all ${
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
          {player.passed && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-200">
              {pt ? 'Passou' : 'Passed'}
            </span>
          )}
        </div>
        <span
          className="text-xs font-extrabold px-2 py-0.5 rounded-full shrink-0"
          style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-primary)' }}
        >
          {player.score} pts
        </span>
      </div>

      <div className="flex items-center gap-2">
        <svg viewBox="-95 -80 190 160" className="w-28 h-20 shrink-0 rounded-xl bg-black/25 border border-white/10">
          {Object.values(player.cells).map((cell) => {
            const { x, y } = axialToPixel(cell.q, cell.r, MINI_R);
            const fill = cell.feature
              ? '#fbbf24'
              : cell.tile
                ? QG_COLOR_VISUALS[cell.tile.color].bg
                : 'rgba(148,163,184,0.22)';
            return (
              <polygon
                key={cell.key}
                points={miniHexPoints(x, y, MINI_R - 1)}
                fill={fill}
                stroke="rgba(15,23,42,0.8)"
                strokeWidth="0.9"
              />
            );
          })}
        </svg>

        <div className="text-[11px] space-y-0.5 min-w-0" style={{ color: 'var(--text-secondary)' }}>
          <div>🌿 {pt ? `Plantados: ${plantedCount}` : `Planted: ${plantedCount}`}</div>
          <div>🧰 {pt ? `Armazém: ${player.storageTiles.length}` : `Stored: ${player.storageTiles.length}`}</div>
          <div>🃏 {pt ? `Curingas: ${player.jokers}` : `Jokers: ${player.jokers}`}</div>
          <div>🏛️ {pt ? `Expansões: ${player.unlockedDocks.length}/5` : `Expansions: ${player.unlockedDocks.length}/5`}</div>
        </div>
      </div>
    </article>
  );
};
