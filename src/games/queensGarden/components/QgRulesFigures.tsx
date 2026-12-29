import React from 'react';
import { FigureArrow, Labeled, PointsBadge, RulesFigure } from '../../../components/rulesKit';
import { useLocale } from '../../../i18n';
import { axialToPixel, HEX_DIRS, QG_COLORS, QG_FEATURE_JOKERS, QG_PATTERN_VALUE, QG_PATTERNS, QG_ROUND_WHEEL } from '../hex';
import type { QgColor, QgFeature, QgPattern } from '../types';
import { QG_COLOR_VISUALS, QG_FEATURE_VISUALS, QG_PATTERN_VISUALS, QgHexTileSvg } from './QgHexTile';

interface Placed {
  q: number;
  r: number;
  color: QgColor;
  pattern: QgPattern;
  selected?: boolean;
}

const HEX_PX = 34; // QgHexTileSvg size "sm"
const HEX_RADIUS = 17;

/** A few hexagons laid out side by side as in the garden, optionally around an ornament. */
const MiniGarden: React.FC<{ hexes: readonly Placed[]; feature?: QgFeature }> = ({ hexes, feature }) => {
  const spots = hexes.map((h) => axialToPixel(h.q, h.r, HEX_RADIUS));
  const minX = Math.min(...spots.map((p) => p.x));
  const minY = Math.min(...spots.map((p) => p.y));
  const width = Math.max(...spots.map((p) => p.x)) - minX + HEX_PX;
  const height = Math.max(...spots.map((p) => p.y)) - minY + HEX_PX;
  return (
    <span className="relative inline-block shrink-0" style={{ width, height }}>
      {hexes.map((h, i) => (
        <span key={i} className="absolute" style={{ left: spots[i].x - minX, top: spots[i].y - minY, zIndex: h.selected ? 1 : undefined }}>
          <QgHexTileSvg color={h.color} pattern={h.pattern} selected={h.selected} />
        </span>
      ))}
      {feature && (
        <span className="absolute flex items-center justify-center text-xl" style={{ left: -minX, top: -minY, width: HEX_PX, height: HEX_PX }}>
          {QG_FEATURE_VISUALS[feature].icon}
        </span>
      )}
    </span>
  );
};

const JokerHex: React.FC = () => (
  <svg width={HEX_PX} height={HEX_PX} viewBox="0 0 44 44" className="shrink-0">
    <polygon points="22,2 40,12 40,32 22,42 4,32 4,12" fill="#cbd5e1" stroke="#fde68a" strokeWidth="1.7" />
    <text x="22" y="23" textAnchor="middle" dominantBaseline="central" fontSize="19">🃏</text>
  </svg>
);

export const QgValuesFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure caption={pt ? 'Os 6 símbolos: o número é o custo e também o valor.' : 'The 6 patterns: the number is both the cost and the value.'}>
      <span className="grid grid-cols-3 sm:grid-cols-6 gap-x-5 gap-y-2">
        {QG_PATTERNS.map((pattern, i) => (
          <Labeled key={pattern} label={`${pt ? QG_PATTERN_VISUALS[pattern].pt : QG_PATTERN_VISUALS[pattern].en} ${QG_PATTERN_VALUE[pattern]}`}>
            <QgHexTileSvg color={QG_COLORS[i]} pattern={pattern} size="md" />
          </Labeled>
        ))}
      </span>
    </RulesFigure>
  );
};

export const QgAcquireFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure>
      <Labeled label={pt ? 'Uma cor, símbolos diferentes' : 'One color, different patterns'}>
        <QgHexTileSvg color="blue" pattern="tree" />
        <QgHexTileSvg color="blue" pattern="flower" />
        <QgHexTileSvg color="blue" pattern="mosaic" />
      </Labeled>
      <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>{pt ? 'ou' : 'or'}</span>
      <Labeled label={pt ? 'Um símbolo, cores diferentes' : 'One pattern, different colors'}>
        <QgHexTileSvg color="blue" pattern="bird" />
        <QgHexTileSvg color="yellow" pattern="bird" />
        <QgHexTileSvg color="lavender" pattern="bird" />
      </Labeled>
    </RulesFigure>
  );
};

