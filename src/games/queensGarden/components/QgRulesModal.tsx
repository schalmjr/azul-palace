import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import {
  QgAcquireFigure,
  QgFeaturesFigure,
  QgPlantFigure,
  QgScoringFigure,
  QgValuesFigure,
} from './QgRulesFigures';

interface QgRulesModalProps {
  open: boolean;
  onClose: () => void;
}

/** Pictures for each section below, in order. */
const SECTION_FIGURES: readonly React.ReactNode[] = [
  <QgValuesFigure />,
  <QgAcquireFigure />,
  <QgPlantFigure />,
  <QgFeaturesFigure />,
  <QgScoringFigure />,
];

export const QgRulesModal: React.FC<QgRulesModalProps> = ({ open, onClose }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const sections = pt
    ? [
        {
          title: '1. Objetivo (4 Rodadas · Começa com 15 pts & 3 Curingas)',
          body: 'Crie o mais belo jardim hexagonal para a Rainha Maria de Aragão ao longo de 4 rodadas! Cada hexágono combina 1 de 6 cores com 1 de 6 símbolos cujo valor (1 a 6) define tanto o CUSTO para plantar quanto os PONTOS finais.',
        },
        {
          title: '2. Coletar por Cor ou por Símbolo',
          body: 'Escolha uma Cor (pegando apenas símbolos distintos) ou um Símbolo (pegando apenas cores distintas) de toda a Mesa e do Topo da Pilha. De hexágonos idênticos você leva só um, à sua escolha. Seu armazém comporta no máximo 12 peças (incluindo Curingas) e 2 Expansões! Quando uma Expansão na mesa fica sem peças em cima, ela vira revelando seu hexágono impresso e um Pavilhão!',
        },
        {
          title: '3. Plantar no Jardim & Pagar Custos',
          body: 'Para plantar um hexágono (ou Expansão) de custo N (1..6), ele próprio conta como 1; os N-1 restantes são pagos descartando peças do armazém da mesma cor (símbolos distintos) ou do mesmo símbolo (cores distintas) — Curingas (🃏) substituem qualquer peça! Regra de vizinhança: um hexágono com vizinhos deve ter a Cor OU o Símbolo de pelo menos um deles, e nenhum grupo conectado de mesma Cor ou mesmo Símbolo pode ter dois hexágonos idênticos. Ao passar, você pode descartar hexágonos do armazém perdendo o valor de cada um.',
        },
        {
          title: '4. Cercar Ornamentos para Ganhar Curingas!',
          body: 'Preencha os 6 hexágonos ao redor de uma Fonte (+1🃏), Estátua (+2🃏), Banco (+2🃏) ou Pavilhão (+3🃏) para receber Curingas imediatamente! Você também pode comprar uma Expansão em branco (-6 pts) para abrir 7 novos espaços.',
        },
        {
          title: '5. Roda da Rodada & Pontuação Final em Grupos',
          body: 'Ao fim de cada rodada, pontue os 3 alvos da Roda (cada cor vale 1 pt por hexágono; símbolos valem 1 a 3) + 1 pt por Pavilhão (quem passou primeiro perde -1 pt e começa a próxima). Após a 4ª rodada: +1 pt por Curinga guardado, menos o valor das peças que sobrarem no armazém, MAIS cada grupo conectado de 3+ da mesma Cor ou do mesmo Símbolo soma os valores dos símbolos — com +6 de bônus para grupos completos de 6!',
        },
      ]
    : [
        {
          title: '1. Goal (4 Rounds · Start at 15 pts & 3 Jokers)',
          body: 'Arrange a royal hexagonal garden for Queen Maria of Aragon across 4 rounds! Every hexagon combines 1 of 6 colors with 1 of 6 botanical patterns whose value (1–6) is both its placement COST and its scoring VALUE.',
        },
        {
          title: '2. Acquire by Color or Pattern',
          body: 'Declare a Color (taking distinct patterns) or a Pattern (taking distinct colors) across the Display and Round Stack top. Of identical hexagons you take only one, the one you choose. Storage holds at most 12 tiles (including Jokers) and 2 Expansions! When a Display expansion has 0 tiles left on it, it flips face-up to reveal its printed hex and Pavilion!',
        },
        {
          title: '3. Plant in Your Garden & Pay Costs',
          body: 'To place a tile (or Expansion) of cost N (1–6), it counts as 1 toward itself; pay the remaining N−1 by discarding stored tiles of the same color (different patterns) or same pattern (different colors) — Jokers (🃏) fill any gap! Adjacency rule: a hex with neighbors must share Color OR Pattern with at least one of them, and no connected group of one Color or one Pattern may hold two identical hexes. When you pass, you may discard stored hexes, losing the value of each.',
        },
        {
          title: '4. Surround Features for Free Jokers!',
          body: 'Fill all 6 hexes surrounding a Fountain (+1🃏), Statue (+2🃏), Bench (+2🃏), or Pavilion (+3🃏) to immediately earn Jokers! You can also spend -6 pts to place a blank 7-hex Expansion.',
        },
        {
          title: '5. Rotary Wheel & Connected-Group Final Scoring',
          body: 'After each round, score the Wheel’s 3 targets (colors 1 pt per hexagon, patterns 1 to 3) plus +1 pt per Pavilion (first to pass takes 1st Player and -1 pt). After Round 4: +1 pt per remaining Joker, minus pattern values of leftover stored items, PLUS every connected group of 3+ matching Color or matching Pattern scores the sum of its pattern values — with a +6 bonus for full 6-hex groups!',
        },
      ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Regras — Azul: Jardim da Rainha (2021)' : "Rules — Azul: Queen's Garden (2021)"}
      subtitle={pt ? 'Guia oficial da edição hexagonal botânica' : 'Official quick guide to the botanical hexagonal edition'}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {sections.map((sec, i) => (
          <div
            key={sec.title}
            className="rounded-xl p-3 border"
            style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="font-bold text-sm mb-1" style={{ color: 'var(--text-primary)' }}>
              {sec.title}
            </h3>
            {SECTION_FIGURES[i]}
            <p>{sec.body}</p>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
};
