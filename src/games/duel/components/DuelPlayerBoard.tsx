import React from 'react';
import { useLocale } from '../../../i18n';
import {
  DUEL_BROKEN_SLOT_PENALTIES,
  DUEL_DOME_SLOTS,
  DUEL_GRID_SIZE,
  DUEL_SPECIAL_ROW_POINTS,
  rotateDomeCells,
} from '../plates';
import {
  canPlaceOnDuelLine,
  computeDuelPlacementScore,
  findBonusChipsToComplete,
  getLegalDuelActions,
} from '../rules';
import type {
  DuelAction,
  DuelDomePlateDef,
  DuelGameState,
  DuelPlayer,
  DuelRotation,
} from '../types';
import type { DuelSelectedDraft } from './DuelFactories';
import { DuelBonusChipBadge, DuelFirstPlayerBadge, DuelTile } from './DuelTile';

interface DuelPlayerBoardProps {
  state: DuelGameState;
  player: DuelPlayer;
  interactivePlay: boolean;
  selectedDraft: DuelSelectedDraft | null;
  coachAction: DuelAction | null;
  /** Non-null when installing a Dome-Plate (`setup_dome` with selected plate OR `place_dome`). */
  placingDomePlate: DuelDomePlateDef | null;
  placingRotation: DuelRotation;
  onRotateDome: () => void;
  onPlaceDomeSlot: (slotIndex: number) => void;
  onPlaceDraftLine: (targetLine: number | 'broken') => void;
  onSelectTilingCol: (colIndex: number) => void;
  onPass: () => void;
}

