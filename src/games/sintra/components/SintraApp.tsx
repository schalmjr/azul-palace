import React, { useEffect, useMemo, useState } from 'react';
import { soundFx } from '../../../engine/sound';
import { toggleLocale, useLocale } from '../../../i18n';
import { chooseSintraAIMove, getSintraCoachAdvice } from '../ai';
import {
  applySintraMove,
  applySintraWindowPaneChoice,
  dismissSintraHandoff,
  toggleSintraCoachHints,
} from '../reducer';
import { pushSintraUndoHistory } from '../storage';
import type { SintraColor, SintraGameState, SintraNewGameOptions } from '../types';
import { SintraFactoryArea, type SintraSelectedDraft } from './SintraFactoryArea';
import { SintraFinalScoreModal } from './SintraFinalScoreModal';
import { SintraOpponentBoard } from './SintraOpponentBoard';
import { SintraPalaceBoard } from './SintraPalaceBoard';
import { SINTRA_COLOR_VISUALS, SintraPaneTile } from './SintraPaneTile';
import { SintraRulesModal } from './SintraRulesModal';
import { SintraScoreTrack } from './SintraScoreTrack';
import { SintraSetupModal } from './SintraSetupModal';

interface SintraAppProps {
  state: SintraGameState;
  history: SintraGameState[];
  onUpdateState: (nextState: SintraGameState, nextHistory: SintraGameState[]) => void;
  onStartNewGame: (options: SintraNewGameOptions) => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
}