export const QgPlantFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const cost = QG_PATTERN_VALUE.flower;
  const neighbor = { q: 0, r: 0, color: 'green', pattern: 'bird' } as const;
  return (
    <>
      <RulesFigure
        caption={
          pt
            ? `A Flor custa ${cost}: ela conta como 1, e você descarta mais ${cost - 1} da mesma cor. O Coringa substitui um.`
            : `The Flower costs ${cost}: it counts as 1, and you discard ${cost - 1} more of the same color. The Joker stands in for one.`
        }
      >
        <Labeled label={pt ? 'Plante' : 'Plant'}><QgHexTileSvg color="green" pattern="flower" selected /></Labeled>
        <span className="text-lg font-bold" style={{ color: 'var(--accent-primary)' }}>+</span>
        <Labeled label={pt ? 'Descarte' : 'Discard'}>
          <QgHexTileSvg color="green" pattern="tree" />
          <QgHexTileSvg color="green" pattern="bird" />
          <JokerHex />
        </Labeled>
      </RulesFigure>
      <RulesFigure caption={pt ? 'O novo hexágono (destacado) precisa combinar com um vizinho.' : 'The new hexagon (outlined) must match a neighbor.'}>
        <Labeled className="w-20 self-start" label={pt ? '✓ Mesma cor' : '✓ Same color'}>
          <MiniGarden hexes={[neighbor, { q: 1, r: 0, color: 'green', pattern: 'star', selected: true }]} />
        </Labeled>
        <Labeled className="w-20 self-start" label={pt ? '✓ Mesmo símbolo' : '✓ Same pattern'}>
          <MiniGarden hexes={[neighbor, { q: 1, r: 0, color: 'yellow', pattern: 'bird', selected: true }]} />
        </Labeled>
        <Labeled className="w-20 self-start" label={pt ? '✕ Nada em comum' : '✕ Nothing shared'}>
          <MiniGarden hexes={[neighbor, { q: 1, r: 0, color: 'blue', pattern: 'tree', selected: true }]} />
        </Labeled>
      </RulesFigure>
    </>
  );
};

/** Six hexagons, each sharing a color or a pattern with the next, so the ring is a legal one. */
const RING: readonly (readonly [QgColor, QgPattern])[] = [
  ['blue', 'tree'],
  ['blue', 'bird'],
  ['yellow', 'bird'],
  ['yellow', 'flower'],
  ['purple', 'flower'],
  ['purple', 'tree'],
];

export const QgFeaturesFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  return (
    <RulesFigure>
      <MiniGarden feature="fountain" hexes={HEX_DIRS.map(([q, r], i) => ({ q, r, color: RING[i][0], pattern: RING[i][1] }))} />
      <FigureArrow />
      <span className="grid grid-cols-2 gap-x-4 gap-y-2">
        {(Object.keys(QG_FEATURE_JOKERS) as QgFeature[]).map((feature) => (
          <Labeled key={feature} label={pt ? QG_FEATURE_VISUALS[feature].pt : QG_FEATURE_VISUALS[feature].en}>
            <span className="text-xl leading-none">{QG_FEATURE_VISUALS[feature].icon}</span>
            <PointsBadge>+{QG_FEATURE_JOKERS[feature]} 🃏</PointsBadge>
          </Labeled>
        ))}
      </span>
    </RulesFigure>
  );
};

const GROUP: readonly Placed[] = [
  { q: 0, r: 0, color: 'green', pattern: 'bird' },
  { q: 1, r: 0, color: 'green', pattern: 'flower' },
  { q: 0, r: 1, color: 'green', pattern: 'butterfly' },
];

export const QgScoringFigure: React.FC = () => {
  const pt = useLocale() === 'pt-BR';
  const values = GROUP.map((h) => QG_PATTERN_VALUE[h.pattern]);
  return (
    <>
      <RulesFigure caption={pt ? 'O que a Roda pontua em cada rodada, por hexágono.' : 'What the Wheel scores each round, per hexagon.'}>
        <span className="grid grid-cols-2 gap-x-6 gap-y-3">
          {Object.entries(QG_ROUND_WHEEL).map(([round, targets]) => (
            <Labeled key={round} label={`${pt ? 'Rodada' : 'Round'} ${round}`}>
              {targets.map((target, i) => (
                <span key={i} className="flex flex-col items-center gap-0.5 w-9">
                  <svg width="30" height="30" viewBox="0 0 44 44">
                    <polygon
                      points="22,2 40,12 40,32 22,42 4,32 4,12"
                      fill={target.color ? QG_COLOR_VISUALS[target.color].bg : 'var(--bg-slot)'}
                      stroke={target.color ? QG_COLOR_VISUALS[target.color].border : 'var(--text-muted)'}
                      strokeWidth="1.7"
                    />
                    {target.pattern && (
                      <text x="22" y="23" textAnchor="middle" dominantBaseline="central" fontSize="20" fill="var(--text-primary)">
                        {QG_PATTERN_VISUALS[target.pattern].icon}
                      </text>
                    )}
                  </svg>
                  <span className="text-[11px] font-extrabold" style={{ color: 'var(--accent-primary)' }}>+{target.pointsPerHex}</span>
                </span>
              ))}
            </Labeled>
          ))}
        </span>
      </RulesFigure>
      <RulesFigure caption={pt ? 'Fim do jogo: 3 ou mais conectados da mesma cor (ou do mesmo símbolo) somam seus valores.' : 'Game end: 3 or more connected hexagons of one color (or one pattern) add up their values.'}>
        <MiniGarden hexes={GROUP} />
        <PointsBadge>{values.join(' + ')} = {values.reduce((a, b) => a + b, 0)}</PointsBadge>
      </RulesFigure>
    </>
  );
};
