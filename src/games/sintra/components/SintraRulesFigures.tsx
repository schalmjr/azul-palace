import React from 'react';
import { FactoryDisc, FigureArrow, Labeled, Picked, PointsBadge, RulesFigure } from '../../../components/rulesKit';
import { useLocale } from '../../../i18n';
import { computeCascadingWindowScore } from '../rules';
import {
  SINTRA_BROKEN_PENALTIES,
  SINTRA_COLUMNS,
  SINTRA_ORNAMENT_POINTS,
  SINTRA_STRIP_SET,
  SINTRA_WINDOW_VALUES,
} from '../strips';
import type { SintraColor } from '../types';
import { SintraPaneTile } from './SintraPaneTile';

const GLAZIER_COLUMN = 3;

const Glazier: React.FC = () => (
  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[13px] ring-2 ring-amber-300 bg-slate-900">🧑‍🎨</span>
);

/** The 8 strips with the Glazier standing over one of them. */
export const SintraGlazierFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={
        pt
          ? 'O Vidraceiro alcança a própria coluna e todas à direita. As da esquerda (apagadas) só voltam se você recuar.'
          : 'The Glazier reaches its own column and every one to the right. The faded ones on the left need a reset first.'
      }
    >
      <div className="overflow-x-auto max-w-full pb-1">
        <div className="flex gap-1 w-max mx-auto">
          {SINTRA_STRIP_SET.map((strip, col) => (
            <div key={strip.id} className={`flex flex-col items-center gap-1 ${col < GLAZIER_COLUMN ? 'opacity-35' : ''}`}>
              <span className="h-8 flex items-center">{col === GLAZIER_COLUMN && <Glazier />}</span>
              <span
                className="flex flex-col gap-0.5 rounded-lg p-1 border"
                style={{ background: 'var(--bg-slot)', borderColor: col < GLAZIER_COLUMN ? 'var(--border-subtle)' : 'var(--accent-primary)' }}
              >
                {strip.sideA.map((color, i) => (
                  <SintraPaneTile key={i} color={color} size="xs" ghost />
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </RulesFigure>
  );
};

export const SintraDraftFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure caption={pt ? 'Escolha o rosa: leve os 2 rosas. O resto vai para o Centro.' : 'Choose pink: take both pink panes. The rest go to the Center.'}>
      <FactoryDisc>
        <Picked><SintraPaneTile color="pink" size="xs" /></Picked>
        <SintraPaneTile color="blue" size="xs" />
        <SintraPaneTile color="white" size="xs" />
        <Picked><SintraPaneTile color="pink" size="xs" /></Picked>
      </FactoryDisc>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Sua faixa' : 'Your strip'}>
            <SintraPaneTile color="pink" size="xs" />
            <SintraPaneTile color="pink" size="xs" />
          </Labeled>
        </div>
        <div className="flex items-center gap-2">
          <FigureArrow />
          <Labeled label={pt ? 'Centro' : 'Center'}>
            <SintraPaneTile color="blue" size="xs" />
            <SintraPaneTile color="white" size="xs" />
          </Labeled>
        </div>
      </div>
    </RulesFigure>
  );
};

export const SintraBrokenFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure
      caption={pt ? 'Cada vidro quebrado avança 1 espaço. No último, pague 18 pontos e volte ao começo.' : 'Each broken pane moves you 1 space. On the last one, pay 18 points and go back to the start.'}
    >
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 w-full max-w-sm">
        {SINTRA_BROKEN_PENALTIES.map((penalty, i) => (
          <span
            key={i}
            className="rounded-md py-1.5 text-center text-[11px] font-extrabold border"
            style={{
              color: 'var(--text-primary)',
              background: `color-mix(in srgb, #e11d48 ${i * 7}%, var(--bg-slot))`,
              borderColor: 'var(--border-subtle)',
            }}
          >
            {penalty === 0 ? '0' : `-${penalty}`}
          </span>
        ))}
      </div>
    </RulesFigure>
  );
};

