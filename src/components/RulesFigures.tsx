import React from 'react';
import { getBoard, getPrintedColor } from '../engine/boards';
import { STANDARD_WALL, TILE_COLORS, WALL_SIZE } from '../engine/constants';
import { scoreWallPlacement } from '../engine/rules';
import { useLocale } from '../i18n';
import type { FloorItem, Tile, WallVariant } from '../types/game';
import { AzulejoTile } from './AzulejoTile';
import { FactoryDisc, FigureArrow, Labeled, Picked, PointsBadge, RulesFigure } from './rulesKit';

type Cell = readonly [row: number, col: number];

const has = (cells: readonly Cell[], row: number, col: number) => cells.some(([r, c]) => r === row && c === col);

interface MiniWallProps {
  variant?: WallVariant;
  filled?: readonly Cell[];
  /** The tile being placed, outlined. */
  placed?: Cell;
  /** Overrides the color at a space, for boards where any color may go anywhere. */
  tiles?: Readonly<Record<string, Tile>>;
  /** Spaces marked as not allowed. */
  blocked?: readonly Cell[];
  cell?: number;
}

const MiniWall: React.FC<MiniWallProps> = ({ variant = 'standard', filled = [], placed, tiles = {}, blocked = [], cell = 18 }) => (
  <span className="inline-grid gap-0.5 p-1 rounded-lg shrink-0" style={{ gridTemplateColumns: `repeat(${WALL_SIZE}, ${cell}px)`, background: 'var(--bg-slot)' }}>
    {STANDARD_WALL.flatMap((standardRow, row) =>
      standardRow.map((standardColor, col) => {
        const isPlaced = placed?.[0] === row && placed[1] === col;
        const printed = getPrintedColor(variant, row, col);
        const tile = tiles[`${row},${col}`] ?? (isPlaced || has(filled, row, col) ? standardColor : null);
        return (
          <span
            key={`${row}-${col}`}
            className="relative flex items-center justify-center rounded-[3px] text-[10px] font-extrabold leading-none"
            style={{
              width: cell,
              height: cell,
              background: 'var(--bg-surface-alt)',
              boxShadow: isPlaced ? '0 0 0 2px var(--accent-primary)' : undefined,
              zIndex: isPlaced ? 1 : undefined,
            }}
          >
            {tile ? (
              <AzulejoTile color={tile} size="fill" />
            ) : printed ? (
              <AzulejoTile color={printed} size="fill" ghost={variant === 'standard'} dimmed={variant !== 'standard'} />
            ) : null}
            {!tile && printed && getBoard(variant).printedMultiplier === 2 && (
              <span className="absolute inset-0 flex items-center justify-center" style={{ color: 'var(--text-primary)' }}>
                ×2
              </span>
            )}
            {has(blocked, row, col) && <span className="absolute text-rose-500">✕</span>}
          </span>
        );
      })
    )}
  </span>
);

const Slots: React.FC<{ tiles: readonly (Tile | null)[] }> = ({ tiles }) => (
  <span className="inline-flex gap-0.5">
    {tiles.map((tile, i) =>
      tile ? (
        <AzulejoTile key={i} color={tile} size="xs" />
      ) : (
        <span key={i} className="w-5 h-5 rounded-[4px] border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
      )
    )}
  </span>
);

export const DraftFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'Escolha o azul: os 2 azuis vão para a sua linha e o resto vai para o Centro.'
          : 'Choose blue: both blue tiles go to your line, and the rest go to the Center.'
      }
    >
      <FactoryDisc>
        <Picked><AzulejoTile color="blue" size="xs" /></Picked>
        <AzulejoTile color="red" size="xs" />
        <AzulejoTile color="yellow" size="xs" />
        <Picked><AzulejoTile color="blue" size="xs" /></Picked>
      </FactoryDisc>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Sua linha' : 'Your line'}><Slots tiles={[null, 'blue', 'blue']} /></Labeled>
        </div>
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Centro' : 'Center'}><Slots tiles={['red', 'yellow']} /></Labeled>
        </div>
      </div>
    </RulesFigure>
  );
};

export const FloorFigure: React.FC<{ variant?: WallVariant; items?: readonly FloorItem[]; caption?: string }> = ({
  variant = 'standard',
  items = [],
  caption,
}) => (
  <RulesFigure caption={caption}>
    <div className="flex gap-1.5">
      {getBoard(variant).floorPenalties.map((penalty, i) => (
        <span key={i} className="flex flex-col items-center gap-1">
          {items[i] ? (
            <AzulejoTile color={items[i]} size="sm" />
          ) : (
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-md border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
          )}
          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>{penalty}</span>
        </span>
      ))}
    </div>
  </RulesFigure>
);

