import React from 'react';
import type { GameState } from '../types/game';
import { useLocale } from '../i18n';

interface TutorialBannerProps {
  state: GameState;
  hasSelection: boolean;
  compact?: boolean;
  onDismiss: () => void;
}

export const TutorialBanner: React.FC<TutorialBannerProps> = ({ state, hasSelection, compact = false, onDismiss }) => {
  const pt = useLocale() === 'pt-BR';
  if (!state.tutorialActive) return null;

  let title = '';
  let body = '';
  let stepLabel = '';

  if (state.phase === 'round_recap') {
    stepLabel = pt ? 'Passo 4 de 4' : 'Step 4 of 4';
    title = pt ? 'Pontuação da Parede e Penalidades!' : 'Wall-Tiling & Scoring!';
    body = pt
      ? 'Cada linha de padrão completa move 1 azulejo para a Parede. Azulejos conectados somam pontos em linha e coluna! Continue para jogar o resto da partida.'
      : 'Every completed Pattern Line moves 1 tile onto your Wall. Connected tiles score along both horizontal and vertical runs! Continue to play out the full match.';
  } else if (state.tutorialStep === 0 && !hasSelection) {
    stepLabel = pt ? 'Passo 1 de 4' : 'Step 1 of 4';
    title = pt ? 'Escolha uma cor em qualquer Fábrica' : 'Pick a color from any Factory Display';
    body = pt
      ? 'Toque em qualquer azulejo de uma Fábrica (por exemplo, os 2 Cobalto na Fábrica 1). Você sempre leva TODOS os azulejos daquela cor — e os restantes vão para o Centro!'
      : 'Tap any tile in a Factory Display (try the 2 Cobalt tiles in Factory 1). You always take ALL tiles of that color, and the leftover tiles spill into the Center!';
  } else if (state.tutorialStep === 0 && hasSelection) {
    stepLabel = pt ? 'Passo 2 de 4' : 'Step 2 of 4';
    title = pt ? 'Coloque em uma Linha de Padrão' : 'Place onto a Pattern Line';
    body = pt
      ? 'Toque em uma Linha destacada no seu tabuleiro (tente a Linha 2 para encaixe exato!). Excesso de azulejos cai na Linha do Chão e tira pontos.'
      : 'Tap a highlighted Pattern Line on your board (try Row 2 for an exact fit!). Any extra tiles that do not fit spill to your Floor Line for negative points.';
  } else if (state.tutorialStep === 1) {
    stepLabel = pt ? 'Passo 3 de 4' : 'Step 3 of 4';
    title = pt ? 'Experimente pegar do Centro (ou de outra Fábrica)' : 'Try drafting from the Center (or another Factory)';
    body = pt
      ? 'As sobras se acumulam no Centro! O primeiro jogador a pegar do Centro recebe o Marcador ① (-1 ponto agora, mas começa jogando na próxima rodada).'
      : 'Leftover tiles pile up in the Center! The first player to draft from the Center also takes the ① Marker (-1 point now, but you go first next round).';
  } else {
    stepLabel = pt ? 'Passo 3 de 4' : 'Step 3 of 4';
    title = pt ? 'Continue até esvaziar a mesa' : 'Keep drafting until the table is empty';
    body = pt
      ? 'Complete linhas para pontuar na Parede no fim da rodada. Observe os números verdes (+pts) de prévia ao selecionar uma cor!'
      : 'Complete Pattern Lines so they tile onto your Wall at round end. Watch the green (+pts) preview badges whenever you pick a color!';
  }

  return (
    <div
      className={`rounded-2xl border flex items-start justify-between shadow-md ${compact ? 'px-2.5 py-1.5 gap-1' : 'px-4 py-3 gap-3'}`}
      style={{
        background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.2), rgba(234, 179, 8, 0.14))',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Tutorial Guiado' : 'Guided Tutorial'} · {stepLabel}
          </span>
          <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
            {title}
          </strong>
        </div>
        <p className={compact ? 'text-[11px] leading-snug mt-0.5' : 'text-xs sm:text-sm mt-1 leading-relaxed'} style={{ color: 'var(--text-secondary)' }}>
          {body}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg hover:bg-white/10 cursor-pointer"
        style={{ color: 'var(--text-muted)' }}
      >
        {pt ? 'Sair' : 'Exit'}
      </button>
    </div>
  );
};
