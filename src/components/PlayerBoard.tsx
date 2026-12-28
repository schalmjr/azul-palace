import React from 'react';
import type { DraftTarget, GameState, PlayerState } from '../types/game';
import { getBoard, getPrintedColor, isCrystalVariant } from '../engine/boards';
import { WALL_SIZE } from '../engine/constants';
import { previewDraftMove, scoreWallPlacement } from '../engine/rules';
import { useLocale } from '../i18n';
import { AzulejoTile } from './AzulejoTile';
import type { SelectedDraft } from './FactoryArea';

interface PlayerBoardProps {
  state: GameState;
  player: PlayerState;
  playerIndex: number;
  isActiveTurn: boolean;
  interactive: boolean;
  selected: SelectedDraft | null;
  coachTarget?: DraftTarget | null;
  onPlaceTarget: (target: DraftTarget) => void;
  onChooseWallCol?: (col: number) => void;
  compact?: boolean;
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
  selected,
  coachTarget,
  onPlaceTarget,
  onChooseWallCol,
  compact = false,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const board = getBoard(state.variant);
  const tileSize = compact ? 'sm' : 'md';
  const wallChoice =
    state.phase === 'wall_choice' && state.pendingWallChoice?.playerIndex === playerIndex
      ? state.pendingWallChoice
      : null;

  const floorPreview =
    interactive && selected
      ? previewDraftMove(state, playerIndex, {
          source: selected.source,
          color: selected.color,
          target: { kind: 'floor' },
        })
      : null;