export const TilingFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'Linha cheia: 1 azulejo vai para a Parede e os outros saem. Linhas incompletas esperam a próxima rodada.'
          : 'Full line: 1 tile moves to the Wall and the others are discarded. Unfinished lines wait for the next round.'
      }
    >
      <Slots tiles={['blue', 'blue', 'blue']} />
      <FigureArrow />
      <MiniWall placed={[2, 2]} />
    </RulesFigure>
  );
};

const ADJACENCY_EXAMPLES: Record<'isolated' | 'run' | 'both', readonly Cell[]> = {
  isolated: [],
  run: [[2, 0], [2, 1]],
  both: [[2, 0], [2, 1], [1, 2]],
};

/** One wall-scoring example, with the points worked out by the game's own rule. */
export const AdjacencyExample: React.FC<{ kind: keyof typeof ADJACENCY_EXAMPLES }> = ({ kind }) => {
  const filled = ADJACENCY_EXAMPLES[kind];
  const wall: (Tile | null)[][] = STANDARD_WALL.map((r, row) => r.map((color, col) => (has(filled, row, col) ? color : null)));
  const { horizontalRun, verticalRun, points } = scoreWallPlacement(wall, 2, 2, 'standard');
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-1.5 shrink-0">
      <MiniWall filled={filled} placed={[2, 2]} />
      <PointsBadge>{horizontalRun > 1 && verticalRun > 1 ? `${horizontalRun} + ${verticalRun} = ${points}` : `+${points}`}</PointsBadge>
    </div>
  );
};

const LINE = [0, 1, 2, 3, 4];
const BONUS_EXAMPLES: Record<'row' | 'column' | 'color', readonly Cell[]> = {
  row: LINE.map((i) => [2, i] as const),
  column: LINE.map((i) => [i, 2] as const),
  color: LINE.map((i) => [i, i] as const),
};

export const BonusExample: React.FC<{ kind: keyof typeof BONUS_EXAMPLES }> = ({ kind }) => (
  <div aria-hidden="true" className="flex justify-center mb-1">
    <MiniWall filled={BONUS_EXAMPLES[kind]} cell={13} />
  </div>
);

export const GrayWallFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'Com este azul na Parede, nenhum outro azul entra na mesma linha ou coluna (✕).'
          : 'With this blue on the Wall, no other blue fits in the same row or column (✕).'
      }
    >
      <MiniWall
        variant="variant"
        tiles={{ '1,1': 'blue' }}
        blocked={[...LINE.filter((i) => i !== 1).map((i) => [1, i] as const), ...LINE.filter((i) => i !== 1).map((i) => [i, 1] as const)]}
      />
    </RulesFigure>
  );
};

export const CrystalFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure>
      <Labeled label={pt ? 'Espaços em Dobro' : 'Double Spaces'}><MiniWall variant="crystal_double" cell={22} /></Labeled>
      <Labeled label={pt ? 'Superbônus' : 'Big Bonuses'}><MiniWall variant="crystal_bonus" cell={22} /></Labeled>
    </RulesFigure>
  );
};

export const JokerFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'O Coringa completa a linha vermelha e vai para o espaço vermelho da Parede.'
          : 'The Joker completes the red line and takes the red space on the Wall.'
      }
    >
      <Slots tiles={['red', 'red', 'joker']} />
      <FigureArrow />
      <MiniWall placed={[2, 4]} tiles={{ '2,4': 'joker' }} />
    </RulesFigure>
  );
};

export const DoubleMarkerFigure: React.FC = () => {
  const points = 3;
  return (
    <RulesFigure>
      <span className="flex gap-1.5">
        {TILE_COLORS.map((color) => (
          <span key={color} className="relative inline-flex">
            <AzulejoTile color={color} size="sm" />
            <span className="absolute -bottom-1.5 -right-1.5 rounded-full px-1 text-[10px] font-extrabold" style={{ background: '#020617', color: '#fcd34d' }}>×2</span>
          </span>
        ))}
      </span>
      <span className="flex items-center gap-2">
        <PointsBadge>+{points}</PointsBadge>
        <FigureArrow />
        <PointsBadge>+{points * 2}</PointsBadge>
      </span>
    </RulesFigure>
  );
};
