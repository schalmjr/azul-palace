import React, { useEffect, useState } from 'react';
import { useLocale } from '../../../i18n';
import {
  axialToPixel,
  getFlowerCoords,
  QG_FLOWER_CENTERS,
  QG_PATTERN_VALUE,
  QG_STORAGE_EXPANSION_LIMIT,
  QG_STORAGE_TILE_LIMIT,
  QG_UNLOCKABLE_DOCKS,
} from '../hex';
import {
  canPlaceHexAt,
  findBestPayment,
  getFeatureSurroundingProgress,
  getOpenDocks,
  getValidExpansionPetals,
} from '../rules';
import type { QgAction, QgGameState, QgPlayer } from '../types';
import {
  QG_COLOR_VISUALS,
  QG_FEATURE_VISUALS,
  QG_PATTERN_VISUALS,
  QgHexTileSvg,
  QgJokerHexBadge,
} from './QgHexTile';

export type QgSelectedStorageItem =
  | { kind: 'tile'; index: number }
  | { kind: 'expansion'; index: number }
  | { kind: 'buy_facedown' };

interface QgGardenBoardProps {
  state: QgGameState;
  player: QgPlayer;
  interactive: boolean;
  selectedItem: QgSelectedStorageItem | null;
  coachAction: QgAction | null;
  onSelectStorage: (item: QgSelectedStorageItem | null) => void;
  onPlaceTile: (tileIndex: number, targetKey: string) => void;
  onPlaceExpansion: (expansionIndex: number, dockIndex: number, petalIndex: number) => void;
  onBuyFacedownExpansion: (dockIndex: number) => void;
  onPass: (discardTiles?: number[], discardExpansions?: number[]) => void;
}

