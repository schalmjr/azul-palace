import React from 'react';
import { FactoryDisc, FigureArrow, Labeled, Picked, PointsBadge, RulesFigure } from '../../../components/rulesKit';
import { useLocale } from '../../../i18n';
import {
  getSpaceCost,
  SP_ALL_STARS,
  SP_BONUS_SPACES,
  SP_DIAMOND_GEOMETRIES,
  SP_NUMBER_COMPLETE_BONUS,
  SP_STAR_COMPLETE_BONUS,
  SP_STAR_GEOMETRIES,
  SP_TILE_COLORS,
  SP_WILD_ORDER,
} from '../board';
import { scoreStarPlacement } from '../rules';
import type { SpBonusSpaceDef, SpStarId, SpTileColor } from '../types';
import { renderSpMotif, SP_COLOR_VISUALS, SpDiamondTile } from './SpDiamondTile';

interface DiamondProps {
  starId: SpStarId;
  slot: number;
  tile?: SpTileColor | null;
  outlined?: boolean;
}

/** One space of the real board, empty (showing its number) or holding a tile. */
const Diamond: React.FC<DiamondProps> = ({ starId, slot, tile, outlined = false }) => {
  const geo = SP_DIAMOND_GEOMETRIES[starId][slot];
  const vis = tile ? SP_COLOR_VISUALS[tile] : null;
  return (
    <g>
      <polygon
        points={geo.points}
        fill={vis?.bg ?? (starId === 'center' ? 'var(--bg-slot)' : SP_COLOR_VISUALS[starId].slotTint)}
        stroke={outlined ? 'var(--accent-primary)' : vis?.border ?? 'var(--text-muted)'}
        strokeWidth={outlined ? 5 : 1.4}
      />
      {tile ? (
        <g transform={`translate(${geo.cx} ${geo.cy}) rotate(${geo.angleDeg + 90})`}>{renderSpMotif(tile, 1.4)}</g>
      ) : (
        <text x={geo.cx} y={geo.cy + 6} textAnchor="middle" fontSize="17" fontWeight="800" fill="var(--text-primary)">
          {getSpaceCost('colored', starId, slot)}
        </text>
      )}
    </g>
  );
};

const Star: React.FC<{ starId: SpStarId; tiles: readonly (SpTileColor | null)[]; placed?: number; size: number }> = ({
  starId,
  tiles,
  placed,
  size,
}) => {
  const { cx, cy } = SP_STAR_GEOMETRIES[starId];
  const slots = tiles.map((_, i) => i).sort((a, b) => Number(a === placed) - Number(b === placed));
  return (
    <svg width={size} height={size} viewBox={`${cx - 80} ${cy - 80} 160 160`} className="shrink-0">
      {slots.map((i) => (
        <Diamond key={i} starId={starId} slot={i} tile={tiles[i]} outlined={i === placed} />
      ))}
    </svg>
  );
};

export const SpDraftFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'Rodada 1, curinga roxo: ao escolher o verde você leva os 2 verdes e 1 curinga.'
          : 'Round 1, purple is wild: choosing green gets you both greens plus 1 wild.'
      }
    >
      <FactoryDisc>
        <Picked><SpDiamondTile color="green" size="xs" /></Picked>
        <Picked><SpDiamondTile color="green" size="xs" /></Picked>
        <Picked><SpDiamondTile color={SP_WILD_ORDER[0]} size="xs" isWild /></Picked>
        <SpDiamondTile color="red" size="xs" />
      </FactoryDisc>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Você' : 'You'}>
            <SpDiamondTile color="green" size="xs" />
            <SpDiamondTile color="green" size="xs" />
            <SpDiamondTile color={SP_WILD_ORDER[0]} size="xs" isWild />
          </Labeled>
        </div>
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Centro' : 'Center'}><SpDiamondTile color="red" size="xs" /></Labeled>
        </div>
      </div>
    </RulesFigure>
  );
};

/** The red star space whose printed number is `cost`. */
const redSlot = (cost: number) => [0, 1, 2, 3, 4, 5].find((i) => getSpaceCost('colored', 'red', i) === cost)!;

