import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import {
  SintraBrokenFigure,
  SintraCascadeFigure,
  SintraDraftFigure,
  SintraGlazierFigure,
  SintraPalaceFigure,
} from './SintraRulesFigures';

interface SintraRulesModalProps {
  open: boolean;
  onClose: () => void;
}

/** Pictures for each section below, in order. */
const SECTION_FIGURES: readonly React.ReactNode[] = [
  null,
  <><SintraDraftFigure /><SintraGlazierFigure /></>,
  <SintraBrokenFigure />,
  <SintraCascadeFigure />,
  <SintraPalaceFigure />,
];

export const SintraRulesModal: React.FC<SintraRulesModalProps> = ({ open, onClose }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const sections = pt
    ? [
        {
          title: '1. Objetivo (6 Rodadas)',
          body: 'Instale vitrais nas 8 janelas do Palácio Real de Sintra movendo seu peão Vidraceiro sobre 8 faixas de padrão dupla-face. Quem tiver mais pontos após a 6ª rodada vence!',
        },
        {
          title: '2. Duas Ações no Seu Turno',
          body: 'A) Escolher & Instalar: pegue todos os vidros de uma cor de uma Fábrica (sobras vão para o Centro) ou do Centro, e coloque-os em qualquer faixa na coluna do seu Vidraceiro ou à DIREITA dela — o Vidraceiro move-se para essa coluna. B) Recuar Vidraceiro: gaste o turno inteiro para mover o Vidraceiro de volta para a faixa ativa mais à esquerda (ele NÃO volta automaticamente entre rodadas!).',
        },
        {
          title: '3. Vidro Quebrado & Peça Inicial',
          body: 'Você é obrigado a colocar em uma faixa alcançável se existir espaço da cor escolhida (ou espaço cinza curinga ★). Vidros excedentes — ou o primeiro jogador a pegar do Centro — avançam na Trilha de Vidro Quebrado (0 até -18). Chegar a -18 desconta 18 pontos na hora e leva o marcador de volta ao 0.',
        },
        {
          title: '4. Completando uma Faixa (Pontuação em Cascata!)',
          body: 'Ao preencher os 5 espaços de uma faixa: ganhe +1 ponto por vidro nela que combine com a Cor Bônus da Rodada, desça 1 vidro para a Janela abaixo (os outros 4 vão para a Torre) e pontue o valor da coluna MAIS o valor de TODAS as janelas à direita que já tenham pelo menos 1 vidro! Na 1ª conclusão a faixa vira para o verso; na 2ª conclusão a faixa é removida.',
        },
        {
          title: '5. Pontuação Final (Lado A vs. Lado B)',
          body: 'Some +1 ponto para cada 3 vidros restantes nas faixas, subtraia a penalidade atual do Vidro Quebrado, e adicione o Bônus do Palácio: no Lado A, cada um dos 4 Ornamentos dá +3/+6/+10 pontos para 2/3/4 vidros ao redor; no Lado B, multiplique o número de janelas completas pela quantidade da sua cor mais presente nas janelas! Empates são resolvidos por menos pontos perdidos em Vidro Quebrado.',
        },
      ]
    : [
        {
          title: '1. Goal (6 Rounds)',
          body: 'Install translucent glass panes into the 8 windows of the Royal Palace of Sintra by guiding your Glazier pawn across 8 double-sided pattern strips. Highest score after Round 6 wins!',
        },
        {
          title: '2. Two Actions on Your Turn',
          body: 'A) Draft & Place: take all panes of one color from any Factory (leftovers go to Center) or from the Center, and place them onto any active strip at or to the RIGHT of your Glazier — your Glazier moves to that column. B) Reset Glazier: spend your turn to move your Glazier back to your leftmost active strip (Glaziers do NOT reset between rounds!).',
        },
        {
          title: '3. Broken Glass & Starting Player',
          body: 'If any reachable strip has a matching space (or gray ★ wild space), you must place there. Excess panes that do not fit — and being first to take from the Center — advance your marker down the Broken Glass Track (0 to -18). Reaching -18 costs 18 points at once and puts the marker back at 0.',
        },
        {
          title: '4. Completing a Strip (Cascading Window Scoring!)',
          body: 'When all 5 spaces on a strip are filled: earn +1 pt per pane matching the current Round Bonus Color, drop 1 pane into the Palace Window below (4 go to the Tower), and score that column’s printed value PLUS every column to its RIGHT that already holds at least 1 pane! On 1st completion the strip flips to its reverse side; on 2nd completion the strip is removed.',
        },
        {
          title: '5. End-of-Game Scoring (Side A vs. Side B)',
          body: 'Gain +1 pt per 3 leftover panes on strips, subtract your current Broken Glass Track penalty, and add your Palace Bonus: Side A awards +3/+6/+10 pts per Ornament with 2/3/4 surrounding window panes; Side B multiplies your completed windows by the highest count of any single color across all your windows! Ties go to fewest total Broken Glass points lost.',
        },
      ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Regras — Azul: Vitrais de Sintra' : 'Rules — Azul: Stained Glass of Sintra'}
      subtitle={pt ? 'Guia rápido oficial da edição de 2018' : 'Official quick guide to the 2018 standalone sequel'}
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
