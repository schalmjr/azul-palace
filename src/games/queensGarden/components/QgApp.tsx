import React, { useEffect, useMemo, useState } from 'react';
import { soundFx } from '../../../engine/sound';
import { toggleLocale, useLocale } from '../../../i18n';
import { chooseQgAIAction, getQgCoachAdvice } from '../ai';
import {
  applyQgAction,
  dismissQgHandoff,
  toggleQgCoachHints,
} from '../reducer';
import { pushQgUndoHistory } from '../storage';
import type { QgColor, QgGameState, QgNewGameOptions, QgPattern, QgTakeChoice } from '../types';
import { QgDisplayArea } from './QgDisplayArea';
import { QgFinalScoreModal } from './QgFinalScoreModal';
import { QgGardenBoard, type QgSelectedStorageItem } from './QgGardenBoard';
import { QgOpponentBoard } from './QgOpponentBoard';
import { QgRulesModal } from './QgRulesModal';
import { QgSetupModal } from './QgSetupModal';

interface QgAppProps {
  state: QgGameState;
  history: QgGameState[];
  onUpdateState: (nextState: QgGameState, nextHistory: QgGameState[]) => void;
  onStartNewGame: (options: QgNewGameOptions) => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
}

export const QgApp: React.FC<QgAppProps> = ({
  state,
  history,
  onUpdateState,
  onStartNewGame,
  onBackHome,
  onOpenSettings,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const [selectedItem, setSelectedItem] = useState<QgSelectedStorageItem | null>(null);
  const [showCoachMove, setShowCoachMove] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [finalModalOpen, setFinalModalOpen] = useState(false);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn =
    !currentPlayer.isAI &&
    state.phase !== 'game_over' &&
    state.phase !== 'handoff';

  const primaryIndex = state.mode === 'solo' ? 0 : state.currentPlayerIndex;
  const primaryPlayer = state.players[primaryIndex];
  const opponentIndices = state.players.map((_, idx) => idx).filter((idx) => idx !== primaryIndex);

  useEffect(() => {
    setSelectedItem(null);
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
      const action = chooseQgAIAction(state, difficulty);
      if (!action) return;
      const next = applyQgAction(state, action);
      if (action.kind === 'pass') soundFx.playTileSelect();
      else if (action.kind === 'place_tile' || action.kind === 'place_expansion') soundFx.playWallScore(2);
      else soundFx.playTilePlace(2);
      onUpdateState(next, history);
    }, 620);

    return () => window.clearTimeout(timer);
  }, [state, currentPlayer, history, onUpdateState]);

  const coachAdvice = useMemo(() => {
    if (!state.coachEnabled || !isHumanTurn || state.phase !== 'play') return null;
    return getQgCoachAdvice(state);
  }, [state, isHumanTurn]);

  const commitState = (next: QgGameState) => {
    if (next === state) return;
    onUpdateState(next, pushQgUndoHistory(history, state));
  };

  const handleAcquireColor = (color: QgColor, take?: QgTakeChoice) => {
    if (!isHumanTurn) return;
    soundFx.playTilePlace(2);
    commitState(applyQgAction(state, { kind: 'acquire_color', color, take }));
  };

  const handleAcquirePattern = (pattern: QgPattern, take?: QgTakeChoice) => {
    if (!isHumanTurn) return;
    soundFx.playTilePlace(2);
    commitState(applyQgAction(state, { kind: 'acquire_pattern', pattern, take }));
  };

  const handlePlaceTile = (tileIndex: number, targetKey: string) => {
    if (!isHumanTurn) return;
    soundFx.playWallScore(2);
    commitState(applyQgAction(state, { kind: 'place_tile', tileIndex, targetKey }));
  };

  const handlePlaceExpansion = (expansionIndex: number, dockIndex: number, petalIndex: number) => {
    if (!isHumanTurn) return;
    soundFx.playWallScore(3);
    commitState(applyQgAction(state, { kind: 'place_expansion', expansionIndex, dockIndex, petalIndex }));
  };

  const handleBuyFacedownExpansion = (dockIndex: number) => {
    if (!isHumanTurn) return;
    soundFx.playWallScore(2);
    commitState(applyQgAction(state, { kind: 'buy_facedown_expansion', dockIndex }));
  };

  const handlePass = (discardTiles: number[] = [], discardExpansions: number[] = []) => {
    if (!isHumanTurn) return;
    soundFx.playTileSelect();
    commitState(applyQgAction(state, { kind: 'pass', discardTiles, discardExpansions }));
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    onUpdateState(prev, history.slice(0, -1));
  };

  const activeCoachAction = showCoachMove && coachAdvice ? coachAdvice.action : null;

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
                🌿 {pt ? 'Jardim da Rainha' : "Queen's Garden"}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {pt ? `Rodada ${state.round}/4 · ${state.players.length} Jogadores` : `Round ${state.round}/4 · ${state.players.length} Players`}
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
              onClick={() => onUpdateState(toggleQgCoachHints(state), history)}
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
              onClick={() => onUpdateState(dismissQgHandoff(state), history)}
              className="px-6 py-3 rounded-xl font-bold text-sm shadow-lg cursor-pointer"
              style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              {pt ? 'Estou pronto — Mostrar Jardim' : "I'm Ready — Show Garden"}
            </button>
          </div>
        ) : (
          <>
            {/* Turn Banner */}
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
                    pt ? 'Jardim concluído!' : 'Garden complete!'
                  ) : currentPlayer.isAI ? (
                    pt ? `${currentPlayer.name} está projetando o jardim…` : `${currentPlayer.name} is tending their garden…`
                  ) : selectedItem?.kind === 'tile' ? (
                    pt
                      ? 'Toque em um hexágono destacado (+) no seu jardim para plantar!'
                      : 'Tap any highlighted (+) hex in your garden to plant!'
                  ) : selectedItem?.kind === 'expansion' ? (
                    pt
                      ? 'Toque no espaço (+) onde o hexágono da Expansão deve ficar: isso define a área e o giro!'
                      : 'Tap the (+) space where the Expansion’s hexagon should go: that sets its area and rotation!'
                  ) : selectedItem?.kind === 'buy_facedown' ? (
                    pt
                      ? 'Toque em uma área livre (+ Expandir) ao redor do jardim!'
                      : 'Tap a free area (+ Expand) around your garden!'
                  ) : (
                    pt
                      ? `Sua vez (${currentPlayer.name}) — colete por Cor/Símbolo na mesa ou selecione uma peça do Armazém para plantar.`
                      : `${currentPlayer.name === 'You' ? 'Your' : `${currentPlayer.name}'s`} turn — acquire by Color/Pattern, or tap a Storage tile to plant.`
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
            </div>

            {/* 2-Column Desktop / Stacked Mobile Tabletop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* Left Column: Rotary Wheel + Display & Acquire Bar + Coach + Log */}
              <div className="lg:col-span-5 space-y-3">
                <QgDisplayArea
                  state={state}
                  interactive={isHumanTurn && state.phase === 'play'}
                  coachAction={activeCoachAction}
                  onAcquireColor={handleAcquireColor}
                  onAcquirePattern={handleAcquirePattern}
                />

                {/* Coach Card */}
                {state.coachEnabled && isHumanTurn && state.phase === 'play' && coachAdvice && (
                  <div
                    className="surface-card rounded-2xl border p-3 space-y-1.5"
                    style={{ borderColor: showCoachMove ? 'var(--border-strong)' : 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                        💡 {pt ? 'Mestre Jardineiro' : 'Garden Coach'}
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
                          ? 'Dica: cerque Fontes, Estátuas, Bancos e Pavilhões com 6 hexágonos para ganhar Curingas grátis!'
                          : 'Tip: surround Fountains, Statues, Benches & Pavilions with 6 hexes to earn free Jokers!'}
                      </p>
                    )}
                  </div>
                )}

                {/* Table Log (Desktop) */}
                <div className="surface-card rounded-2xl border p-3 hidden lg:block" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Registro do Jardim' : 'Garden Log'}
                  </h2>
                  <ul className="space-y-1 max-h-32 overflow-y-auto text-xs pr-1" style={{ color: 'var(--text-secondary)' }}>
                    {[...state.log].reverse().slice(0, 12).map((line, i) => (
                      <li key={i} className="leading-snug">
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Right Column: Primary Hex Garden + Live Opponent Gardens */}
              <div className="lg:col-span-7 space-y-3">
                <QgGardenBoard
                  state={state}
                  player={primaryPlayer}
                  interactive={isHumanTurn && state.phase === 'play' && state.currentPlayerIndex === primaryIndex}
                  selectedItem={selectedItem}
                  coachAction={activeCoachAction}
                  onSelectStorage={(item) => {
                    if (item) soundFx.playTileSelect();
                    setSelectedItem(item);
                  }}
                  onPlaceTile={handlePlaceTile}
                  onPlaceExpansion={handlePlaceExpansion}
                  onBuyFacedownExpansion={handleBuyFacedownExpansion}
                  onPass={handlePass}
                />

                {/* Live Opponent Gardens (Desktop & Mobile!) */}
                {opponentIndices.length > 0 && (
                  <section aria-label={pt ? 'Jardins dos Adversários' : 'Opponent Gardens'} className="space-y-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider px-0.5" style={{ color: 'var(--text-muted)' }}>
                      {opponentIndices.length > 1
                        ? pt
                          ? 'Outros Jardins'
                          : 'Other Gardens'
                        : pt
                          ? 'Jardim do Adversário'
                          : "Opponent's Garden"}
                    </h2>
                    <div className={`grid gap-2.5 ${opponentIndices.length > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                      {opponentIndices.map((idx) => (
                        <QgOpponentBoard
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
      <QgSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onStart={onStartNewGame} />
      <QgRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <QgFinalScoreModal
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