export const SpPlaceFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const placed = redSlot(4);
  const tiles: (SpTileColor | null)[] = [null, null, null, null, null, null];
  tiles[redSlot(2)] = 'red';
  tiles[redSlot(3)] = 'red';
  const points = scoreStarPlacement(tiles, placed);
  tiles[placed] = 'red';
  return (
    <RulesFigure
      caption={
        pt
          ? `O espaço 4 custa 4 peças: 1 fica na estrela e 3 saem. Com 2 peças já conectadas, vale ${points} pontos.`
          : `Space 4 costs 4 tiles: 1 stays on the star and 3 are discarded. Joining 2 tiles already there, it scores ${points} points.`
      }
    >
      <Labeled label={pt ? 'Pague 4' : 'Pay 4'}>
        <SpDiamondTile color="red" size="xs" />
        <SpDiamondTile color="red" size="xs" />
        <SpDiamondTile color="red" size="xs" />
        <SpDiamondTile color="purple" size="xs" isWild />
      </Labeled>
      <FigureArrow />
      <Star starId="red" tiles={tiles} placed={placed} size={112} />
      <PointsBadge>+{points}</PointsBadge>
    </RulesFigure>
  );
};

const BonusPicture: React.FC<{ bonus: SpBonusSpaceDef }> = ({ bonus }) => {
  const isAdjacent = (starId: SpStarId, slot: number) => bonus.adjacent.some((a) => a.starId === starId && a.slotIndex === slot);
  // The center star takes six different colors
  const tileFor = (starId: SpStarId, slot: number) => (starId === 'center' ? SP_TILE_COLORS[slot] : starId);
  return (
    <svg width="88" height="88" viewBox={`${bonus.x - 74} ${bonus.y - 74} 148 148`} className="rounded-lg" style={{ background: 'var(--bg-slot)' }}>
      {SP_ALL_STARS.flatMap((starId) =>
        SP_DIAMOND_GEOMETRIES[starId].map((_, slot) => (
          <g key={`${starId}-${slot}`} opacity={isAdjacent(starId, slot) ? 1 : 0.4}>
            <Diamond starId={starId} slot={slot} tile={isAdjacent(starId, slot) ? tileFor(starId, slot) : null} />
          </g>
        ))
      )}
      <circle cx={bonus.x} cy={bonus.y} r="17" fill="var(--accent-primary)" />
      <text x={bonus.x} y={bonus.y + 6} textAnchor="middle" fontSize="16" fontWeight="800" fill="var(--accent-primary-ink)">
        +{bonus.rewardCount}
      </text>
    </svg>
  );
};

export const SpBonusFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const labels = pt
    ? { pillar: 'Pilar', statue: 'Estátua', window: 'Janela' }
    : { pillar: 'Pillar', statue: 'Statue', window: 'Window' };
  return (
    <RulesFigure caption={pt ? 'Cubra todos os espaços em volta para ganhar peças do Suprimento.' : 'Cover every space around one to pick tiles from the Supply.'}>
      {(['pillar', 'statue', 'window'] as const).map((kind) => (
        <Labeled key={kind} label={labels[kind]}>
          <BonusPicture bonus={SP_BONUS_SPACES.find((b) => b.kind === kind)!} />
        </Labeled>
      ))}
    </RulesFigure>
  );
};

/** Completed stars with their end-of-game points, cheapest first. */
export const SpStarBonuses: React.FC = () => (
  <div aria-hidden="true" className="flex flex-wrap justify-center gap-2 my-2">
    {[...SP_ALL_STARS]
      .map((starId) => ({ starId, points: SP_STAR_COMPLETE_BONUS[starId === 'center' ? 'multicolor' : starId] }))
      .sort((a, b) => a.points - b.points)
      .map(({ starId, points }) => (
        <Labeled key={starId} label={`+${points}`}>
          <Star starId={starId} size={48} tiles={SP_TILE_COLORS.map((color) => (starId === 'center' ? color : starId))} />
        </Labeled>
      ))}
  </div>
);

export const SpNumberBonuses: React.FC = () => (
  <div aria-hidden="true" className="flex flex-wrap justify-center gap-3 my-2">
    {([1, 2, 3, 4] as const).map((n) => (
      <Labeled key={n} label={`+${SP_NUMBER_COMPLETE_BONUS[n]}`}>
        <svg width="30" height="44" viewBox="0 0 40 58">
          <polygon points="20,2 38,29 20,56 2,29" fill="var(--bg-surface-alt)" stroke="var(--text-muted)" strokeWidth="2" />
          <text x="20" y="35" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--text-primary)">{n}</text>
        </svg>
      </Labeled>
    ))}
  </div>
);