export const SintraApp: React.FC<SintraAppProps> = ({
  state,
  history,
  onUpdateState,
  onStartNewGame,
  onBackHome,
  onOpenSettings,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const [selected, setSelected] = useState<SintraSelectedDraft | null>(null);
  const [showCoachMove, setShowCoachMove] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [finalModalOpen, setFinalModalOpen] = useState(false);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn =
    !currentPlayer.isAI &&
    state.phase !== 'game_over' &&
    state.phase !== 'handoff';

  // Solo shows Human (index 0) as primary board; Pass & Play shows current player!
  const primaryIndex = state.mode === 'solo' ? 0 : state.currentPlayerIndex;
  const primaryPlayer = state.players[primaryIndex];
  const opponentIndices = state.players.map((_, idx) => idx).filter((idx) => idx !== primaryIndex);

  useEffect(() => {
    setSelected(null);
    setShowCoachMove(false);
  }, [state.turnNumber, state.phase, state.currentPlayerIndex]);

  useEffect(() => {
    if (state.phase === 'game_over') {
      setFinalModalOpen(true);
      soundFx.playVictory();
    }
  }, [state.phase]);

  // AI turn runner
  useEffect(() => {
    if (state.phase !== 'play') return;
    if (!currentPlayer.isAI) return;

    const difficulty = currentPlayer.aiDifficulty ?? 'artisan';
    const timer = window.setTimeout(() => {
      const move = chooseSintraAIMove(state, difficulty);
      if (!move) return;
      const next = applySintraMove(state, move);
      if (move.kind === 'reset_glazier') {
        soundFx.playTileSelect();
      } else if (next.players[state.currentPlayerIndex].score > state.players[state.currentPlayerIndex].score) {
        soundFx.playWallScore(3);
      } else if (move.targetColumn === 'floor') {
        soundFx.playFloorDrop();
      } else {
        soundFx.playTilePlace(2);
      }
      onUpdateState(next, history);
    }, 620);

    return () => window.clearTimeout(timer);
  }, [state, currentPlayer, history, onUpdateState]);

  const coachAdvice = useMemo(() => {
    if (!state.coachEnabled || !isHumanTurn || state.phase !== 'play') return null;
    return getSintraCoachAdvice(state);
  }, [state, isHumanTurn]);

  const commitState = (next: SintraGameState) => {
    if (next === state) return;
    onUpdateState(next, pushSintraUndoHistory(history, state));
  };

  const handleSelectDraft = (draft: SintraSelectedDraft | null) => {
    if (draft) soundFx.playTileSelect();
    setSelected(draft);
  };

  const handlePlaceColumn = (targetColumn: number | 'floor') => {
    if (!isHumanTurn || state.phase !== 'play' || !selected) return;
    const prevScore = currentPlayer.score;
    const next = applySintraMove(state, {
      kind: 'draft',
      source: selected.source,
      factoryIndex: selected.factoryIndex,
      color: selected.color,
      targetColumn,
    });
    if (next === state) return;
    if (targetColumn === 'floor') {
      soundFx.playFloorDrop();
    } else if (next.players[state.currentPlayerIndex].score > prevScore) {
      soundFx.playWallScore(3);
    } else {
      soundFx.playTilePlace(selected.count);
    }
    setSelected(null);
    commitState(next);
  };

  const handleResetGlazier = () => {
    if (!isHumanTurn || state.phase !== 'play') return;
    soundFx.playTileSelect();
    setSelected(null);
    commitState(applySintraMove(state, { kind: 'reset_glazier' }));
  };

  const handleChooseSideBPane = (color: SintraColor) => {
    if (state.phase !== 'choose_window_pane') return;
    soundFx.playWallScore(4);
    commitState(applySintraWindowPaneChoice(state, color));
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    onUpdateState(prev, history.slice(0, -1));
  };

  const activeCoachMove = showCoachMove && coachAdvice ? coachAdvice.move : null;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md px-3 sm:px-4 pt-safe-2 pb-2"
        style={{ background: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              ← {pt ? 'Início' : 'Home'}
            </button>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-display font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                🪟 {pt ? 'Vitrais de Sintra' : 'Stained Glass of Sintra'}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {pt ? `Rodada ${state.round}/6` : `Round ${state.round}/6`} ·{' '}
                {state.boardSide === 'A'
                  ? pt
                    ? 'Lado A (Ornamentos)'
                    : 'Side A (Ornaments)'
                  : pt
                    ? 'Lado B (Cores)'
                    : 'Side B (Colors)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer disabled:opacity-40 hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              aria-label={pt ? 'Desfazer' : 'Undo'}
            >
              ↩ <span className="hidden sm:inline">{pt ? 'Desfazer' : 'Undo'}</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateState(toggleSintraCoachHints(state), history)}
              aria-pressed={state.coachEnabled}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{
                borderColor: state.coachEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: state.coachEnabled ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              💡 {pt ? 'Mestre' : 'Coach'}
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              📖 {pt ? 'Regras' : 'Rules'}
            </button>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              ＋ {pt ? 'Novo' : 'New'}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              aria-label={pt ? 'Temas e Som' : 'Themes and Audio'}
            >
              🎨
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              className="px-2 py-1 sm:py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {pt ? 'PT' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4 space-y-3">
        {state.phase === 'handoff' ? (
          <div className="surface-card rounded-3xl p-8 max-w-md mx-auto my-10 text-center space-y-4">
            <div className="text-4xl" aria-hidden="true">🤝</div>
            <h2 className="text-xl font-display font-bold" style={{ color: 'var(--text-primary)' }}>
              {pt
                ? `Passe o aparelho para ${currentPlayer.name}`
                : `Pass the device to ${currentPlayer.name}`}
            </h2>
            <button
              type="button"
              onClick={() => onUpdateState(dismissSintraHandoff(state), history)}
              className="px-6 py-3 rounded-xl font-bold text-sm shadow-lg cursor-pointer"
              style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              {pt ? 'Estou pronto — Mostrar Palácio' : "I'm Ready — Show Palace"}
            </button>
          </div>
        ) : (
          <>
            {/* Turn Banner + Side B Inline Pane Choice */}
            <div
              className="surface-card rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-base" aria-hidden="true">
                  {currentPlayer.avatar}
                </span>
                <div className="text-xs sm:text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {state.phase === 'game_over' ? (
                    pt ? 'Partida encerrada!' : 'Match complete!'
                  ) : state.phase === 'choose_window_pane' ? (
                    pt
                      ? `Janela ${((state.pendingWindowChoice?.columnIndex ?? 0) + 1)} concluída! Escolha qual cor de vidro instalar no Palácio:`
                      : `Column ${(state.pendingWindowChoice?.columnIndex ?? 0) + 1} completed! Choose which glass color stays in the Palace Window:`
                  ) : currentPlayer.isAI ? (
                    pt ? `${currentPlayer.name} está escolhendo vitrais…` : `${currentPlayer.name} is drafting glass panes…`
                  ) : selected ? (
                    pt
                      ? `Toque em uma faixa destacada (Col ${currentPlayer.glazierPos + 1}–8) para instalar ${selected.count} vidro(s).`
                      : `Tap a highlighted strip (Col ${currentPlayer.glazierPos + 1}–8) to place ${selected.count} pane(s).`
                  ) : (
                    pt
                      ? `Sua vez (${currentPlayer.name}) — toque em uma cor nas Fábricas/Centro ou recue o Vidraceiro.`
                      : `${currentPlayer.name === 'You' ? 'Your' : `${currentPlayer.name}'s`} turn — tap a color in Factories/Center, or reset your Glazier.`
                  )}
                </div>
              </div>

              {state.phase === 'game_over' && (
                <button
                  type="button"
                  onClick={() => setFinalModalOpen(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                >
                  🏆 {pt ? 'Ver Placar Final' : 'View Final Scores'}
                </button>
              )}

              {state.phase === 'choose_window_pane' && state.pendingWindowChoice && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {state.pendingWindowChoice.choices.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleChooseSideBPane(color)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-bold text-xs cursor-pointer hover:scale-105 transition-transform"
                      style={{
                        background: 'var(--bg-surface-alt)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <SintraPaneTile color={color} size="xs" />
                      <span>{pt ? SINTRA_COLOR_VISUALS[color].pt : SINTRA_COLOR_VISUALS[color].en}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Responsive 2-Column Desktop / Stacked Mobile Tabletop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* Left Column: Round Indicator + Broken Track + Factories + Coach + Log */}
              <div className="lg:col-span-5 space-y-3">
                <SintraScoreTrack state={state} />
                <SintraFactoryArea
                  state={state}
                  interactive={isHumanTurn && state.phase === 'play'}
                  selected={selected}
                  coachMove={activeCoachMove}
                  onSelect={handleSelectDraft}
                />

                {/* Coach Card */}
                {state.coachEnabled && isHumanTurn && state.phase === 'play' && coachAdvice && (
                  <div
                    className="surface-card rounded-2xl border p-3 space-y-1.5"
                    style={{ borderColor: showCoachMove ? 'var(--border-strong)' : 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                        💡 {pt ? 'Mestre de Sintra' : 'Sintra Coach'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCoachMove((v) => !v)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer hover:bg-white/10"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        {showCoachMove
                          ? pt
                            ? 'Ocultar Dica'
                            : 'Hide Hint'
                          : pt
                            ? 'Sugerir Jogada'
                            : 'Suggest Move'}
                      </button>
                    </div>
                    {showCoachMove ? (
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {pt ? coachAdvice.reasonPt : coachAdvice.reasonEn}
                      </p>
                    ) : (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {pt
                          ? 'Dica: tente completar faixas da direita para a esquerda para somar mais janelas em cascata!'
                          : 'Tip: complete strips right-to-left to earn bigger cascading window bonuses!'}
                      </p>
                    )}
                  </div>
                )}

                {/* Table Log (Desktop) */}
                <div className="surface-card rounded-2xl border p-3 hidden lg:block" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Registro da Partida' : 'Table Log'}
                  </h2>
                  <ul className="space-y-1 max-h-36 overflow-y-auto text-xs pr-1" style={{ color: 'var(--text-secondary)' }}>
                    {[...state.log].reverse().slice(0, 12).map((line, i) => (
                      <li key={i} className="leading-snug">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Right Column: Primary Palace Board + Live Opponent Boards */}
              <div className="lg:col-span-7 space-y-3">
                <SintraPalaceBoard
                  state={state}
                  player={primaryPlayer}
                  interactive={isHumanTurn && state.phase === 'play' && state.currentPlayerIndex === primaryIndex}
                  selected={selected}
                  coachMove={activeCoachMove}
                  onPlaceColumn={handlePlaceColumn}
                  onResetGlazier={handleResetGlazier}
                />

                {/* Live Opponent Boards (always visible on both Desktop & Mobile!) */}
                {opponentIndices.length > 0 && (
                  <section
                    aria-label={pt ? 'Tabuleiros dos Adversários' : 'Opponent Palace Boards'}
                    className="space-y-2"
                  >
                    <h2 className="text-xs font-bold uppercase tracking-wider px-0.5" style={{ color: 'var(--text-muted)' }}>
                      {opponentIndices.length > 1
                        ? pt
                          ? 'Outros Palácios'
                          : 'Other Palaces'
                        : pt
                          ? 'Palácio do Adversário'
                          : "Opponent's Palace"}
                    </h2>
                    <div className={`grid gap-2.5 ${opponentIndices.length > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                      {opponentIndices.map((idx) => (
                        <SintraOpponentBoard
                          key={state.players[idx].id}
                          state={state}
                          playerIndex={idx}
                          isCurrentTurn={state.phase !== 'game_over' && state.currentPlayerIndex === idx}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Modals */}
      <SintraSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onStart={onStartNewGame} />
      <SintraRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <SintraFinalScoreModal
        open={finalModalOpen}
        state={state}
        onClose={() => setFinalModalOpen(false)}
        onNewGame={() => {
          setFinalModalOpen(false);
          setSetupOpen(true);
        }}
        onBackHome={() => {
          setFinalModalOpen(false);
          onBackHome();
        }}
      />
    </div>
  );
};