export const DuelPlayerBoard: React.FC<DuelPlayerBoardProps> = ({
  state,
  player,
  interactivePlay,
  selectedDraft,
  coachAction,
  placingDomePlate,
  placingRotation,
  onRotateDome,
  onPlaceDomeSlot,
  onPlaceDraftLine,
  onSelectTilingCol,
  onPass,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const canPassNow =
    interactivePlay && getLegalDuelActions(state).some((a) => a.kind === 'pass');
  const coachPass = coachAction?.kind === 'pass';
  const coachLine =
    coachAction && (coachAction.kind === 'draft_sun' || coachAction.kind === 'draft_moon')
      ? coachAction.targetLine
      : null;

  const isTilingForMe =
    state.phase === 'tiling_choice' &&
    state.pendingTiling &&
    state.players[state.pendingTiling.playerIndex].id === player.id;

  const rotatedPreview = placingDomePlate
    ? rotateDomeCells(placingDomePlate.cells, placingRotation)
    : null;

  return (
    <section
      aria-label={pt ? `Cúpula de ${player.name}` : `${player.name}'s Palace Ceiling`}
      className="surface-card rounded-2xl border p-3 sm:p-4 space-y-3"
      style={{ borderColor: interactivePlay || placingDomePlate ? 'var(--border-strong)' : 'var(--border-subtle)' }}
    >
      {/* Player Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 shadow"
            style={{ background: player.accentColor, color: '#0f172a' }}
            aria-hidden="true"
          >
            {player.avatar}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <strong className="text-sm sm:text-base truncate" style={{ color: 'var(--text-primary)' }}>
                {player.name}
              </strong>
              {player.hasFirstPlayerToken && <DuelFirstPlayerBadge compact />}
              {player.passed && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-slate-200">
                  {pt ? 'Passou' : 'Passed'}
                </span>
              )}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {pt
                ? `Cúpulas: ${player.domes.filter(Boolean).length}/9 · Fichas Bônus: ${player.bonusChips.length}`
                : `Domes: ${player.domes.filter(Boolean).length}/9 · Bonus Chips: ${player.bonusChips.length}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canPassNow && (
            <button
              type="button"
              onClick={onPass}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:brightness-110 ${
                coachPass ? 'ring-2 ring-cyan-300 animate-pulse' : ''
              }`}
              style={{
                background: 'var(--bg-surface-alt)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--text-primary)',
              }}
            >
              ⏭ {pt ? 'Passar Rodada' : 'Pass Round'}
            </button>
          )}
          <span
            className="text-sm sm:text-base font-extrabold px-3 py-1 rounded-full shrink-0"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {player.score} pts
          </span>
        </div>
      </div>

      {/* Dome Placement Rotation Controls Banner */}
      {placingDomePlate && rotatedPreview && (
        <div
          className="rounded-xl p-2.5 border flex flex-wrap items-center justify-between gap-2"
          style={{ background: 'rgba(245, 158, 11, 0.14)', borderColor: '#fbbf24' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-black/40 border border-amber-400/50">
              {rotatedPreview.map((cell, i) => (
                <DuelTile key={i} type={cell} size="xs" ghost={cell !== 'joker' && cell !== 'special'} />
              ))}
            </div>
            <div className="text-xs">
              <div className="font-bold text-amber-200">
                {pt
                  ? 'Gire a Placa e toque em um espaço vazio 2×2 do teto!'
                  : 'Rotate Plate & tap any empty 2×2 ceiling slot!'}
              </div>
              <div className="text-[11px] opacity-80" style={{ color: 'var(--text-secondary)' }}>
                {pt ? `Rotação: ${placingRotation * 90}°` : `Rotation: ${placingRotation * 90}°`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onRotateDome}
            className="px-3 py-1.5 rounded-xl text-xs font-bold shadow cursor-pointer hover:brightness-110"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            ↻ {pt ? 'Girar 90°' : 'Rotate 90°'}
          </button>
        </div>
      )}

      {/* Main Grid: 6 Pattern Lines (Left) aligned row-for-row with 3×3 Dome Ceiling / 6×6 Grid (Right) */}
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-[minmax(128px,1fr)_auto] sm:grid-cols-[minmax(170px,1fr)_auto] gap-1.5 sm:gap-3 items-stretch min-w-[304px]">
          {/* Left: 6 Sun Pattern Lines */}
          <div className="flex flex-col justify-between gap-1.5">
            {player.lines.map((line, rIdx) => {
              const legalTarget =
                interactivePlay && selectedDraft !== null && canPlaceOnDuelLine(player, rIdx, selectedDraft.color);
              const isCoachTarget = coachLine === rIdx;
              const missing = line.capacity - line.count;
              const chipReady =
                line.color !== null &&
                line.count > 0 &&
                missing > 0 &&
                findBonusChipsToComplete(player.bonusChips, line.color, missing) !== null;

              const placedPreview =
                legalTarget && selectedDraft ? Math.min(missing, selectedDraft.count) : 0;
              const brokenPreview =
                legalTarget && selectedDraft ? selectedDraft.count - placedPreview : 0;

              return (
                <button
                  key={rIdx}
                  type="button"
                  disabled={!legalTarget}
                  onClick={() => legalTarget && onPlaceDraftLine(rIdx)}
                  aria-label={`${pt ? 'Linha' : 'Line'} ${rIdx + 1} (${line.count}/${line.capacity})`}
                  className={`relative h-[34px] sm:h-[38px] rounded-xl border px-1 sm:px-1.5 flex items-center justify-between gap-1 transition-all ${
                    legalTarget
                      ? 'cursor-pointer ring-2 ring-amber-400 hover:brightness-110 shadow'
                      : 'cursor-default'
                  } ${isCoachTarget ? 'ring-2 ring-cyan-300' : ''}`}
                  style={{
                    background: legalTarget ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: legalTarget ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-mono font-bold opacity-60 w-3">{rIdx + 1}</span>
                    {chipReady && (
                      <span
                        className="absolute -bottom-1.5 left-3 text-[9px] font-bold leading-tight px-1 rounded bg-emerald-700 text-white"
                        title={pt ? 'Fichas Bônus podem completar esta linha!' : 'Bonus Chips will auto-complete this line!'}
                      >
                        ½✓
                      </span>
                    )}
                    {legalTarget && (
                      <span className="absolute -top-1.5 left-3 px-1 rounded-full bg-slate-900 text-[9px] font-extrabold leading-tight text-amber-300">
                        +{placedPreview}
                        {brokenPreview > 0 && <span className="text-rose-400"> (-{brokenPreview})</span>}
                      </span>
                    )}
                  </div>

                  {/* Right-aligned slots (1..6) */}
                  <div className="flex items-center gap-0.5 sm:gap-1 justify-end">
                    {Array.from({ length: line.capacity }).map((_, sIdx) => {
                      const isFilled = sIdx >= line.capacity - line.count;
                      return (
                        <span
                          key={sIdx}
                          className="w-4 h-4 sm:w-6 sm:h-6 rounded-full flex items-center justify-center border border-dashed border-slate-500/40"
                        >
                          {isFilled && line.color ? (
                            <DuelTile type={line.color} size="xs" className="max-sm:scale-[0.76]" />
                          ) : null}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: 3×3 Dome-Plate Ceiling (= 6×6 Grid aligned with the 6 Pattern Lines!) */}
          <div className="grid grid-cols-3 gap-1 sm:gap-1.5">
            {Array.from({ length: DUEL_DOME_SLOTS }).map((_, domeIdx) => {
              const dome = player.domes[domeIdx];
              const domeRow = Math.floor(domeIdx / 3);
              const domeCol = domeIdx % 3;
              const canDropHere = placingDomePlate !== null && dome === null;

              if (!dome) {
                return (
                  <button
                    key={domeIdx}
                    type="button"
                    disabled={!canDropHere}
                    onClick={() => canDropHere && onPlaceDomeSlot(domeIdx)}
                    aria-label={`${pt ? 'Espaço de Cúpula' : 'Dome Slot'} ${domeIdx + 1}`}
                    className={`w-[54px] sm:w-[76px] h-[74px] sm:h-[82px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all ${
                      canDropHere
                        ? 'cursor-pointer border-amber-400 bg-amber-400/15 hover:bg-amber-400/25 ring-2 ring-amber-300/60'
                        : 'border-slate-600/50 bg-black/20 opacity-50 cursor-default'
                    }`}
                  >
                    <span className="text-[10px] font-bold" style={{ color: canDropHere ? '#fde68a' : 'var(--text-muted)' }}>
                      {canDropHere ? (pt ? 'Instalar' : 'Place') : `#${domeIdx + 1}`}
                    </span>
                  </button>
                );
              }

              return (
                <div
                  key={domeIdx}
                  className="w-[54px] sm:w-[76px] h-[74px] sm:h-[82px] rounded-xl border p-0.5 sm:p-1 grid grid-cols-2 grid-rows-2 gap-1 place-items-center"
                  style={{
                    background:
                      dome.kind === 'special'
                        ? 'linear-gradient(135deg, rgba(180,83,9,0.22), rgba(15,23,42,0.75))'
                        : 'linear-gradient(135deg, rgba(14,116,144,0.22), rgba(15,23,42,0.75))',
                    borderColor: dome.tiles.every((t) => t !== null)
                      ? '#fbbf24'
                      : 'var(--border-strong)',
                  }}
                >
                  {dome.spaces.map((spaceType, cellIdx) => {
                    const placedTile = dome.tiles[cellIdx];
                    const gridRow = domeRow * 2 + Math.floor(cellIdx / 2);
                    const gridCol = domeCol * 2 + (cellIdx % 2);
                    const isTilingCandidate =
                      Boolean(isTilingForMe) &&
                      state.pendingTiling?.rowIndex === gridRow &&
                      state.pendingTiling.validCols.includes(gridCol);

                    if (isTilingCandidate && state.pendingTiling) {
                      const pts = computeDuelPlacementScore(player, gridRow, gridCol);
                      const tilingLabel = pt
                        ? `Colocar na linha ${gridRow + 1}, coluna ${gridCol + 1} (+${pts} pts)`
                        : `Place on row ${gridRow + 1}, column ${gridCol + 1} (+${pts} pts)`;
                      return (
                        <button
                          key={cellIdx}
                          type="button"
                          onClick={() => onSelectTilingCol(gridCol)}
                          className="relative rounded-full ring-2 ring-amber-300 animate-pulse cursor-pointer hover:scale-110 transition-transform"
                          aria-label={tilingLabel}
                          title={tilingLabel}
                        >
                          <DuelTile type={spaceType} size="xs" ghost />
                          <span className="absolute -bottom-1 -right-1 text-[8px] font-extrabold px-1 rounded-full bg-amber-400 text-slate-950">
                            +{pts}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <div key={cellIdx} className="relative flex items-center justify-center">
                        {placedTile ? (
                          <DuelTile type={placedTile} size="xs" />
                        ) : (
                          <DuelTile
                            type={spaceType}
                            size="xs"
                            ghost
                            className={
                              gridRow < DUEL_GRID_SIZE &&
                              selectedDraft &&
                              (spaceType === selectedDraft.color || spaceType === 'joker')
                                ? 'opacity-100'
                                : 'opacity-75'
                            }
                          />
                        )}
                        {!placedTile && spaceType === 'special' && (
                          <span
                            className="absolute -bottom-1 -right-1 text-[8px] font-extrabold leading-tight px-1 rounded-full bg-slate-900 text-amber-300"
                            title={
                              pt
                                ? `A Peça Especial vale ${DUEL_SPECIAL_ROW_POINTS[gridRow]} pts nesta linha`
                                : `The Special tile scores ${DUEL_SPECIAL_ROW_POINTS[gridRow]} pts in this row`
                            }
                          >
                            +{DUEL_SPECIAL_ROW_POINTS[gridRow]}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Night Tray: Broken Tiles (-1, -2, -3, -4) + Collected Bonus Chips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-white/10">
        {/* 4 Broken Tile Slots */}
        <button
          type="button"
          disabled={!interactivePlay || !selectedDraft}
          onClick={() => interactivePlay && selectedDraft && onPlaceDraftLine('broken')}
          className={`rounded-xl border p-2 text-left transition-all ${
            interactivePlay && selectedDraft
              ? 'cursor-pointer hover:border-rose-400'
              : 'cursor-default'
          } ${coachLine === 'broken' ? 'ring-2 ring-cyan-300' : ''}`}
          style={{
            background: 'rgba(225, 29, 72, 0.08)',
            borderColor:
              interactivePlay && selectedDraft ? 'rgba(244, 63, 94, 0.55)' : 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase text-rose-300">
              💔 {pt ? 'Peças Quebradas' : 'Broken Tiles'}
            </span>
            {interactivePlay && selectedDraft && (
              <span className="text-[9px] text-rose-300 font-semibold">
                {pt ? 'Toque para descartar' : 'Tap to drop here'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {DUEL_BROKEN_SLOT_PENALTIES.map((pen, idx) => {
              const tile = player.brokenTiles[idx];
              return (
                <div
                  key={idx}
                  className="flex flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 border bg-black/25"
                  style={{ borderColor: tile ? 'rgba(244, 63, 94, 0.7)' : 'var(--border-subtle)' }}
                >
                  <span className="text-[9px] font-extrabold text-rose-300 leading-none">-{pen}</span>
                  <div className="w-5 h-5 flex items-center justify-center">
                    {tile ? <DuelTile type={tile} size="xxs" /> : <span className="text-[10px] opacity-30">○</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </button>

        {/* Collected Bonus Chips */}
        <div
          className="rounded-xl border p-2"
          style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase text-sky-300">
              🌙 {pt ? 'Fichas Bônus' : 'Bonus Chips'}
            </span>
            <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
              {pt ? '2 iguais ou 3 quaisquer = 1 peça' : '2 same or 3 any = 1 tile'}
            </span>
          </div>
          {player.bonusChips.length === 0 ? (
            <span className="text-[11px] italic opacity-60" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nenhuma ficha ainda' : 'No bonus chips yet'}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              {player.bonusChips.map((chip, idx) => (
                <DuelBonusChipBadge key={idx} color={chip} size="xs" />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
