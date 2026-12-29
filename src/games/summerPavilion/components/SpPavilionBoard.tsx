import React, { useMemo, useState } from 'react';
import {
  BOARD_VIEWBOX_SIZE,
  getSpaceCost,
  SP_ALL_STARS,
  SP_BONUS_SPACES,
  SP_DIAMOND_GEOMETRIES,
  SP_STAR_COMPLETE_BONUS,
  SP_STAR_GEOMETRIES,
} from '../board';
import { findNewlySurroundedBonuses, getStarMode, scoreStarPlacement } from '../rules';
import type { SpBoardSide, SpLastPlacement, SpPlaceMove, SpPlayer, SpStarId, SpTileColor } from '../types';
import { renderSpMotif, SP_COLOR_VISUALS } from './SpDiamondTile';

interface SpPavilionBoardProps {
  player: SpPlayer;
  boardSide: SpBoardSide;
  /** Legal placement moves available for this player right now (empty when not their Phase 2 turn). */
  legalMoves?: SpPlaceMove[];
  /** Optional selected color filter from the player's pool. */
  selectedColor?: SpTileColor | null;
  /** Optional Coach-suggested placement to pulse softly. */
  coachMove?: SpPlaceMove | null;
  /** Most recent placement for subtle highlight. */
  lastPlacement?: SpLastPlacement;
  /** Called when the player clicks a legal empty diamond space. */
  onSelectSlot?: (starId: SpStarId, slotIndex: number) => void;
  /** Compact read-only mode for opponent boards. */
  compact?: boolean;
  pt?: boolean;
}

const BONUS_META = {
  pillar: { icon: '🏛', labelEn: 'Pillar (+1 tile)', labelPt: 'Pilar (+1 peça)', badge: '+1', fill: '#334155', stroke: '#94a3b8' },
  statue: { icon: '★', labelEn: 'Statue (+2 tiles)', labelPt: 'Estátua (+2 peças)', badge: '+2', fill: '#1e3a5f', stroke: '#60a5fa' },
  window: { icon: '◈', labelEn: 'Window (+3 tiles)', labelPt: 'Janela (+3 peças)', badge: '+3', fill: '#4c1d95', stroke: '#c084fc' },
} as const;