  return (
    <div
      className={`surface-board rounded-2xl p-3 sm:p-4 shadow-xl transition-all ${
        isActiveTurn ? 'ring-2 ring-amber-400/70' : ''
      }`}
    >
      {/* Player Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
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
        </div>

        <div className="flex items-center gap-2">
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

      {/* Gray Wall Placement Banner (Variant Mode) */}
      {wallChoice && (
        <div
          className="mb-3 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-2"
          style={{
            background: 'rgba(234, 179, 8, 0.14)',
            borderColor: 'var(--accent-primary)',
            color: 'var(--text-primary)',
          }}
        >
          <span>
            {pt
              ? `${isCrystalVariant(state.variant) ? 'Mosaico de Cristal' : 'Parede Cinza'}: escolha uma coluna destacada na Linha ${wallChoice.row + 1} para seu azulejo!`
              : `${isCrystalVariant(state.variant) ? 'Crystal Mosaic' : 'Gray Wall'}: pick a highlighted column in Row ${wallChoice.row + 1} for your tile!`}
          </span>
          <AzulejoTile color={wallChoice.color} size="sm" />
        </div>
      )}

      {/* Main Split: Pattern Lines (left) + Arrow + 5x5 Wall (right) */}
      <div className="flex items-center justify-center gap-2 sm:gap-3.5 overflow-x-auto py-1">
        {/* Pattern Lines (5 rows, right-aligned) */}
        <div className="flex flex-col gap-1.5 sm:gap-2">
          {player.patternLines.map((line, row) => {
            const preview =
              interactive && selected
                ? previewDraftMove(state, playerIndex, {
                    source: selected.source,
                    color: selected.color,
                    target: { kind: 'line', row },
                  })
                : null;

            const isLegalTarget = Boolean(preview?.legal);
            const isCoachRow = coachTarget?.kind === 'line' && coachTarget.row === row;
            const reasonText =
              preview && !preview.legal && preview.illegalReason
                ? (pt ? ILLEGAL_REASON_PT : ILLEGAL_REASON_EN)[preview.illegalReason]
                : null;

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
                className="flex items-center justify-end gap-1.5"
              >
                {/* Live ghost preview badge (points or overflow warning or blocked reason) */}
                <div className="min-w-[2.6rem] sm:min-w-[3.4rem] flex justify-end">
                  {preview && isLegalTarget && (
                    <div className="flex flex-col items-end leading-tight">
                      {preview.completesLine && (
                        <span className="text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                          +{preview.estimatedWallPoints}
                        </span>
                      )}
                      {preview.overflowToFloor > 0 && (
                        <span className="text-[10px] font-bold text-rose-400 mt-0.5">
                          +{preview.overflowToFloor}↘
                        </span>
                      )}
                    </div>
                  )}
                  {reasonText && (
                    <span
                      className="text-[9px] sm:text-[10px] text-right leading-tight max-w-[4.5rem] hidden sm:inline"
                      style={{ color: 'var(--text-muted)' }}
                      title={reasonText}
                    >
                      ✕
                    </span>
                  )}
                </div>

                {/* Clickable Pattern Line Row */}
                <button
                  type="button"
                  disabled={!isLegalTarget}
                  onClick={() => isLegalTarget && onPlaceTarget({ kind: 'line', row })}
                  title={reasonText ?? `${pt ? 'Linha' : 'Row'} ${row + 1} (${line.count}/${line.capacity})`}
                  aria-label={`${pt ? 'Linha de Padrão' : 'Pattern Line'} ${row + 1}: ${line.count} / ${line.capacity}`}
                  className={`flex items-center gap-1 sm:gap-1.5 p-1 rounded-xl border transition-all ${
                    isLegalTarget
                      ? 'border-amber-400/80 bg-amber-500/12 hover:bg-amber-500/22 cursor-pointer scale-[1.01]'
                      : selected && interactive
                        ? 'border-transparent opacity-45 cursor-not-allowed'
                        : 'border-transparent'
                  } ${isCoachRow && isLegalTarget ? 'animate-pulse-ring ring-2 ring-amber-400' : ''}`}
                >
                  {/* Render slots from left to right; Azul fills pattern lines from RIGHT to LEFT */}
                  {Array.from({ length: line.capacity }, (_, slotIdx) => {
                    const rightOffset = line.capacity - 1 - slotIdx;
                    const hasExisting = rightOffset < line.count && line.color !== null;
                    const willFillGhost =
                      !hasExisting &&
                      isLegalTarget &&
                      preview !== null &&
                      selected !== null &&
                      rightOffset < line.count + preview.placedOnLine;

                    return (
                      <div
                        key={slotIdx}
                        className="rounded-lg flex items-center justify-center p-0.5"
                        style={{
                          background: 'var(--bg-slot)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {hasExisting && line.color ? (
                          <AzulejoTile color={line.color} size={tileSize} />
                        ) : willFillGhost && selected ? (
                          <div className="opacity-65 ring-1 ring-amber-300 rounded-lg">
                            <AzulejoTile color={selected.color} size={tileSize} />
                          </div>
                        ) : (
                          <span
                            className={
                              compact
                                ? 'w-7 h-7 sm:w-8 sm:h-8 block'
                                : 'w-9 h-9 sm:w-11 sm:h-11 block'
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </button>
              </div>
            );
          })}
        </div>

        {/* Row → Wall Flow Arrows */}
        <div className="flex flex-col gap-1.5 sm:gap-2 select-none" aria-hidden="true">
          {player.patternLines.map((line, r) => {
            const full = line.count === line.capacity;
            return (
              <div
                key={r}
                className={`flex items-center justify-center font-bold text-xs sm:text-sm ${
                  compact ? 'h-9 sm:h-10' : 'h-11 sm:h-13'
                }`}
                style={{ color: full ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              >
                →
              </div>
            );
          })}
        </div>

        {/* 5x5 Royal Palace Wall */}
        <div className="flex flex-col gap-1.5 sm:gap-2">
          {Array.from({ length: WALL_SIZE }, (_, row) => (
            <div key={row} className="flex items-center gap-1 sm:gap-1.5 p-1">
              {Array.from({ length: WALL_SIZE }, (_, col) => {
                const placed = player.wall[row][col];
                const guideColor = getPrintedColor(state.variant, row, col);
                const doubles = guideColor !== null && board.printedMultiplier === 2;
                const isChoiceTarget =
                  wallChoice !== null && wallChoice.row === row && wallChoice.legalCols.includes(col);

                const choicePts = isChoiceTarget ? scoreWallPlacement(player.wall, row, col, state.variant).points : 0;

                if (isChoiceTarget && onChooseWallCol && wallChoice) {
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => onChooseWallCol(col)}
                      className="relative rounded-lg p-0.5 ring-2 ring-amber-400 animate-pulse-ring cursor-pointer"
                      style={{ background: 'rgba(234,179,8,0.18)' }}
                      aria-label={`${pt ? 'Colocar na Linha' : 'Place at Row'} ${row + 1}, ${pt ? 'Coluna' : 'Col'} ${col + 1} (+${choicePts})`}
                    >
                      <AzulejoTile color={wallChoice.color} size={tileSize} ghost />
                      <span className="absolute -top-2 -right-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 shadow">
                        +{choicePts}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={col}
                    className="relative rounded-lg flex items-center justify-center p-0.5"
                    style={{
                      background: 'var(--bg-slot)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {placed ? (
                      <AzulejoTile color={placed} size={tileSize} animatePop />
                    ) : guideColor ? (
                      <AzulejoTile color={guideColor} size={tileSize} ghost />
                    ) : (
                      <span
                        className={`flex items-center justify-center text-[10px] ${
                          compact ? 'w-7 h-7 sm:w-8 sm:h-8' : 'w-9 h-9 sm:w-11 sm:h-11'
                        }`}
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

      {/* Floor Line (7 penalty slots) */}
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
        className="mt-3 pt-3 border-t"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Linha do Chão (Penalidades)' : 'Floor Line (Penalties)'}
          </span>
          {interactive && selected && (
            <button
              type="button"
              onClick={() => onPlaceTarget({ kind: 'floor' })}
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                coachTarget?.kind === 'floor'
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-rose-500/50 bg-rose-500/12 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              {pt
                ? `Enviar ao Chão (-${floorPreview?.floorPenaltyDelta ?? 0} pts)`
                : `Drop to Floor (-${floorPreview?.floorPenaltyDelta ?? 0} pts)`}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {board.floorPenalties.map((pen, idx) => {
            const item = player.floor[idx];
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5 shrink-0">
                <span className="text-[10px] font-bold text-rose-400">{pen}</span>
                <div
                  className="rounded-lg flex items-center justify-center p-0.5"
                  style={{
                    background: 'var(--bg-slot)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {item ? (
                    <AzulejoTile color={item} size="sm" animatePop />
                  ) : (
                    <span className="w-7 h-7 sm:w-8 sm:h-8 block" />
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
