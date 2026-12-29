import React from 'react';
import { FigureArrow, Labeled, Picked, PointsBadge, RulesFigure } from '../../../components/rulesKit';
import { useLocale } from '../../../i18n';
import {
  DUEL_ALL_TABLET_IDS,
  DUEL_BROKEN_SLOT_PENALTIES,
  DUEL_CORNER_POINTS,
  DUEL_DOME_PLATES,
  DUEL_GRID_SIZE,
  DUEL_PATTERN_LINES,
  DUEL_SCORING_TABLETS,
  DUEL_SPECIAL_ROW_POINTS,
} from '../plates';
import type { DuelColor, DuelScoringTabletId } from '../types';
import { DuelBonusChipBadge, DuelTile } from './DuelTile';

/** A real Dome-Plate from the set, with some of its spaces already holding tiles. */
const DomePlate: React.FC<{ plateId: string; filled?: readonly number[]; size?: 'xxs' | 'sm' }> = ({ plateId, filled = [], size = 'sm' }) => {
  const plate = DUEL_DOME_PLATES.find((p) => p.id === plateId)!;
  return (
    <span className="inline-grid grid-cols-2 gap-0.5 p-1 rounded-lg border" style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-strong)' }}>
      {plate.cells.map((type, i) => (
        <DuelTile key={i} type={type} size={size} ghost={!filled.includes(i)} />
      ))}
    </span>
  );
};

export const DuelCeilingFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const plates = ['dome-j1', null, 'dome-s2', null, 'dome-j4', null, 'dome-s8', null, null];
  return (
    <RulesFigure caption={pt ? 'Seu teto: 9 lugares para Placas de Cúpula, com 4 espaços cada.' : 'Your ceiling: 9 places for Dome-Plates, with 4 spaces each.'}>
      <span className="inline-grid grid-cols-3 gap-1">
        {plates.map((id, i) =>
          id ? (
            <DomePlate key={i} plateId={id} size="xxs" />
          ) : (
            <span key={i} className="rounded-lg border border-dashed min-w-[42px] min-h-[42px]" style={{ borderColor: 'var(--text-muted)' }} />
          )
        )}
      </span>
    </RulesFigure>
  );
};

const FactorySide: React.FC<{ icon: string; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <Labeled label={`${icon} ${label}`}>
    <span className="flex items-end justify-center gap-2 rounded-xl border p-2.5 h-24" style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}>
      {children}
    </span>
  </Labeled>
);

export const DuelFactoryFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'Você pega os 2 vermelhos do Sol. As sobras viram uma pilha na Lua, onde só o topo (destacado) pode ser pego.'
          : 'You take both reds from the Sun. The leftovers form a stack on the Moon, where only the top (outlined) can be taken.'
      }
    >
      <FactorySide icon="☀️" label={pt ? 'Sol' : 'Sun'}>
        <span className="grid grid-cols-2 gap-2.5">
          <Picked round><DuelTile type="red" size="xs" /></Picked>
          <DuelTile type="blue" size="xs" />
          <DuelTile type="yellow" size="xs" />
          <Picked round><DuelTile type="red" size="xs" /></Picked>
        </span>
      </FactorySide>
      <FigureArrow />
      <FactorySide icon="🌙" label={pt ? 'Lua' : 'Moon'}>
        <span className="flex flex-col items-center gap-1.5 px-2">
          <Picked round><DuelTile type="yellow" size="xs" /></Picked>
          <DuelTile type="blue" size="xs" />
        </span>
      </FactorySide>
    </RulesFigure>
  );
};

const LINE_COLORS: readonly DuelColor[] = ['yellow', 'red', 'cyan', 'blue', 'black', 'yellow'];
const LINE_COUNTS: readonly number[] = [1, 1, 3, 2, 0, 0];

export const DuelLinesFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure>
      <Labeled label={pt ? 'Linhas de 1 a 6' : 'Lines 1 to 6'}>
        <span className="flex flex-col gap-0.5">
          {Array.from({ length: DUEL_PATTERN_LINES }, (_, row) => (
            <span key={row} className="flex justify-end gap-0.5">
              {Array.from({ length: row + 1 }, (_, i) =>
                i > row - LINE_COUNTS[row] ? (
                  <DuelTile key={i} type={LINE_COLORS[row]} size="xxs" />
                ) : (
                  <span key={i} className="w-[15px] h-[15px] rounded-full border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
                )
              )}
            </span>
          ))}
        </span>
      </Labeled>
      <div className="space-y-3">
        <Labeled label={pt ? 'Peças Quebradas' : 'Broken Tiles'}>
          {DUEL_BROKEN_SLOT_PENALTIES.map((p) => <PointsBadge key={p} negative>-{p}</PointsBadge>)}
        </Labeled>
        <Labeled label={pt ? '2 fichas da cor = 1 peça' : '2 matching chips = 1 tile'}>
          <DuelBonusChipBadge color="blue" />
          <DuelBonusChipBadge color="blue" />
          <FigureArrow />
          <DuelTile type="blue" size="xs" />
        </Labeled>
        <Labeled label={pt ? '3 fichas quaisquer = 1 peça' : 'Any 3 chips = 1 tile'}>
          <DuelBonusChipBadge color="red" />
          <DuelBonusChipBadge color="yellow" />
          <DuelBonusChipBadge color="black" />
          <FigureArrow />
          <DuelTile type="blue" size="xs" />
        </Labeled>
      </div>
    </RulesFigure>
  );
};