export const SpPavilionBoard: React.FC<SpPavilionBoardProps> = ({
  player,
  boardSide,
  legalMoves = [],
  selectedColor = null,
  coachMove = null,
  lastPlacement,
  onSelectSlot,
  compact = false,
  pt = false,
}) => {
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);

  // Map "starId:slotIndex" -> matching legal moves
  const legalBySlot = useMemo(() => {
    const map = new Map<string, SpPlaceMove[]>();
    for (const m of legalMoves) {
      if (selectedColor && m.tileColor !== selectedColor) continue;
      const key = `${m.starId}:${m.slotIndex}`;
      const list = map.get(key) ?? [];
      list.push(m);
      map.set(key, list);
    }
    return map;
  }, [legalMoves, selectedColor]);

  const claimedSet = useMemo(() => new Set(player.claimedBonuses), [player.claimedBonuses]);

  const hoveredInfo = useMemo(() => {
    if (!hoveredSlot || compact) return null;
    const moves = legalBySlot.get(hoveredSlot);
    if (!moves || moves.length === 0) return null;
    const [starId, slotStr] = hoveredSlot.split(':') as [SpStarId, string];
    const slotIndex = Number(slotStr);
    const pts = scoreStarPlacement(player.stars[starId], slotIndex);
    const bonuses = findNewlySurroundedBonuses(player, starId, slotIndex);
    const bonusTiles = bonuses.reduce((s, b) => s + b.rewardCount, 0);
    const cost = getSpaceCost(boardSide, starId, slotIndex);
    return { starId, slotIndex, pts, bonusTiles, cost, move: moves[0] };
  }, [hoveredSlot, compact, legalBySlot, player, boardSide]);

  // 4 corner storage positions inside the 540×540 SVG
  const cornerPositions = [
    { x: 42, y: 42 },
    { x: 498, y: 42 },
    { x: 42, y: 498 },
    { x: 498, y: 498 },
  ];

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${BOARD_VIEWBOX_SIZE} ${BOARD_VIEWBOX_SIZE}`}
        className="w-full h-auto block drop-shadow-lg"
        role="group"
        aria-label={
          pt
            ? `Tabuleiro Pavilhão de Verão de ${player.name}`
            : `${player.name}'s Summer Pavilion board`
        }
      >
        <defs>
          <radialGradient id={`sp-board-bg-${player.id}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="70%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#090d16" />
          </radialGradient>
          <linearGradient id="sp-gold-rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#d97706" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Pavilion slate backing */}
        <rect
          x="6"
          y="6"
          width={BOARD_VIEWBOX_SIZE - 12}
          height={BOARD_VIEWBOX_SIZE - 12}
          rx="26"
          fill={`url(#sp-board-bg-${player.id})`}
          stroke="url(#sp-gold-rim)"
          strokeWidth={compact ? 3 : 2}
        />

        {/* Subtle decorative outer octagon ring */}
        <circle
          cx={BOARD_VIEWBOX_SIZE / 2}
          cy={BOARD_VIEWBOX_SIZE / 2}
          r="238"
          fill="none"
          stroke="rgba(251, 191, 36, 0.14)"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />

        {/* 4 Corner Storage Slots */}
        {cornerPositions.map((pos, idx) => {
          const stored = player.cornerStorage[idx] ?? null;
          const vis = stored ? SP_COLOR_VISUALS[stored] : null;
          return (
            <g key={`corner-${idx}`} transform={`translate(${pos.x}, ${pos.y})`}>
              <polygon
                points="0,-24 17,0 0,24 -17,0"
                fill={vis ? vis.bg : 'rgba(148, 163, 184, 0.10)'}
                stroke={vis ? vis.border : 'rgba(148, 163, 184, 0.35)'}
                strokeWidth={vis ? 1.8 : 1.2}
                strokeDasharray={vis ? undefined : '3 2'}
              />
              {stored ? (
                <g transform="scale(0.8)">{renderSpMotif(stored, 0.95)}</g>
              ) : (
                !compact && (
                  <text
                    x="0"
                    y="3.5"
                    textAnchor="middle"
                    fontSize="9"
                    fill="rgba(148, 163, 184, 0.55)"
                    fontWeight="600"
                  >
                    +
                  </text>
                )
              )}
            </g>
          );
        })}

        {/* 18 Bonus Emblems (Pillars, Statues, Windows) */}
        {SP_BONUS_SPACES.map((bonus) => {
          const claimed = claimedSet.has(bonus.id);
          const meta = BONUS_META[bonus.kind];
          const filled = bonus.adjacent.filter((ref) => player.stars[ref.starId][ref.slotIndex] !== null).length;
          const total = bonus.adjacent.length;
          const radius = bonus.kind === 'window' ? (compact ? 14 : 15.5) : compact ? 13 : 14.5;

          return (
            <g
              key={bonus.id}
              transform={`translate(${bonus.x.toFixed(1)}, ${bonus.y.toFixed(1)})`}
              opacity={claimed ? 0.55 : 1}
            >
              <title>{`${pt ? meta.labelPt : meta.labelEn} (${filled}/${total})`}</title>
              <circle
                cx="0"
                cy="0"
                r={radius}
                fill={claimed ? '#14532d' : meta.fill}
                stroke={claimed ? '#4ade80' : filled === total - 1 ? '#facc15' : meta.stroke}
                strokeWidth={filled === total - 1 && !claimed ? 2.2 : 1.3}
              />
              <text
                x="0"
                y={compact ? 3.5 : 3.5}
                textAnchor="middle"
                fontSize={compact ? '10' : '10.5'}
                fontWeight="800"
                fill={claimed ? '#bbf7d0' : '#f8fafc'}
              >
                {claimed ? '✓' : meta.badge}
              </text>
            </g>
          );
        })}

        {/* 7 Six-Pointed Stars & 42 Diamond Spaces */}
        {SP_ALL_STARS.map((starId) => {
          const starGeo = SP_STAR_GEOMETRIES[starId];
          const diamonds = SP_DIAMOND_GEOMETRIES[starId];
          const slots = player.stars[starId];
          const filledCount = slots.filter((t) => t !== null).length;
          const isComplete = filledCount === 6;
          const starMode = getStarMode(boardSide, starId, slots);
          const starColorVis =
            starMode !== 'open' && starMode !== 'multicolor' ? SP_COLOR_VISUALS[starMode] : null;
          const bonusPts =
            starMode === 'open'
              ? null
              : SP_STAR_COMPLETE_BONUS[starMode];

          return (
            <g key={starId}>
              {/* 6 diamond petals */}
              {diamonds.map((d) => {
                const placed = slots[d.slotIndex];
                const cost = getSpaceCost(boardSide, starId, d.slotIndex);
                const slotKey = `${starId}:${d.slotIndex}`;
                const movesForSlot = legalBySlot.get(slotKey);
                const isLegal = Boolean(movesForSlot && movesForSlot.length > 0 && onSelectSlot && !compact);
                const isHovered = hoveredSlot === slotKey;
                const isCoachTarget =
                  !compact &&
                  coachMove?.starId === starId &&
                  coachMove?.slotIndex === d.slotIndex;
                const isLastPlaced =
                  lastPlacement?.starId === starId &&
                  lastPlacement?.slotIndex === d.slotIndex;

                const placedVis = placed ? SP_COLOR_VISUALS[placed] : null;
                const emptyFill =
                  boardSide === 'colored' && starId !== 'center'
                    ? SP_COLOR_VISUALS[starId].slotTint
                    : boardSide === 'colored' && starId === 'center'
                      ? 'rgba(251, 191, 36, 0.14)'
                      : 'rgba(148, 163, 184, 0.14)';

                const emptyStroke = isLegal
                  ? isHovered || isCoachTarget
                    ? '#fde047'
                    : '#facc15'
                  : boardSide === 'colored' && starId !== 'center'
                    ? SP_COLOR_VISUALS[starId].border
                    : 'rgba(203, 213, 225, 0.35)';

                return (
                  <g
                    key={slotKey}
                    className={isLegal ? 'cursor-pointer' : undefined}
                    onClick={isLegal ? () => onSelectSlot?.(starId, d.slotIndex) : undefined}
                    onMouseEnter={isLegal ? () => setHoveredSlot(slotKey) : undefined}
                    onMouseLeave={isLegal ? () => setHoveredSlot((cur) => (cur === slotKey ? null : cur)) : undefined}
                    role={isLegal ? 'button' : undefined}
                    tabIndex={isLegal ? 0 : undefined}
                    aria-label={
                      isLegal
                        ? (() => {
                            const starLabel =
                              starId === 'center'
                                ? pt
                                  ? 'central'
                                  : 'center'
                                : pt
                                  ? SP_COLOR_VISUALS[starId].pt
                                  : SP_COLOR_VISUALS[starId].en;
                            return pt
                              ? `Colocar na estrela ${starLabel}, espaço ${cost}`
                              : `Place on ${starLabel} star, space ${cost}`;
                          })()
                        : undefined
                    }
                    onKeyDown={
                      isLegal
                        ? (e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              onSelectSlot?.(starId, d.slotIndex);
                            } else if (e.key === ' ') {
                              e.preventDefault();
                            }
                          }
                        : undefined
                    }
                    onKeyUp={
                      isLegal
                        ? (e) => {
                            if (e.key === ' ') {
                              e.preventDefault();
                              onSelectSlot?.(starId, d.slotIndex);
                            }
                          }
                        : undefined
                    }
                  >
                    <polygon
                      points={d.points}
                      fill={placedVis ? placedVis.bg : emptyFill}
                      stroke={
                        isLastPlaced
                          ? '#ffffff'
                          : placedVis
                            ? placedVis.border
                            : emptyStroke
                      }
                      strokeWidth={
                        isHovered || isCoachTarget
                          ? 3
                          : isLegal
                            ? 2.2
                            : isLastPlaced
                              ? 2.6
                              : 1.2
                      }
                      fillOpacity={placedVis ? 1 : isHovered ? 0.55 : isLegal ? 0.42 : 0.85}
                    />

                    {/* Subtle inner bevel + motif when tile is placed */}
                    {placed && (
                      <g transform={`translate(${d.cx.toFixed(1)}, ${d.cy.toFixed(1)}) rotate(${d.angleDeg + 90})`}>
                        {renderSpMotif(placed, compact ? 0.85 : 0.95)}
                      </g>
                    )}

                    {/* Space cost number when empty */}
                    {!placed && (
                      <text
                        x={d.cx}
                        y={d.cy + (compact ? 4 : 4.5)}
                        textAnchor="middle"
                        fontSize={compact ? '11' : isLegal ? '14' : '12.5'}
                        fontWeight={isLegal ? '900' : '700'}
                        fill={isLegal ? '#fef08a' : '#e2e8f0'}
                        fillOpacity={isLegal ? 1 : 0.82}
                        pointerEvents="none"
                      >
                        {cost}
                      </text>
                    )}

                    {/* Coach sparkle marker */}
                    {isCoachTarget && !placed && (
                      <circle
                        cx={d.cx}
                        cy={d.cy}
                        r="12"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="2.2"
                        strokeDasharray="3 2"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}

              {/* Center hub medallion for each star showing its bonus / completion status */}
              <g transform={`translate(${starGeo.cx.toFixed(1)}, ${starGeo.cy.toFixed(1)})`} pointerEvents="none">
                <circle
                  cx="0"
                  cy="0"
                  r={compact ? 11.5 : 13}
                  fill={
                    isComplete
                      ? '#15803d'
                      : starColorVis
                        ? starColorVis.bgDark
                        : starMode === 'multicolor'
                          ? '#312e81'
                          : '#1e293b'
                  }
                  stroke={isComplete ? '#86efac' : starColorVis ? starColorVis.border : '#fbbf24'}
                  strokeWidth={isComplete ? 2 : 1.3}
                />
                <text
                  x="0"
                  y="3.8"
                  textAnchor="middle"
                  fontSize={compact ? '9.5' : '10'}
                  fontWeight="800"
                  fill={isComplete ? '#dcfce7' : '#f8fafc'}
                >
                  {isComplete ? '★' : bonusPts !== null ? `+${bonusPts}` : '?'}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* Live placement score & bonus hover preview pill (non-compact) */}
      {!compact && hoveredInfo && (
        <div
          className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full text-xs font-bold shadow-xl border flex items-center gap-2 whitespace-nowrap"
          style={{
            background: 'rgba(15, 23, 42, 0.94)',
            borderColor: '#facc15',
            color: '#fef08a',
          }}
        >
          <span>
            {pt ? `Custo ${hoveredInfo.cost}` : `Cost ${hoveredInfo.cost}`} → +{hoveredInfo.pts} pts
          </span>
          {hoveredInfo.bonusTiles > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-purple-600 text-white text-[11px]">
              +{hoveredInfo.bonusTiles} {pt ? 'bônus' : 'bonus'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
