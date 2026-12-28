import React from 'react';
import type { GameState } from '../types/game';
import type { CoachAdvice } from '../engine/ai';
import { TILE_LABELS, useLocale } from '../i18n';
import type { SelectedDraft } from './FactoryArea';
import { AzulejoTile } from './AzulejoTile';

interface TurnBarProps {
  state: GameState;
  canInteract: boolean;
  viewingIndex: number;
  /** The last move's tiles are still landing on the previous player's board */
  landing: boolean;
  selected: SelectedDraft | null;
  /** Set when the coach has no card of its own on screen (phones). No advice means it is still thinking. */
  coach: { advice: CoachAdvice | null; revealed: boolean; onToggle: () => void } | null;
  onCancelSelection: () => void;
  onViewActive: () => void;
}

/** One line above the board saying what to do now. It keeps its height so the board never jumps. */
export const TurnBar: React.FC<TurnBarProps> = ({
  state,
  canInteract,
  viewingIndex,
  landing,
  selected,
  coach,
  onCancelSelection,
  onViewActive,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const active = state.players[state.activePlayerIndex];

  let icon: React.ReactNode = null;
  let text: React.ReactNode;
  let action: { label: string; onClick: () => void } | null = null;

  if (state.phase !== 'drafting') {
    icon =
      state.phase === 'wall_choice' && canInteract && state.pendingWallChoice ? (
        <AzulejoTile color={state.pendingWallChoice.color} size="xs" />
      ) : (
        <span aria-hidden="true">🏛️</span>
      );
    text =
      state.phase === 'wall_choice'
        ? canInteract
          ? pt
            ? `Escolha uma coluna destacada na Linha ${(state.pendingWallChoice?.row ?? 0) + 1} da parede.`
            : `Pick a highlighted column in Row ${(state.pendingWallChoice?.row ?? 0) + 1} of the wall.`
          : pt
            ? `Aguardando ${active.name} escolher uma coluna…`
            : `Waiting for ${active.name} to choose a column…`
        : pt
          ? `Fim da Rodada ${state.round}: pontuando as paredes. Toque para pular.`
          : `End of Round ${state.round}: scoring the walls. Tap to skip.`;
  } else if (!canInteract) {
    icon = <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />;
    text = active.isAI
      ? pt
        ? `${active.name} está escolhendo azulejos…`
        : `${active.name} is choosing tiles…`
      : pt
        ? `Aguardando a jogada de ${active.name}…`
        : `Waiting for ${active.name}'s turn…`;
  } else if (viewingIndex !== state.activePlayerIndex && !landing) {
    const name = state.players[viewingIndex].name;
    icon = <span aria-hidden="true">👀</span>;
    text = pt ? `Vendo o tabuleiro de ${name}` : `Viewing ${name}'s board`;
    action = { label: pt ? 'Voltar' : 'Back', onClick: onViewActive };
  } else if (selected) {
    icon = <AzulejoTile color={selected.color} size="xs" />;
    text = (
      <>
        <strong style={{ color: 'var(--text-primary)' }}>
          {selected.count} × {TILE_LABELS[locale][selected.color]}
        </strong>{' '}
        {pt ? '· toque em uma linha ou no Chão' : '· tap a line or the Floor'}
      </>
    );
    action = { label: pt ? 'Cancelar' : 'Cancel', onClick: onCancelSelection };
  } else if (coach?.revealed) {
    icon = <span aria-hidden="true">💡</span>;
    text = coach.advice
      ? pt
        ? coach.advice.reasonPt
        : coach.advice.reasonEn
      : pt
        ? 'Pensando…'
        : 'Thinking…';
    action = { label: pt ? 'Ocultar' : 'Hide', onClick: coach.onToggle };
  } else {
    // What the previous player just did, so their move isn't missed
    const last = state.lastAction && state.log.find((entry) => entry.kind === 'draft');
    text = last ? (pt ? last.textPt : last.textEn) : pt ? 'Escolha uma cor em uma Fábrica.' : 'Pick a color from a Factory.';
    if (coach) action = { label: pt ? '💡 Sugerir' : '💡 Suggest', onClick: coach.onToggle };
  }

  return (
    <div
      role="status"
      className="turn-bar rounded-xl px-3 border flex items-center gap-2 text-xs leading-tight"
      style={{
        background: 'var(--bg-surface-alt)',
        borderColor: selected && canInteract ? 'var(--accent-primary)' : 'var(--border-subtle)',
        color: 'var(--text-secondary)',
      }}
    >
      {icon}
      <span className="flex-1 min-w-0">{text}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="shrink-0 min-h-8 px-2.5 rounded-lg border text-xs font-bold cursor-pointer hover:bg-white/10"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
