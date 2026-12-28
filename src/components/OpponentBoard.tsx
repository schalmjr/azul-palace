import React from 'react';
import type { GameState } from '../types/game';
import { getBoard, getPrintedColor } from '../engine/boards';
import { WALL_SIZE } from '../engine/constants';
import { useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import { spots } from './TileFlights';

interface OpponentBoardProps {
  state: GameState;
  playerIndex: number;
}

/** Another player's whole board, read-only and small enough to sit above your own on a phone. */
export const OpponentBoard: React.FC<OpponentBoardProps> = ({ state, playerIndex }) => {
  const pt = useLocale() === 'pt-BR';
  const player = state.players[playerIndex];
  const board = getBoard(state.variant);
  const isTurn = playerIndex === state.activePlayerIndex && state.phase === 'drafting';

  return (
    <section
      data-spot={spots.player(playerIndex)}
      aria-label={pt ? `Tabuleiro de ${player.name}` : `${player.name}'s board`}
      className={`opponent-board surface-board rounded-2xl ${isTurn ? 'ring-2 ring-amber-400/70' : ''}`}
    >
      <div className="opponent-board-rows">
        {player.patternLines.map((line, row) => (
          <div key={row} className="opponent-board-row">
            <div className="opponent-board-line">
              {Array.from({ length: line.capacity }, (_, slot) => {
                const fromRight = line.capacity - 1 - slot;
                return (
                  <div key={slot} data-spot={spots.line(playerIndex, row, fromRight)} className="board-cell">
                    {line.color && fromRight < line.count && <AzulejoTile color={line.color} size="fill" />}
                  </div>
                );
              })}
            </div>
            <span
              aria-hidden="true"
              className="text-[9px] font-bold text-center"
              style={{ color: line.count === line.capacity ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            >
              →
            </span>
            {Array.from({ length: WALL_SIZE }, (_, col) => {
              const placed = player.wall[row][col];
              const printed = getPrintedColor(state.variant, row, col);
              const doubles = printed !== null && board.printedMultiplier === 2;
              return (
                <div
                  key={col}
                  data-spot={spots.wall(playerIndex, row, col)}
                  className={`board-cell ${doubles ? 'opponent-board-double' : ''}`}
                >
                  {placed ? (
                    <AzulejoTile color={placed} size="fill" animatePop />
                  ) : (
                    printed && <AzulejoTile color={printed} size="fill" ghost />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex-1 min-w-0 self-stretch flex flex-col justify-between">
        <div className="min-w-0 leading-tight">
          <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
            {player.name}
          </div>
          <div className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
            {player.score} pts
          </div>
        </div>
        <div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Chão' : 'Floor'}
          </div>
          <div className="opponent-board-floor">
            {board.floorPenalties.map((penalty, slot) => {
              const item = player.floor[slot];
              return (
                <div key={slot} data-spot={spots.floor(playerIndex, slot)} className="board-cell">
                  {item ? (
                    <AzulejoTile color={item} size="fill" animatePop />
                  ) : (
                    <span className="text-[8px] font-bold leading-none text-rose-400">{penalty}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