export const DuelPlatesFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <>
      <RulesFigure>
        <Labeled label={pt ? 'Curinga: qualquer cor' : 'Joker: any color'}><DomePlate plateId="dome-j1" /></Labeled>
      </RulesFigure>
      <RulesFigure>
        <span className="flex items-start gap-3 [&>span]:mt-8">
          <Labeled className="w-24" label={pt ? 'Especial: 3 cores cheias…' : 'Special: fill 3 colors…'}><DomePlate plateId="dome-s1" filled={[0, 1, 2]} /></Labeled>
          <FigureArrow />
          <Labeled className="w-24" label={pt ? '…e a ✦ entra sozinha' : '…and the ✦ drops in'}><DomePlate plateId="dome-s1" filled={[0, 1, 2, 3]} /></Labeled>
        </span>
      </RulesFigure>
      <RulesFigure caption={pt ? 'Pontos da ✦ conforme a linha do teto.' : 'Points for the ✦ by ceiling row.'}>
        <span className="flex gap-2.5">
          {DUEL_SPECIAL_ROW_POINTS.map((points, row) => (
            <Labeled key={row} label={`${pt ? 'L' : 'R'}${row + 1}`}><PointsBadge>+{points}</PointsBadge></Labeled>
          ))}
        </span>
      </RulesFigure>
    </>
  );
};

const last = DUEL_GRID_SIZE - 1;
/** Ceiling spaces that each shape-based tablet looks at, as one example. */
const TABLET_SHAPES: Partial<Record<DuelScoringTabletId, (row: number, col: number) => boolean>> = {
  complete_columns: (_, col) => col === 2,
  complete_rows: (row) => row === 2,
  complete_diagonals: (row, col) => row === col || row + col === last,
  corner_domes: (row, col) => String(Math.floor(row / 2) * 3 + Math.floor(col / 2)) in DUEL_CORNER_POINTS,
  outer_ring: (row, col) => row === 0 || row === last || col === 0 || col === last,
};

const TabletPicture: React.FC<{ id: DuelScoringTabletId }> = ({ id }) => {
  const shape = TABLET_SHAPES[id];
  if (id === 'all_jokers') return <DuelTile type="joker" size="md" />;
  if (id === 'empty_specials') return <DuelTile type="special" size="md" ghost />;
  if (!shape) {
    return (
      <span className="grid grid-cols-3 gap-0.5">
        {(['blue', 'cyan', 'yellow', 'red', 'black', 'special'] as const).map((type) => <DuelTile key={type} type={type} size="xxs" />)}
      </span>
    );
  }
  return (
    <span className="grid gap-px" style={{ gridTemplateColumns: `repeat(${DUEL_GRID_SIZE}, 8px)` }}>
      {Array.from({ length: DUEL_GRID_SIZE * DUEL_GRID_SIZE }, (_, i) => (
        <span
          key={i}
          className="w-2 h-2 rounded-full"
          style={
            shape(Math.floor(i / DUEL_GRID_SIZE), i % DUEL_GRID_SIZE)
              ? { background: 'var(--accent-primary)' }
              : { background: 'var(--text-muted)', opacity: 0.35 }
          }
        />
      ))}
    </span>
  );
};

/** All eight scoring tablets; three of them are in each match. */
export const DuelTabletsFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 my-2">
      {DUEL_ALL_TABLET_IDS.map((id) => {
        const tablet = DUEL_SCORING_TABLETS[id];
        return (
          <li key={id} className="flex items-center gap-3 rounded-xl border p-2" style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}>
            <span aria-hidden="true" className="w-14 shrink-0 flex justify-center"><TabletPicture id={id} /></span>
            <span className="text-xs leading-snug">
              <strong className="block" style={{ color: 'var(--text-primary)' }}>{pt ? tablet.titlePt : tablet.titleEn}</strong>
              {pt ? tablet.descPt : tablet.descEn}
            </span>
          </li>
        );
      })}
    </ul>
  );
};