const Window: React.FC<{ pane?: SintraColor; outlined?: boolean }> = ({ pane, outlined = false }) => (
  <span
    className="flex flex-col items-center gap-0.5 rounded-t-full rounded-b-md px-1 pt-2.5 pb-1 border"
    style={{ background: 'var(--bg-slot)', borderColor: outlined ? 'var(--accent-primary)' : 'var(--border-subtle)', borderWidth: outlined ? 2 : 1 }}
  >
    <span className="w-[22px] h-[22px] rounded border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
    {pane ? (
      <SintraPaneTile color={pane} size="xs" />
    ) : (
      <span className="w-[22px] h-[22px] rounded border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
    )}
  </span>
);

const COMPLETED_COLUMN = 2;
const WINDOW_PANES: readonly (SintraColor | undefined)[] = ['orange', undefined, 'yellow', undefined, 'pink', 'white', undefined, 'blue'];

export const SintraCascadeFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const windows = WINDOW_PANES.map((pane) => ({ top: null, bottom: pane ?? null }));
  const counted = Array.from({ length: SINTRA_COLUMNS }, (_, c) => c).filter(
    (c) => c === COMPLETED_COLUMN || (c > COMPLETED_COLUMN && WINDOW_PANES[c])
  );
  const total = computeCascadingWindowScore({ windows }, COMPLETED_COLUMN);
  return (
    <RulesFigure
      caption={
        pt
          ? 'Você completou a coluna destacada: some o valor dela e o das janelas com vidro à direita. As da esquerda não contam.'
          : 'You completed the outlined column: add its value and those of the windows with glass to its right. Ones to the left do not count.'
      }
    >
      <div className="overflow-x-auto max-w-full pb-1">
        <div className="flex gap-0.5 w-max mx-auto">
          {WINDOW_PANES.map((pane, c) => (
            <span key={c} className="flex flex-col items-center gap-1">
              <Window pane={pane} outlined={c === COMPLETED_COLUMN} />
              <span
                className="w-6 rounded-full text-center text-xs font-extrabold"
                style={
                  counted.includes(c)
                    ? { background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {SINTRA_WINDOW_VALUES[c]}
              </span>
            </span>
          ))}
        </div>
      </div>
      <PointsBadge>
        {counted.map((c) => SINTRA_WINDOW_VALUES[c]).join(' + ')} = {total}
      </PointsBadge>
    </RulesFigure>
  );
};

const ORNAMENT_PANES: readonly SintraColor[] = ['blue', 'yellow', 'pink', 'orange'];

export const SintraPalaceFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const best = 3;
  const complete = 2;
  return (
    <>
      <RulesFigure caption={pt ? 'Lado A: vidros em volta de cada Ornamento.' : 'Side A: panes around each Ornament.'}>
        {[2, 3, 4].map((count) => (
          <span key={count} className="flex flex-col items-center gap-1.5">
            <span className="relative grid grid-cols-2 gap-x-5 gap-y-1">
              {ORNAMENT_PANES.map((color, i) =>
                i < count ? (
                  <SintraPaneTile key={color} color={color} size="xs" />
                ) : (
                  <span key={color} className="w-[22px] h-[22px] rounded border border-dashed" style={{ borderColor: 'var(--text-muted)' }} />
                )
              )}
              <span className="absolute inset-0 flex items-center justify-center text-lg" style={{ color: 'var(--accent-primary)' }}>❖</span>
            </span>
            <PointsBadge>+{SINTRA_ORNAMENT_POINTS[count]}</PointsBadge>
          </span>
        ))}
      </RulesFigure>
      <RulesFigure
        caption={
          pt
            ? `Lado B: ${complete} janelas completas × ${best} vidros da cor que mais aparece (azul).`
            : `Side B: ${complete} completed windows × ${best} panes of your most common color (blue).`
        }
      >
        <span className="flex gap-1.5">
          {([['blue', 'pink'], ['blue', 'blue']] as const).map((panes, i) => (
            <span
              key={i}
              className="flex flex-col gap-0.5 rounded-t-full rounded-b-md px-1 pt-2.5 pb-1 border"
              style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
            >
              {panes.map((color, j) => <SintraPaneTile key={j} color={color} size="xs" />)}
            </span>
          ))}
        </span>
        <PointsBadge>{complete} × {best} = {complete * best}</PointsBadge>
      </RulesFigure>
    </>
  );
};
