import React, { useEffect, useState } from 'react';
import type { DraftTarget, GameState, PlayerState, Tile, TileColor } from '../types/game';
import { getBoard, getPrintedColor, isCrystalVariant } from '../engine/boards';
import { WALL_SIZE } from '../engine/constants';
import { getDoubleMarkerColor, previewDraftMove, scoreWallPlacement } from '../engine/rules';
import { TILE_LABELS, useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import type { SelectedDraft } from './FactoryArea';
import { spots } from './TileFlights';

interface PlayerBoardProps {
  state: GameState;
  player: PlayerState;
  playerIndex: number;
  isActiveTurn: boolean;
  interactive: boolean;
  canChooseWall?: boolean;
  selected: SelectedDraft | null;
  coachTarget?: DraftTarget | null;
  onPlaceTarget: (target: DraftTarget) => void;
  onChooseWallCol?: (col: number, useDouble?: boolean) => void;
  onChooseDouble?: (row: number | null) => void;
  compact?: boolean;
  /** Phones: name and score in the board's empty corner, when the player cards make way for a second board */
  showCorner?: boolean;
}

const ILLEGAL_REASON_EN: Record<string, string> = {
  wall_has_color: 'Color already on wall',
  different_color: 'Line holds another color',
  line_full: 'Line is already full',
  no_wall_col: 'No valid column left',
};

const ILLEGAL_REASON_PT: Record<string, string> = {
  wall_has_color: 'Cor já está na parede',
  different_color: 'Linha tem outra cor',
  line_full: 'Linha já completa',
  no_wall_col: 'Sem coluna disponível',
};

export const PlayerBoard: React.FC<PlayerBoardProps> = ({
  state,
  player,
  playerIndex,
  isActiveTurn,
  interactive,
  canChooseWall = true,
  selected,
  coachTarget,
  onPlaceTarget,
  onChooseWallCol,
  onChooseDouble,
  compact = false,
  showCorner = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const board = getBoard(state.variant);
  const wallChoice =
    canChooseWall && state.phase === 'wall_choice' && state.pendingWallChoice?.playerIndex === playerIndex
      ? state.pendingWallChoice
      : null;
  const doubleChoice =
    canChooseWall && state.phase === 'double_choice' && state.pendingDoubleChoice?.playerIndex === playerIndex
      ? state.pendingDoubleChoice
      : null;

  const [useDoubleOnWall, setUseDoubleOnWall] = useState(false);
  useEffect(() => {
    setUseDoubleOnWall(false);
  }, [wallChoice?.row, state.actionCounter]);

  const canClaimMarkerForCol = (col: number): TileColor | null => {
    if (!wallChoice || player.usedDoubleMarker || !state.doubleMarkers) return null;
    const mc = getDoubleMarkerColor(state.variant, wallChoice.row, col, wallChoice.color);
    return mc && state.doubleMarkers.includes(mc) ? mc : null;
  };
  const anyDoubleCol = wallChoice ? wallChoice.legalCols.some((c) => canClaimMarkerForCol(c) !== null) : false;

  const floorPreview =
    interactive && selected
      ? previewDraftMove(state, playerIndex, {
          source: selected.source,
          color: selected.color,
          ...(selected.withJokers && { withJokers: true }),
          target: { kind: 'floor' },
        })
      : null;

  return (
    <div
      className={`surface-board board-fit rounded-2xl shadow-xl transition-shadow ${compact ? 'board-fit-compact p-2' : 'p-3 sm:p-4'} ${
        isActiveTurn ? 'ring-2 ring-amber-400/70' : ''
      }`}
    >
      {/* Player Header (phones show the name and score in the player cards) */}
      {!compact && (
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: isActiveTurn ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            />
            <h3 className="text-base sm:text-lg font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {player.name}
            </h3>
            {player.isAI && (
              <span
                className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded"
                style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-muted)' }}
              >
                AI
              </span>
            )}
            {player.hasFirstMarker && (
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: 'rgba(234, 179, 8, 0.2)', color: 'var(--accent-primary)' }}
              >
                {pt ? '1º Próx. Rodada' : '1st Next Round'}
              </span>
            )}
            {state.expansions?.doubleScoreMarkers && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                  player.usedDoubleMarker ? 'opacity-45 line-through' : ''
                }`}
                style={{
                  background: player.usedDoubleMarker ? 'var(--bg-slot)' : 'rgba(234, 179, 8, 0.16)',
                  borderColor: player.usedDoubleMarker ? 'var(--border-subtle)' : 'var(--accent-primary)',
                  color: player.usedDoubleMarker ? 'var(--text-muted)' : 'var(--accent-primary)',
                }}
              >
                ×2 {player.usedDoubleMarker ? (pt ? 'Usado' : 'Used') : pt ? 'Pronto' : 'Ready'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-xs uppercase tracking-wider font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {pt ? 'Pontos' : 'Score'}
            </span>
            <span
              className="text-xl sm:text-2xl font-display font-bold px-2.5 py-0.5 rounded-xl"
              style={{ background: 'var(--bg-slot)', color: 'var(--accent-primary)' }}
            >
              {player.score}
            </span>
          </div>
        </div>
      )}

      {/* Double-Score Marker Choice Banner (works on desktop & phone) */}
      {doubleChoice && onChooseDouble && (
        <div
          className="mb-2 px-3 py-2 rounded-xl border space-y-2 text-xs sm:text-sm"
          style={{
            background: 'rgba(234, 179, 8, 0.16)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <strong className="font-bold">
              ×2{' '}
              {pt
                ? 'Usar Marcador de Pontuação em Dobro? (1× por partida)'
                : 'Claim a Double-Score Marker? (Once per match)'}
            </strong>
            <button
              type="button"
              onClick={() => onChooseDouble(null)}
              className="min-h-7 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
            >
              {pt ? 'Guardar ×2 para depois' : 'Save ×2 for later'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {doubleChoice.options.map((opt) => (
              <button
                key={opt.row}
                type="button"
                onClick={() => onChooseDouble(opt.row)}
                className="min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer hover:brightness-110 shadow-sm"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--text-primary)',
                }}
              >
                <AzulejoTile color={opt.color} size="xs" />
                <span>
                  {pt ? `L${opt.row + 1}` : `R${opt.row + 1}`} ({TILE_LABELS[locale][opt.markerColor]})
                </span>
                <span className="text-emerald-400">
                  +{opt.basePoints} → +{opt.doubledPoints}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wall Column Placement Banner (Gray / Crystal / Joker-only) + optional inline ×2 toggle */}
      {wallChoice && (!compact || anyDoubleCol) && (
        <div
          className="mb-2 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-2 flex-wrap"
          style={{
            background: 'rgba(234, 179, 8, 0.14)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          {!compact && (
            <span>
              {wallChoice.color === 'joker'
                ? pt
                  ? `Coringa: escolha qualquer espaço livre na Linha ${wallChoice.row + 1}!`
                  : `Joker: pick any open space in Row ${wallChoice.row + 1}!`
                : pt
                  ? `${isCrystalVariant(state.variant) ? 'Mosaico de Cristal' : 'Parede Cinza'}: escolha uma coluna destacada na Linha ${wallChoice.row + 1}!`
                  : `${isCrystalVariant(state.variant) ? 'Crystal Mosaic' : 'Gray Wall'}: pick a highlighted column in Row ${wallChoice.row + 1}!`}
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            {anyDoubleCol && (
              <button
                type="button"
                aria-pressed={useDoubleOnWall}
                onClick={() => setUseDoubleOnWall((v) => !v)}
                className={`min-h-7 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                  useDoubleOnWall ? 'ring-2 ring-amber-400' : 'hover:bg-white/10'
                }`}
                style={{
                  background: useDoubleOnWall ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: useDoubleOnWall ? 'var(--accent-primary-ink)' : 'var(--accent-primary)',
                }}
              >
                {useDoubleOnWall
                  ? pt
                    ? '✓ Marcador ×2 Ativo'
                    : '✓ ×2 Marker Active'
                  : pt
                    ? '⚡ Usar Marcador ×2'
                    : '⚡ Use ×2 Marker'}
              </button>
            )}
            {!compact && (
              <AzulejoTile
                color={
                  (player.patternLines[wallChoice.row]?.jokerCount ?? 0) > 0 || wallChoice.color === 'joker'
                    ? 'joker'
                    : wallChoice.color
                }
                size="sm"
              />
            )}
          </div>
        </div>
      )}

      {/* Main Split: Pattern Lines (left) + Arrow + 5x5 Wall (right) */}
      <div className="board-fit-main relative flex items-center justify-center">
        {showCorner && (
          <div className="beside-opponent absolute left-0 top-0 max-w-24 text-xs font-bold leading-tight pointer-events-none">
            <div className="truncate" style={{ color: 'var(--text-primary)' }}>
              {player.name}
            </div>
            <div className="flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
              <span>{player.score} pts</span>
              {state.expansions?.doubleScoreMarkers && !player.usedDoubleMarker && (
                <span className="text-[9px] px-1 rounded bg-amber-400/20 text-amber-300">×2</span>
              )}
            </div>
          </div>
        )}
        {/* Pattern Lines (5 rows, right-aligned) */}
        <div className="board-fit-rows">
          {player.patternLines.map((line, row) => {
            const preview =
              interactive && selected
                ? previewDraftMove(state, playerIndex, {
                    source: selected.source,
                    color: selected.color,
                    ...(selected.withJokers && { withJokers: true }),
                    target: { kind: 'line', row },
                  })
                : null;

            const isLegalTarget = Boolean(preview?.legal);
            const isCoachRow = coachTarget?.kind === 'line' && coachTarget.row === row;
            const reasonText =
              preview && !preview.legal && preview.illegalReason
                ? (pt ? ILLEGAL_REASON_PT : ILLEGAL_REASON_EN)[preview.illegalReason]
                : null;

            const existingJokers = line.jokerCount ?? (line.color === 'joker' ? line.count : 0);
            const ghostJokers =
              isLegalTarget && preview ? Math.min(preview.jokerCount, line.capacity - line.count) : 0;

            // Live preview of the points this line would score and the tiles that wouldn't fit
            const scorePreview = preview && isLegalTarget && (
              <div className={`flex items-end leading-tight ${compact ? 'gap-0.5' : 'flex-col'}`}>
                {preview.completesLine && (
                  <span
                    className={`text-[10px] sm:text-[11px] font-bold rounded px-1.5 ${
                      compact ? 'bg-emerald-600 text-white' : 'py-0.5 bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    +{preview.estimatedWallPoints}
                  </span>
                )}
                {preview.overflowToFloor > 0 && (
                  <span
                    className={`text-[10px] font-bold ${
                      compact ? 'rounded px-1 bg-rose-600 text-white' : 'text-rose-400 mt-0.5'
                    }`}
                  >
                    +{preview.overflowToFloor}↘
                  </span>
                )}
              </div>
            );

            return (
              <div
                key={row}
                onDragOver={(e) => {
                  if (isLegalTarget) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }
                }}
                onDrop={(e) => {
                  if (!isLegalTarget) return;
                  e.preventDefault();
                  onPlaceTarget({ kind: 'line', row });
                }}
                className="board-fit-row flex items-center justify-end gap-1.5"
              >
                {!compact && (
                  <div className="min-w-[3.4rem] flex justify-end">
                    {scorePreview}
                    {reasonText && (
                      <span
                        className="text-[10px] text-right leading-tight"
                        style={{ color: 'var(--text-muted)' }}
                        title={reasonText}
                      >
                        ✕
                      </span>
                    )}
                  </div>
                )}

                {/* Clickable Pattern Line Row */}
                <button
                  type="button"
                  disabled={!isLegalTarget}
                  onClick={() => isLegalTarget && onPlaceTarget({ kind: 'line', row })}
                  title={reasonText ?? `${pt ? 'Linha' : 'Row'} ${row + 1} (${line.count}/${line.capacity})`}
                  aria-label={`${pt ? 'Linha de Padrão' : 'Pattern Line'} ${row + 1}: ${line.count} / ${line.capacity}`}
                  className={`board-fit-slots relative rounded-xl border transition-colors ${
                    isLegalTarget
                      ? 'border-amber-400/80 bg-amber-500/12 hover:bg-amber-500/22 cursor-pointer'
                      : selected && interactive
                        ? 'border-transparent opacity-45 cursor-not-allowed'
                        : 'border-transparent'
                  } ${isCoachRow && isLegalTarget ? 'animate-pulse-ring ring-2 ring-amber-400' : ''}`}
                >
                  {compact && scorePreview && (
                    <span className={`absolute z-10 ${row === WALL_SIZE - 1 ? 'left-0 -top-2' : 'right-full mr-1'}`}>
                      {scorePreview}
                    </span>
                  )}
                  {/* Render slots from left to right; Azul fills pattern lines from RIGHT to LEFT, Jokers rightmost */}
                  {Array.from({ length: line.capacity }, (_, slotIdx) => {
                    const rightOffset = line.capacity - 1 - slotIdx;
                    const hasExisting = rightOffset < line.count && line.color !== null;
                    const existingTile: Tile | null = hasExisting
                      ? rightOffset < existingJokers
                        ? 'joker'
                        : line.color
                      : null;
                    const willFillGhost =
                      !hasExisting &&
                      isLegalTarget &&
                      preview !== null &&
                      selected !== null &&
                      rightOffset < line.count + preview.placedOnLine;
                    const ghostTile: Tile | null = willFillGhost && selected
                      ? rightOffset < line.count + ghostJokers
                        ? 'joker'
                        : selected.color
                      : null;

                    return (
                      <div
                        key={slotIdx}
                        data-spot={spots.line(playerIndex, row, rightOffset)}
                        className="board-cell"
                        style={{
                          background: 'var(--bg-slot)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {existingTile ? (
                          <AzulejoTile color={existingTile} size="fill" />
                        ) : ghostTile ? (
                          <div className="flex w-full h-full opacity-65 ring-1 ring-amber-300 rounded-lg">
                            <AzulejoTile color={ghostTile} size="fill" />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </button>
              </div>
            );
          })}
        </div>

        {/* Row → Wall Flow Arrows */}
        <div className="board-fit-rows select-none" aria-hidden="true">
          {player.patternLines.map((line, r) => {
            const full = line.count === line.capacity;
            return (
              <div
                key={r}
                className="board-fit-row flex items-center justify-center font-bold text-xs sm:text-sm"
                style={{ color: full ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              >
                →
              </div>
            );
          })}
        </div>

        {/* 5x5 Royal Palace Wall */}
        <div className="board-fit-rows">
          {Array.from({ length: WALL_SIZE }, (_, row) => (
            <div key={row} className="board-fit-row board-fit-slots border border-transparent">
              {Array.from({ length: WALL_SIZE }, (_, col) => {
                const placed = player.wall[row][col];
                const guideColor = getPrintedColor(state.variant, row, col);
                const doubles = guideColor !== null && board.printedMultiplier === 2;
                const isChoiceTarget =
                  wallChoice !== null && wallChoice.row === row && wallChoice.legalCols.includes(col);

                const choicePts = isChoiceTarget ? scoreWallPlacement(player.wall, row, col, state.variant).points : 0;

                if (isChoiceTarget && onChooseWallCol && wallChoice) {
                  const colMarker = canClaimMarkerForCol(col);
                  const willDouble = useDoubleOnWall && colMarker !== null;
                  const displayPts = willDouble ? choicePts * 2 : choicePts;
                  const choiceTile: Tile =
                    (player.patternLines[wallChoice.row]?.jokerCount ?? 0) > 0 || wallChoice.color === 'joker'
                      ? 'joker'
                      : wallChoice.color;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onChooseWallCol(col, willDouble)}
                      className="board-cell relative ring-2 ring-amber-400 animate-pulse-ring cursor-pointer"
                      style={{ background: willDouble ? 'rgba(234,179,8,0.34)' : 'rgba(234,179,8,0.18)' }}
                      aria-label={`${pt ? 'Colocar na Linha' : 'Place at Row'} ${row + 1}, ${pt ? 'Coluna' : 'Col'} ${col + 1} (+${displayPts})`}
                    >
                      <AzulejoTile color={choiceTile} size="fill" ghost />
                      <span
                        className={`absolute -top-2 -right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow whitespace-nowrap ${
                          willDouble ? 'bg-amber-400 text-slate-950' : 'bg-emerald-500 text-slate-950'
                        }`}
                      >
                        +{displayPts}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={col}
                    data-spot={spots.wall(playerIndex, row, col)}
                    className="relative board-cell"
                    style={{
                      background: 'var(--bg-slot)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {placed ? (
                      <AzulejoTile color={placed} size="fill" animatePop />
                    ) : guideColor ? (
                      <AzulejoTile color={guideColor} size="fill" ghost />
                    ) : (
                      <span
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        ✦
                      </span>
                    )}
                    {doubles && (
                      <span className="absolute -top-1.5 -right-1.5 text-[9px] font-bold leading-none px-1 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow">
                        ×2
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Floor Line (optional 0-penalty Shield + 7 penalty slots) */}
      <div
        onDragOver={(e) => {
          if (interactive && selected) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }
        }}
        onDrop={(e) => {
          if (interactive && selected) {
            e.preventDefault();
            onPlaceTarget({ kind: 'floor' });
          }
        }}
        className={`border-t ${compact ? 'mt-1.5 pt-1.5 flex items-center justify-between gap-2' : 'mt-3 pt-3'}`}
        aria-label={pt ? 'Linha do Chão (Penalidades)' : 'Floor Line (Penalties)'}
        role="group"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className={`flex items-center justify-between gap-2 ${compact ? 'floor-action order-last flex-1 justify-end min-w-0' : 'mb-1.5 min-h-7'}`}>
          {!(compact && interactive && selected) && (
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {compact ? (pt ? 'Chão' : 'Floor') : pt ? 'Linha do Chão (Penalidades)' : 'Floor Line (Penalties)'}
            </span>
          )}
          {interactive && selected && (
            <button
              type="button"
              onClick={() => onPlaceTarget({ kind: 'floor' })}
              className={`text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${compact ? 'self-stretch w-full px-1' : 'px-2.5 py-1'} ${
                coachTarget?.kind === 'floor'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-rose-500/50 bg-rose-500/12 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              {(() => {
                const pen = floorPreview?.floorPenaltyDelta ?? 0;
                const penText = pen > 0 ? `-${pen}` : '0';
                return compact
                  ? `${pt ? 'Chão' : 'Floor'} ${penText}`
                  : pt
                    ? `Enviar ao Chão (${penText} pts)`
                    : `Drop to Floor (${penText} pts)`;
              })()}
            </button>
          )}
        </div>

        <div className={`flex items-center ${compact ? 'gap-0.5' : 'gap-1.5'}`}>
          {player.floorShield !== undefined && (
            <div
              className="flex flex-col items-center gap-0.5 shrink-0"
              title={
                pt
                  ? 'Escudo de Chão (Fábrica Especial): absorve 1 item do Chão sem penalidade nesta rodada.'
                  : 'Floor Shield (Special Factory): absorbs 1 Floor item at 0 penalty this round.'
              }
            >
              {!compact && <span className="text-[10px] font-bold text-emerald-400">🛡0</span>}
              <div
                data-spot={spots.floorShield(playerIndex)}
                className="board-cell board-cell-floor"
                style={{
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1.5px solid #10b981',
                }}
              >
                {player.floorShield !== 'ready' ? (
                  <AzulejoTile color={player.floorShield} size="fill" animatePop />
                ) : (
                  <span className="text-[10px] font-bold text-emerald-400">🛡0</span>
                )}
              </div>
            </div>
          )}

          {board.floorPenalties.map((pen, idx) => {
            const item = player.floor[idx];
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5 shrink-0">
                {!compact && <span className="text-[10px] font-bold text-rose-400">{pen}</span>}
                <div
                  data-spot={spots.floor(playerIndex, idx)}
                  className="board-cell board-cell-floor"
                  style={{
                    background: 'var(--bg-slot)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {item ? (
                    <AzulejoTile color={item} size="fill" animatePop />
                  ) : (
                    compact && <span className="text-[10px] font-bold text-rose-400">{pen}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