const HEX_R = 23;

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export const QgGardenBoard: React.FC<QgGardenBoardProps> = ({
  state,
  player,
  interactive,
  selectedItem,
  coachAction,
  onSelectStorage,
  onPlaceTile,
  onPlaceExpansion,
  onPass,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const openDocks = getOpenDocks(player);
  const usedTileSlots = player.storageTiles.length + player.jokers;

  const selectedTile =
    selectedItem?.kind === 'tile' ? player.storageTiles[selectedItem.index] ?? null : null;
  const selectedExp =
    selectedItem?.kind === 'expansion' ? player.storageExpansions[selectedItem.index] ?? null : null;

  const coachPlaceTileKey = coachAction?.kind === 'place_tile' ? coachAction.targetKey : null;
  const coachPlaceTileIdx = coachAction?.kind === 'place_tile' ? coachAction.tileIndex : null;
  const coachExpIdx = coachAction?.kind === 'place_expansion' ? coachAction.expansionIndex : null;
  const coachPass = coachAction?.kind === 'pass';

  // Ids of the stored hexagons marked to be given up while passing; null while that choice is closed
  const [discarding, setDiscarding] = useState<string[] | null>(null);
  useEffect(() => setDiscarding(null), [state.turnNumber, state.currentPlayerIndex]);
  const storedHexes = [...player.storageTiles, ...player.storageExpansions];
  const canDiscard = interactive && !player.passed && storedHexes.length > 0;
  const discardCost = storedHexes
    .filter((h) => discarding?.includes(h.id))
    .reduce((sum, h) => sum + QG_PATTERN_VALUE[h.pattern], 0);
  const pickIndices = (items: readonly { id: string }[]) =>
    items.flatMap((h, i) => (discarding?.includes(h.id) ? [i] : []));

  return (
    <section
      aria-label={pt ? `Jardim de ${player.name}` : `${player.name}'s Royal Garden`}
      className="surface-card rounded-2xl border p-3 sm:p-4 space-y-3"
      style={{ borderColor: interactive ? 'var(--border-strong)' : 'var(--border-subtle)' }}
    >
      {/* Header */}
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
              {player.hasFirstPlayerToken && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950">
                  {pt ? '1º' : '1st'}
                </span>
              )}
              {player.passed && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-slate-200">
                  {pt ? 'Passou' : 'Passed'}
                </span>
              )}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {pt
                ? `Armazém: ${usedTileSlots}/${QG_STORAGE_TILE_LIMIT} · Expansões: ${player.unlockedDocks.length}/6`
                : `Storage: ${usedTileSlots}/${QG_STORAGE_TILE_LIMIT} · Expansions: ${player.unlockedDocks.length}/6`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDiscard && (
            <button
              type="button"
              onClick={() => setDiscarding(discarding ? null : [])}
              aria-expanded={discarding !== null}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:brightness-110"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {pt ? 'Passar e descartar…' : 'Pass and discard…'}
            </button>
          )}
          {interactive && !player.passed && (
            <button
              type="button"
              onClick={() => onPass()}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:brightness-110 ${
                coachPass ? 'ring-2 ring-cyan-300 animate-pulse' : ''
              }`}
              style={{
                background: 'var(--bg-surface-alt)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--text-primary)',
              }}
            >
              ⏭ {pt ? 'Passar' : 'Pass'}
              {state.firstPlayerAvailable ? (pt ? ' (1º -1)' : ' (1st -1)') : ''}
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

      {canDiscard && discarding !== null && (
        <div
          className="rounded-xl border p-2.5 space-y-2"
          style={{ background: 'rgba(225, 29, 72, 0.08)', borderColor: 'rgba(244, 63, 94, 0.55)' }}
        >
          <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            {pt
              ? 'Escolha o que descartar ao passar. Cada hexágono custa o valor do seu símbolo.'
              : 'Choose what to discard as you pass. Each hexagon costs its pattern value.'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {storedHexes.map((hex) => {
              const marked = discarding.includes(hex.id);
              return (
                <button
                  key={hex.id}
                  type="button"
                  aria-pressed={marked}
                  aria-label={`${pt ? 'Descartar' : 'Discard'} ${
                    pt ? QG_COLOR_VISUALS[hex.color].pt : QG_COLOR_VISUALS[hex.color].en
                  } ${QG_PATTERN_VALUE[hex.pattern]}`}
                  onClick={() =>
                    setDiscarding(marked ? discarding.filter((id) => id !== hex.id) : [...discarding, hex.id])
                  }
                  className={`rounded-xl p-1 border cursor-pointer ${marked ? 'ring-2 ring-rose-400' : ''}`}
                  style={{ borderColor: marked ? '#fb7185' : 'var(--border-subtle)' }}
                >
                  <QgHexTileSvg color={hex.color} pattern={hex.pattern} size="sm" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={discarding.length === 0}
            onClick={() => onPass(pickIndices(player.storageTiles), pickIndices(player.storageExpansions))}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-400/60 text-rose-300 cursor-pointer disabled:opacity-40"
          >
            {pt
              ? `Descartar ${discarding.length} (-${discardCost} pts) e passar`
              : `Discard ${discarding.length} (-${discardCost} pts) and pass`}
          </button>
        </div>
      )}

      {/* Garden: the fountain board and the 6 expansion areas around it */}
      <div
        className="rounded-2xl border p-2 flex items-center justify-center overflow-hidden"
        style={{
          background: 'radial-gradient(circle at center, rgba(16, 185, 129, 0.14), rgba(15, 23, 42, 0.78))',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <svg
          viewBox="-195 -165 390 330"
          className="w-full max-w-[520px] h-auto select-none"
          role="group"
          aria-label={pt ? 'Tabuleiro Hexagonal do Jardim' : 'Hexagonal Garden Board'}
        >
          {/* Free expansion areas (1..6) */}
          {QG_UNLOCKABLE_DOCKS.filter((d) => !player.unlockedDocks.includes(d)).map((dockIdx) => {
            const [cq, cr] = QG_FLOWER_CENTERS[dockIdx];
            const { x, y } = axialToPixel(cq, cr, HEX_R);
            // Each valid petal is one way to turn the expansion, so the player picks where its hexagon goes
            const petals =
              interactive && selectedItem?.kind === 'expansion' && selectedExp !== null
                ? getValidExpansionPetals(player, dockIdx, selectedExp.color, selectedExp.pattern)
                : [];
            const clickable = petals.length > 0;
            const isCoachDock =
              coachAction?.kind === 'place_expansion' && coachAction.dockIndex === dockIdx;

            return (
              <g key={`dock-${dockIdx}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={HEX_R * 1.95}
                  fill={clickable ? 'rgba(250, 204, 21, 0.18)' : 'rgba(15, 23, 42, 0.35)'}
                  stroke={clickable ? '#fbbf24' : 'rgba(148, 163, 184, 0.32)'}
                  strokeWidth={clickable ? 2.4 : 1.3}
                  strokeDasharray="5 4"
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={clickable ? '#fde68a' : '#94a3b8'}
                >
                  {petals.length > 0 ? '🏛️' : `${pt ? 'Área' : 'Area'} ${dockIdx}`}
                </text>
                {getFlowerCoords(dockIdx)
                  .filter((c) => petals.includes(c.petalIndex))
                  .map((c) => {
                    const p = axialToPixel(c.q, c.r, HEX_R);
                    const isCoachPetal =
                      isCoachDock && coachAction?.kind === 'place_expansion' && coachAction.petalIndex === c.petalIndex;
                    const activatePetal = () => {
                      if (selectedItem?.kind === 'expansion') {
                        onPlaceExpansion(selectedItem.index, dockIdx, c.petalIndex);
                      }
                    };
                    return (
                      <g
                        key={c.petalIndex}
                        role="button"
                        tabIndex={0}
                        aria-label={
                          pt
                            ? `Instalar expansão na área ${dockIdx}, posição ${c.petalIndex + 1}`
                            : `Install expansion in area ${dockIdx}, petal ${c.petalIndex + 1}`
                        }
                        className="cursor-pointer"
                        onClick={activatePetal}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            activatePetal();
                          }
                        }}
                      >
                        <polygon
                          points={hexPoints(p.x, p.y, HEX_R - 1.8)}
                          fill={isCoachPetal ? 'rgba(34, 211, 238, 0.35)' : 'rgba(250, 204, 21, 0.28)'}
                          stroke={isCoachPetal ? '#67e8f9' : '#fbbf24'}
                          strokeWidth="2"
                        />
                        <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize="12" fill="#fde68a">
                          +
                        </text>
                      </g>
                    );
                  })}
              </g>
            );
          })}

          {/* Hexagons in the garden */}
          {Object.values(player.cells).map((cell) => {
            const { x, y } = axialToPixel(cell.q, cell.r, HEX_R);
            const isLegalTileTarget =
              interactive &&
              selectedItem?.kind === 'tile' &&
              selectedTile !== null &&
              canPlaceHexAt(player, cell.key, selectedTile.color, selectedTile.pattern);
            const isCoachHex = coachPlaceTileKey === cell.key;

            if (cell.feature) {
              const fVis = QG_FEATURE_VISUALS[cell.feature];
              const prog = getFeatureSurroundingProgress(player, cell.key);
              return (
                <g key={cell.key}>
                  <polygon
                    points={hexPoints(x, y, HEX_R - 1.5)}
                    fill={cell.featureScored ? 'rgba(250, 204, 21, 0.25)' : 'rgba(30, 41, 59, 0.85)'}
                    stroke={cell.featureScored ? '#fbbf24' : '#6ee7b7'}
                    strokeWidth={cell.featureScored ? 2.2 : 1.5}
                  />
                  <text x={x} y={y - 3} textAnchor="middle" dominantBaseline="central" fontSize="14">
                    {fVis.icon}
                  </text>
                  <text
                    x={x}
                    y={y + 11}
                    textAnchor="middle"
                    fontSize="8"
                    fontWeight="800"
                    fill={cell.featureScored ? '#fde68a' : '#a7f3d0'}
                  >
                    {cell.featureScored ? '✓🃏' : `${prog.filled}/6 +${fVis.jokers}`}
                  </text>
                </g>
              );
            }

            if (cell.tile) {
              const cVis = QG_COLOR_VISUALS[cell.tile.color];
              const pVis = QG_PATTERN_VISUALS[cell.tile.pattern];
              const val = QG_PATTERN_VALUE[cell.tile.pattern];
              return (
                <g key={cell.key}>
                  <polygon
                    points={hexPoints(x, y, HEX_R - 1.5)}
                    fill={cVis.bg}
                    stroke={cVis.border}
                    strokeWidth="1.8"
                  />
                  <text x={x} y={y - 2} textAnchor="middle" dominantBaseline="central" fontSize="13" fill={cVis.ink}>
                    {pVis.icon}
                  </text>
                  <text x={x} y={y + 11} textAnchor="middle" fontSize="8.5" fontWeight="800" fill={cVis.ink}>
                    {val}
                  </text>
                </g>
              );
            }

            const activateHex = () => {
              if (isLegalTileTarget && selectedItem?.kind === 'tile') {
                onPlaceTile(selectedItem.index, cell.key);
              }
            };

            return (
              <g
                key={cell.key}
                role={isLegalTileTarget ? 'button' : undefined}
                tabIndex={isLegalTileTarget ? 0 : undefined}
                aria-label={
                  isLegalTileTarget
                    ? pt
                      ? `Plantar hexágono em ${cell.key}`
                      : `Plant hexagon at ${cell.key}`
                    : undefined
                }
                onClick={isLegalTileTarget ? activateHex : undefined}
                onKeyDown={
                  isLegalTileTarget
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          activateHex();
                        }
                      }
                    : undefined
                }
                className={isLegalTileTarget ? 'cursor-pointer' : ''}
              >
                <polygon
                  points={hexPoints(x, y, HEX_R - 1.8)}
                  fill={
                    isCoachHex
                      ? 'rgba(34, 211, 238, 0.35)'
                      : isLegalTileTarget
                        ? 'rgba(250, 204, 21, 0.28)'
                        : 'rgba(15, 23, 42, 0.55)'
                  }
                  stroke={
                    isCoachHex
                      ? '#67e8f9'
                      : isLegalTileTarget
                        ? '#fbbf24'
                        : 'rgba(148, 163, 184, 0.35)'
                  }
                  strokeWidth={isLegalTileTarget || isCoachHex ? 2.4 : 1.2}
                />
                {isLegalTileTarget && (
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="12" fill="#fde68a">
                    +
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Storage Board (12 Tiles incl. Jokers + 2 Expansions) */}
      <div
        className="rounded-xl border p-2.5 space-y-2.5"
        style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              🧰 {pt ? `Armazém (${usedTileSlots}/${QG_STORAGE_TILE_LIMIT})` : `Storage (${usedTileSlots}/${QG_STORAGE_TILE_LIMIT})`}
            </span>
            <QgJokerHexBadge count={player.jokers} />
          </div>
        </div>

        {/* Stored Tiles */}
        {player.storageTiles.length === 0 ? (
          <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
            {pt
              ? 'Armazém vazio — colete hexágonos por cor ou símbolo acima!'
              : 'No stored tiles — acquire hexes by color or pattern above!'}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {player.storageTiles.map((tile, idx) => {
              const payment = findBestPayment(player, tile.color, tile.pattern, { kind: 'tile', index: idx });
              const affordable = payment !== null;
              const isSelected = selectedItem?.kind === 'tile' && selectedItem.index === idx;
              const isCoach = coachPlaceTileIdx === idx;
              const payLabel = !affordable
                ? pt
                  ? 'Sem pagamento'
                  : 'Need match'
                : QG_PATTERN_VALUE[tile.pattern] === 1
                  ? pt
                    ? 'Grátis'
                    : 'Free'
                  : `${payment.tileIndices.length + payment.expansionIndices.length}t${
                      payment.jokersUsed > 0 ? `+${payment.jokersUsed}🃏` : ''
                    }`;
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={!interactive || !affordable}
                  onClick={() => onSelectStorage(isSelected ? null : { kind: 'tile', index: idx })}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-center rounded-xl px-1.5 py-1 border transition-all ${
                    interactive && affordable ? 'cursor-pointer hover:scale-105' : 'opacity-45 cursor-not-allowed'
                  } ${isSelected ? 'ring-2 ring-amber-400 bg-amber-400/15' : 'bg-black/20'} ${
                    isCoach && !isSelected ? 'ring-2 ring-cyan-300' : ''
                  }`}
                  style={{ borderColor: isSelected ? '#fbbf24' : 'var(--border-subtle)' }}
                >
                  <QgHexTileSvg color={tile.color} pattern={tile.pattern} size="sm" selected={isSelected} />
                  <span className="text-[9px] font-bold mt-0.5" style={{ color: affordable ? '#a7f3d0' : '#fca5a5' }}>
                    {payLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Stored Face-Up Expansions (max 2) */}
        {player.storageExpansions.length > 0 && (
          <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              🏛️ {pt ? `Expansões (${player.storageExpansions.length}/${QG_STORAGE_EXPANSION_LIMIT}):` : `Expansions (${player.storageExpansions.length}/${QG_STORAGE_EXPANSION_LIMIT}):`}
            </span>
            {player.storageExpansions.map((exp, idx) => {
              const payment = findBestPayment(player, exp.color, exp.pattern, { kind: 'expansion', index: idx });
              const affordable = payment !== null && openDocks.length > 0;
              const isSelected = selectedItem?.kind === 'expansion' && selectedItem.index === idx;
              const isCoach = coachExpIdx === idx;
              return (
                <button
                  key={exp.id}
                  type="button"
                  disabled={!interactive || !affordable}
                  onClick={() => onSelectStorage(isSelected ? null : { kind: 'expansion', index: idx })}
                  aria-pressed={isSelected}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-xs font-bold transition-all ${
                    interactive && affordable ? 'cursor-pointer hover:scale-105' : 'opacity-45 cursor-not-allowed'
                  } ${isSelected ? 'ring-2 ring-amber-400' : ''} ${isCoach && !isSelected ? 'ring-2 ring-cyan-300' : ''}`}
                  style={{
                    background: 'var(--bg-surface-alt)',
                    borderColor: isSelected ? '#fbbf24' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <QgHexTileSvg color={exp.color} pattern={exp.pattern} size="xs" />
                  <span>
                    🏛️ {pt ? 'Instalar' : 'Install'} ({QG_PATTERN_VALUE[exp.pattern]})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
