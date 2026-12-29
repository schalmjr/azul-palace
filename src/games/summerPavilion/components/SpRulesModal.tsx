import React from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { useLocale } from '../../../i18n';
import { SP_WILD_ORDER } from '../board';
import { SP_COLOR_VISUALS, SpDiamondTile } from './SpDiamondTile';
import { SpBonusFigure, SpDraftFigure, SpNumberBonuses, SpPlaceFigure, SpStarBonuses } from './SpRulesFigures';

interface SpRulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const SpRulesModal: React.FC<SpRulesModalProps> = ({ open, onClose }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Regras — Azul: Pavilhão de Verão' : 'Rules — Azul: Summer Pavilion'}
      subtitle={
        pt
          ? 'Guia completo das 6 rodadas, curingas rotativos e bônus de estrela.'
          : 'Complete guide to the 6 rounds, rotating wilds, and star scoring.'
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {/* Wild color sequence */}
        <section className="p-3 rounded-xl border" style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}>
          <h2 className="font-bold text-sm mb-2" style={{ color: 'var(--text-primary)' }}>
            ★ {pt ? '6 Rodadas & Cor Curinga Rotativa' : '6 Rounds & Rotating Wild Color'}
          </h2>
          <p className="mb-2">
            {pt
              ? 'Cada jogador começa com 5 pontos (mínimo 1). Em cada rodada, uma cor diferente atua como Curinga e pode substituir qualquer outra cor na hora de pagar por um espaço:'
              : 'Every player starts at 5 points (score never drops below 1). Each round, a different color acts as Wild and can substitute for other colors when paying for a space:'}
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {SP_WILD_ORDER.map((c, idx) => {
              const vis = SP_COLOR_VISUALS[c];
              return (
                <div
                  key={c}
                  className="rounded-lg px-2 py-1 text-center font-bold text-[11px]"
                  style={{ background: vis.bg, color: vis.ink }}
                >
                  <span aria-hidden="true" className="flex justify-center mb-0.5"><SpDiamondTile color={c} size="xs" isWild /></span>
                  R{idx + 1} · {pt ? vis.pt : vis.en}
                </div>
              );
            })}
          </div>
        </section>

        {/* Phase 1 */}
        <section className="space-y-1.5">
          <h2 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            1. {pt ? 'Fase 1 — Adquirir Peças (Draft)' : 'Phase 1 — Acquire Tiles (Drafting)'}
          </h2>
          <SpDraftFigure />
          <ul className="list-disc pl-5 space-y-1">
            <li>
              {pt
                ? 'Pegue todas as peças de UMA cor não-curinga de uma Fábrica (sobras vão ao Centro) ou do Centro da Mesa.'
                : 'Take all tiles of ONE non-wild color from a Factory (leftovers move to Center) or from the Center.'}
            </li>
            <li>
              <strong>{pt ? 'Curinga Obrigatório (+1★):' : 'Mandatory Wild (+1★):'}</strong>{' '}
              {pt
                ? 'Se houver 1 ou mais curingas nessa mesma Fábrica ou no Centro, você DEVE pegar também exatamente 1 curinga.'
                : 'If 1 or more wild tiles are on that same Factory/Center, you MUST also take exactly 1 wild tile.'}
            </li>
            <li>
              {pt
                ? 'Se uma Fábrica ou o Centro tiver APENAS curingas, você pode pegar apenas 1 curinga.'
                : 'If a Factory or Center contains ONLY wild tiles, you may take just 1 wild tile.'}
            </li>
            <li>
              <strong>{pt ? 'Marcador de 1º Jogador:' : 'Start Player Token:'}</strong>{' '}
              {pt
                ? 'O primeiro a pegar do Centro leva o marcador, perde 1 ponto por peça pega nessa jogada (incluindo o curinga), mas joga primeiro na Fase 2 e na próxima rodada.'
                : 'The first player to draft from Center takes the token, loses 1 point per tile taken on that turn (including any wild), and goes first in Phase 2 and next round.'}
            </li>
          </ul>
        </section>

        {/* Phase 2 */}
        <section className="space-y-1.5">
          <h2 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            2. {pt ? 'Fase 2 — Colocar Peças & Pontuar' : 'Phase 2 — Play Tiles & Score'}
          </h2>
          <SpPlaceFigure />
          <SpBonusFigure />
          <ul className="list-disc pl-5 space-y-1">
            <li>
              {pt
                ? 'No seu turno, coloque 1 peça em um espaço vazio (1 a 6) de uma estrela ou passe. O número indica quantas peças daquela cor (ou curingas) você precisa gastar: 1 vai para o tabuleiro e as outras vão para a Torre.'
                : 'On your turn, place 1 tile on an empty star space (1–6) or pass. The space number is the total tiles you spend: 1 goes onto the space and the rest go to the discard Tower.'}
            </li>
            <li>
              <strong>{pt ? 'Regra do Curinga:' : 'Wild Tile Rule:'}</strong>{' '}
              {pt
                ? 'Você precisa usar pelo menos 1 peça da cor real do espaço — um curinga nunca pode ser colocado no lugar de outra cor.'
                : 'You must include at least 1 tile matching the placed color — a wild tile can never sit on a space whose color it substitutes.'}
            </li>
            <li>
              <strong>{pt ? 'Estrela Central:' : 'Center Star:'}</strong>{' '}
              {pt
                ? 'Aceita qualquer cor, desde que todas as 6 peças sejam de cores diferentes.'
                : 'Accepts any color, as long as all 6 spaces hold 6 different colors.'}
            </li>
            <li>
              <strong>{pt ? 'Pontuação Imediata:' : 'Immediate Scoring:'}</strong>{' '}
              {pt
                ? 'Ganhe 1 ponto pela peça colocada + 1 ponto para cada peça conectada a ela dentro da mesma estrela (1 a 6 pts).'
                : 'Score 1 point for the placed tile + 1 point for each connected tile within that same star (1–6 pts).'}
            </li>
            <li>
              <strong>{pt ? 'Bônus de Suprimento:' : 'Bonus Supply Chains:'}</strong>{' '}
              {pt
                ? 'Cerque um Pilar (4 espaços) → pegue +1 peça do Suprimento; Estátua (4 espaços) → +2 peças; Janela (2 espaços: 5 e 6) → +3 peças!'
                : 'Surround a Pillar (4 spaces) → pick +1 tile from Supply; Statue (4 spaces) → +2 tiles; Window (2 spaces: 5 & 6) → +3 tiles!'}
            </li>
            <li>
              <strong>{pt ? 'Passar & Guardar nos Cantos:' : 'Passing & Corner Storage:'}</strong>{' '}
              {pt
                ? 'Ao passar, guarde até 4 peças nos cantos do tabuleiro para a próxima rodada (dica: guarde peças da cor curinga seguinte!). Peças extras são descartadas por -1 pt cada.'
                : 'When passing, keep up to 4 tiles in your board’s corners for next round (tip: save next round’s wild color!). Extra tiles are discarded at -1 pt each.'}
            </li>
          </ul>
        </section>

        {/* End of Game */}
        <section className="space-y-1.5">
          <h2 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
            3. {pt ? 'Pontuação Final (após Rodada 6)' : 'Final Scoring (after Round 6)'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}>
              <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                {pt ? 'Estrelas Completas' : 'Completed Stars'}
              </div>
              <SpStarBonuses />
              <p>
                {pt
                  ? 'Multicolorida +12 · Vermelha +14 · Azul +15 · Amarela +16 · Laranja +17 · Verde +18 · Roxa +20'
                  : 'Multicolor +12 · Red +14 · Blue +15 · Yellow +16 · Orange +17 · Green +18 · Purple +20'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl border" style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}>
              <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                {pt ? 'Todos os 7 Números' : 'All 7 of a Number'}
              </div>
              <SpNumberBonuses />
              <p>
                {pt
                  ? 'Todos os 1s: +4 · Todos os 2s: +8 · Todos os 3s: +12 · Todos os 4s: +16 · Peças não usadas na Rodada 6: -1 cada.'
                  : 'All 1s: +4 · All 2s: +8 · All 3s: +12 · All 4s: +16 · Unused tiles after Round 6: -1 each.'}
              </p>
            </div>
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <strong>{pt ? 'Lado B (Monocromático):' : 'B-Side (Monochrome):'}</strong>{' '}
            {pt
              ? 'Todas as 7 estrelas começam neutras — decida durante a partida se cada estrela será de cor única ou multicolorida (repetições são permitidas!).'
              : 'All 7 stars start neutral — decide during play whether each star becomes single-color or multicolor (duplicates are allowed!).'}
          </p>
        </section>
      </div>
    </ModalDialog>
  );
};
