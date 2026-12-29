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
  desktop?: boolean;
  onInspect?: () => void;
}

/** Another player's whole board, read-only and sized to sit alongside yours on phone or desktop. */
export const OpponentBoard: React.FC<OpponentBoardProps> = ({ state, playerIndex, desktop = false, onInspect }) => {
  const pt = useLocale() === 'pt-BR';
  const player = state.players[playerIndex];
  const board = getBoard(state.variant);
  const isTurn =
    playerIndex === state.activePlayerIndex &&
    (state.phase === 'drafting' ||
      state.phase === 'factory_split' ||
      state.phase === 'double_choice' ||
      state.phase === 'wall_choice');

  return (
    <section
      data-spot={spots.player(playerIndex)}
      aria-label={pt ? `Tabuleiro de ${player.name}` : `${player.name}'s board`}
      className={`opponent-board ${desktop ? 'opponent-board-desktop' : ''} surface-board rounded-2xl ${
        isTurn ? 'ring-2 ring-amber-400/70' : ''
      }`}
    >
      <div className="opponent-board-rows">
        {player.patternLines.map((line, row) => {
          const jokers = line.jokerCount ?? (line.color === 'joker' ? line.count : 0);
          return (
            <div key={row} className="opponent-board-row">
              <div className="opponent-board-line">
                {Array.from({ length: line.capacity }, (_, slot) => {
                  const fromRight = line.capacity - 1 - slot;
                  const slotTile =
                    line.color && fromRight < line.count
                      ? fromRight < jokers
                        ? 'joker'
                        : line.color
                      : null;
                  return (
                    <div key={slot} data-spot={spots.line(playerIndex, row, fromRight)} className="board-cell">
                      {slotTile && <AzulejoTile color={slotTile} size="fill" />}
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
          );
        })}
      </div>

      <div className="flex-1 min-w-0 self-stretch flex flex-col justify-between">
        <div className="min-w-0 leading-tight">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              {isTurn && <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" aria-hidden="true" />}
              <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {player.name}
              </span>
            </div>
            {desktop && onInspect && (
              <button
                type="button"
                onClick={onInspect}
                title={pt ? `Ampliar tabuleiro de ${player.name}` : `Focus ${player.name}'s board`}
                aria-label={pt ? `Ampliar tabuleiro de ${player.name}` : `Focus ${player.name}'s board`}
                className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border hover:bg-white/10 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                🔍
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold mt-0.5" style={{ color: 'var(--accent-primary)' }}>
            <span>{player.score} pts</span>
            {player.hasFirstMarker && (
              <span className="text-[10px] text-amber-300" title={pt ? '1º na próxima rodada' : '1st next round'}>
                ①
              </span>
            )}
            {state.expansions?.doubleScoreMarkers && !player.usedDoubleMarker && (
              <span className="text-[9px] px-1 rounded bg-amber-400/20 text-amber-300">×2</span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Chão' : 'Floor'}
          </div>
          <div className="opponent-board-floor">
            {player.floorShield !== undefined && (
              <div
                data-spot={spots.floorShield(playerIndex)}
                className="board-cell"
                style={{ background: 'rgba(16, 185, 129, 0.14)', borderColor: '#10b981' }}
                title={pt ? 'Escudo de Chão (0 pts)' : 'Floor Shield (0 pts)'}
              >
                {player.floorShield !== 'ready' ? (
                  <AzulejoTile color={player.floorShield} size="fill" animatePop />
                ) : (
                  <span className="text-[8px] font-bold leading-none text-emerald-400">🛡0</span>
                )}
              </div>
            )}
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
