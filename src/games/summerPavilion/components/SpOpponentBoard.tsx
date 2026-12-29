import React from 'react';
import { getWildColorForRound, SP_TILE_COLORS } from '../board';
import { countTileColors } from '../rules';
import type { SpBoardSide, SpPlayer } from '../types';
import { SP_COLOR_VISUALS, SpStartPlayerToken } from './SpDiamondTile';
import { SpPavilionBoard } from './SpPavilionBoard';

interface SpOpponentBoardProps {
  player: SpPlayer;
  boardSide: SpBoardSide;
  round: number;
  isCurrentTurn: boolean;
  pt: boolean;
}

export const SpOpponentBoard: React.FC<SpOpponentBoardProps> = ({
  player,
  boardSide,
  round,
  isCurrentTurn,
  pt,
}) => {
  const wild = getWildColorForRound(round);
  const poolCounts = countTileColors(player.pool);
  const presentColors = SP_TILE_COLORS.filter((c) => poolCounts[c] > 0);

  return (
    <div
      className={`surface-card rounded-2xl p-2.5 sm:p-3 space-y-2 transition-all ${
        isCurrentTurn ? 'ring-2 ring-amber-400 shadow-lg' : ''
      }`}
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-base leading-none" aria-hidden="true">
            {player.avatar}
          </span>
          <strong className="text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
            {player.name}
          </strong>
          {player.hasFirstPlayerToken && <SpStartPlayerToken size="sm" />}
          {player.passed && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-200">
              {pt ? 'Passou' : 'Passed'}
            </span>
          )}
        </div>
        <span
          className="text-xs sm:text-sm font-extrabold px-2 py-0.5 rounded-full shrink-0"
          style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
        >
          {player.score} pts
        </span>
      </div>

      {/* Opponent tile pool summary */}
      <div className="flex items-center flex-wrap gap-1 min-h-[22px]">
        {presentColors.length === 0 ? (
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {player.cornerStorage.length > 0
              ? pt
                ? `${player.cornerStorage.length} guardada(s) nos cantos`
                : `${player.cornerStorage.length} stored in corners`
              : pt
                ? 'Sem peças na mão'
                : 'No tiles in hand'}
          </span>
        ) : (
          presentColors.map((color) => {
            const vis = SP_COLOR_VISUALS[color];
            return (
              <span
                key={color}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border"
                style={{
                  background: vis.bg,
                  color: vis.ink,
                  borderColor: color === wild ? '#fde047' : vis.border,
                }}
              >
                {color === wild ? '★' : ''}
                {poolCounts[color]}
              </span>
            );
          })
        )}
      </div>

      {/* Live compact 7-star SVG board */}
      <div className="max-w-[230px] mx-auto">
        <SpPavilionBoard player={player} boardSide={boardSide} compact pt={pt} />
      </div>
    </div>
  );
};
