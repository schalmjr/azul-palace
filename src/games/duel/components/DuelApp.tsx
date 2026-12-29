import React, { useEffect, useMemo, useState } from 'react';
import { soundFx } from '../../../engine/sound';
import { toggleLocale, useLocale } from '../../../i18n';
import { chooseDuelAIAction, chooseDuelAISetupDome, getDuelCoachAdvice } from '../ai';
import {
  applyDuelAction,
  applyDuelDrawAnotherDome,
  applyDuelPickDrawnDome,
  applyDuelPlaceDome,
  applyDuelRevealDrawnDomes,
  applyDuelSetupDome,
  applyDuelStackMoon,
  applyDuelTilingChoice,
  dismissDuelHandoff,
  toggleDuelCoachHints,
} from '../reducer';
import { getLegalDuelActions } from '../rules';
import { pushDuelUndoHistory } from '../storage';
import type { DuelColor, DuelGameState, DuelNewGameOptions, DuelRotation } from '../types';
import { DuelDomeMarket } from './DuelDomeMarket';
import { DuelFactories, type DuelSelectedDraft } from './DuelFactories';
import { DuelFinalScoreModal } from './DuelFinalScoreModal';
import { DuelOpponentBoard } from './DuelOpponentBoard';
import { DuelPlayerBoard } from './DuelPlayerBoard';
import { DuelRulesModal } from './DuelRulesModal';
import { DuelSetupModal } from './DuelSetupModal';
import { DUEL_COLOR_VISUALS, DuelTile } from './DuelTile';

interface DuelAppProps {
  state: DuelGameState;
  history: DuelGameState[];
  onUpdateState: (nextState: DuelGameState, nextHistory: DuelGameState[]) => void;
  onStartNewGame: (options: DuelNewGameOptions) => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
}

export const DuelApp: React.FC<DuelAppProps> = ({
  state,
  history,
  onUpdateState,
  onStartNewGame,
  onBackHome,
  onOpenSettings,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const [selectedDraft, setSelectedDraft] = useState<DuelSelectedDraft | null>(null);
  const [setupMarketIndex, setSetupMarketIndex] = useState<number | null>(null);
  const [domeRotation, setDomeRotation] = useState<DuelRotation>(0);
  const [showCoachMove, setShowCoachMove] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [finalModalOpen, setFinalModalOpen] = useState(false);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn =
    !currentPlayer.isAI &&
    state.phase !== 'game_over' &&
    state.phase !== 'handoff';

  // Solo shows Human (0) as primary board; Pass & Play shows current active player!
  const primaryIndex: 0 | 1 = state.mode === 'solo' ? 0 : state.currentPlayerIndex;
  const opponentIndex: 0 | 1 = (1 - primaryIndex) as 0 | 1;
  const primaryPlayer = state.players[primaryIndex];

  useEffect(() => {
    setSelectedDraft(null);
    setSetupMarketIndex(null);
    setDomeRotation(0);
    setShowCoachMove(false);
  }, [state.turnNumber, state.phase, state.currentPlayerIndex]);

  useEffect(() => {
    if (state.phase === 'game_over') {
      setFinalModalOpen(true);
      soundFx.playVictory();
    }
  }, [state.phase]);

  // AI turn runner (handles setup_dome + play!)
  useEffect(() => {
    if (state.phase === 'game_over' || state.phase === 'handoff') return;
    if (!currentPlayer.isAI) return;

    const difficulty = currentPlayer.aiDifficulty ?? 'artisan';
    const timer = window.setTimeout(() => {
      if (state.phase === 'setup_dome') {
        const pick = chooseDuelAISetupDome(state, difficulty);
        soundFx.playTilePlace(1);
        onUpdateState(applyDuelSetupDome(state, pick.marketIndex, pick.domeSlot, pick.rotation), history);
      } else if (state.phase === 'play') {
        const action = chooseDuelAIAction(state, difficulty);
        if (!action) return;
        const next = applyDuelAction(state, action);
        if (action.kind === 'pass') soundFx.playTileSelect();
        else if (action.kind === 'claim_dome_market' || action.kind === 'claim_dome_deck') soundFx.playWallScore(2);
        else soundFx.playTilePlace(2);
        onUpdateState(next, history);
      }
    }, 620);

    return () => window.clearTimeout(timer);
  }, [state, currentPlayer, history, onUpdateState]);

  const coachAdvice = useMemo(() => {
    if (!state.coachEnabled || !isHumanTurn || state.phase !== 'play') return null;
    return getDuelCoachAdvice(state);
  }, [state, isHumanTurn]);

  const commitState = (next: DuelGameState) => {
    if (next === state) return;
    onUpdateState(next, pushDuelUndoHistory(history, state));
  };

  const handleSelectDraft = (draft: DuelSelectedDraft | null) => {
    if (draft) soundFx.playTileSelect();
    setSelectedDraft(draft);
  };

  const handlePlaceDraftLine = (targetLine: number | 'broken') => {
    if (!isHumanTurn || state.phase !== 'play' || !selectedDraft) return;
    const next =
      selectedDraft.source === 'sun'
        ? applyDuelAction(state, {
            kind: 'draft_sun',
            factoryIndex: selectedDraft.factoryIndex!,
            color: selectedDraft.color,
            targetLine,
          })
        : applyDuelAction(state, {
            kind: 'draft_moon',
            color: selectedDraft.color,
            targetLine,
          });
    if (next === state) return;
    if (targetLine === 'broken') soundFx.playFloorDrop();
    else soundFx.playTilePlace(selectedDraft.count);
    setSelectedDraft(null);
    commitState(next);
  };

  const handleTakeBonusChip = (factoryIndex: number) => {
    if (!isHumanTurn || state.phase !== 'play') return;
    soundFx.playTileSelect();
    commitState(applyDuelAction(state, { kind: 'take_bonus_chip', factoryIndex }));
  };

  const handleClaimMarketDome = (marketIndex: number) => {
    if (!isHumanTurn || state.phase !== 'play') return;
    soundFx.playTileSelect();
    setSelectedDraft(null);
    commitState(applyDuelAction(state, { kind: 'claim_dome_market', marketIndex }));
  };

  const handleClaimDeckDome = () => {
    if (!isHumanTurn || state.phase !== 'play') return;
    soundFx.playTileSelect();
    setSelectedDraft(null);
    commitState(applyDuelAction(state, { kind: 'claim_dome_deck' }));
  };

  const handleDrawAnotherDome = () => {
    soundFx.playTileSelect();
    commitState(applyDuelDrawAnotherDome(state));
  };

  const handleRevealDraw = () => {
    soundFx.playTileSelect();
    commitState(applyDuelRevealDrawnDomes(state));
  };

  const handlePickDrawn = (index: number) => {
    soundFx.playTileSelect();
    commitState(applyDuelPickDrawnDome(state, index));
  };

  const handlePlaceDomeSlot = (slotIndex: number) => {
    if (!isHumanTurn) return;
    if (state.phase === 'setup_dome' && setupMarketIndex !== null) {
      soundFx.playWallScore(2);
      commitState(applyDuelSetupDome(state, setupMarketIndex, slotIndex, domeRotation));
    } else if (state.phase === 'place_dome') {
      soundFx.playWallScore(2);
      commitState(applyDuelPlaceDome(state, slotIndex, domeRotation));
    }
  };

  const handleStackTopColor = (topColor: DuelColor) => {
    if (state.phase !== 'stack_moon' || !state.pendingStack) return;
    const leftovers = state.pendingStack.leftovers;
    // Place all tiles of `topColor` at the END of the array (TOP of LIFO stack!)
    const others = leftovers.filter((c) => c !== topColor);
    const tops = leftovers.filter((c) => c === topColor);
    soundFx.playTilePlace(1);
    commitState(applyDuelStackMoon(state, [...others, ...tops]));
  };

  const handleSelectTilingCol = (colIndex: number) => {
    if (state.phase !== 'tiling_choice') return;
    soundFx.playWallScore(3);
    commitState(applyDuelTilingChoice(state, colIndex));
  };

  const handlePass = () => {
    if (!isHumanTurn || state.phase !== 'play') return;
    soundFx.playTileSelect();
    commitState(applyDuelAction(state, { kind: 'pass' }));
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    onUpdateState(prev, history.slice(0, -1));
  };

  // Determine which Dome-Plate is currently being rotated & placed on the primary board
  const placingDomePlate =
    isHumanTurn && state.currentPlayerIndex === primaryIndex
      ? state.phase === 'place_dome' && state.pendingDome
        ? state.pendingDome.plate
        : state.phase === 'setup_dome' && setupMarketIndex !== null
          ? state.domeMarket[setupMarketIndex]
          : null
      : null;

  const mustPass =
    isHumanTurn && state.phase === 'play' && getLegalDuelActions(state).some((a) => a.kind === 'pass');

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
                🌙 {pt ? 'Azul Duelo' : 'Azul Duel'}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {state.phase === 'setup_dome'
                  ? pt
                    ? 'Preparação — 1ª Placa de Cúpula'
                    : 'Setup — Starting Dome-Plate'
                  : pt
                    ? `Rodada ${state.round}/5 · 2 Jogadores`
                    : `Round ${state.round}/5 · 2 Players`}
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
              onClick={() => onUpdateState(toggleDuelCoachHints(state), history)}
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
              onClick={() => onUpdateState(dismissDuelHandoff(state), history)}
              className="px-6 py-3 rounded-xl font-bold text-sm shadow-lg cursor-pointer"
              style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              {pt ? 'Estou pronto — Mostrar Cúpula' : "I'm Ready — Show Ceiling"}
            </button>
          </div>
        ) : (
          <>
            {/* Turn Banner + Inline Moon Stack Order Picker */}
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
                    pt ? 'Duelo encerrado!' : 'Duel complete!'
                  ) : state.phase === 'setup_dome' ? (
                    currentPlayer.isAI ? (
                      pt ? `${currentPlayer.name} está escolhendo a 1ª Placa de Cúpula…` : `${currentPlayer.name} is choosing a starting Dome-Plate…`
                    ) : setupMarketIndex === null ? (
                      pt
                        ? 'Preparação: escolha 1 das 3 Placas de Cúpula iniciais no mercado!'
                        : 'Setup: tap 1 of the 3 face-up Dome-Plates to install on your ceiling!'
                    ) : (
                      pt
                        ? 'Gire a placa se quiser e toque em qualquer espaço vazio 2×2 do seu teto.'
                        : 'Rotate if desired and tap any empty 2×2 ceiling slot to install.'
                    )
                  ) : state.phase === 'draw_dome' ? (
                    pt
                      ? 'Comprando Placas de Cúpula do baralho fechado.'
                      : 'Buying Dome-Plates from the face-down deck.'
                  ) : state.phase === 'place_dome' ? (
                    pt
                      ? 'Instale sua Placa de Cúpula: gire 90° e toque em um espaço vazio 2×2!'
                      : 'Install your Dome-Plate: rotate 90° and tap an empty 2×2 ceiling slot!'
                  ) : state.phase === 'stack_moon' && state.pendingStack ? (
                    pt
                      ? `Empilhe as sobras na Lua da Fábrica ${state.pendingStack.factoryIndex + 1} — escolha qual cor fica no TOPO:`
                      : `Stack leftovers onto Factory ${state.pendingStack.factoryIndex + 1}'s Moon — pick which color sits on TOP:`
                  ) : state.phase === 'tiling_choice' && state.pendingTiling ? (
                    pt
                      ? `Pontuação da Cúpula — escolha onde instalar a peça na Linha ${state.pendingTiling.rowIndex + 1}!`
                      : `Dome-Tiling — tap a highlighted space in Row ${state.pendingTiling.rowIndex + 1} to place your tile!`
                  ) : currentPlayer.isAI ? (
                    pt ? `${currentPlayer.name} está planejando a jogada…` : `${currentPlayer.name} is planning a move…`
                  ) : mustPass ? (
                    pt
                      ? 'Nenhuma ação possível: passe para encerrar sua rodada.'
                      : 'No action is possible: pass to end your round.'
                  ) : selectedDraft ? (
                    pt
                      ? `Toque em uma Linha (1–6) ou Peças Quebradas para colocar ${selectedDraft.count} peça(s).`
                      : `Tap a highlighted Pattern Line (1–6) or Broken Tiles to place ${selectedDraft.count} tile(s).`
                  ) : (
                    pt
                      ? `Sua vez (${currentPlayer.name}) — pegue uma Placa de Cúpula, peças do Sol/Lua ou uma Ficha Bônus.`
                      : `${currentPlayer.name === 'You' ? 'Your' : `${currentPlayer.name}'s`} turn — claim a Dome-Plate, draft Sun/Moon tiles, or take a Bonus Chip.`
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

              {state.phase === 'stack_moon' && state.pendingStack && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(new Set(state.pendingStack.leftovers)).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handleStackTopColor(color)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border font-bold text-xs cursor-pointer hover:scale-105 transition-transform"
                      style={{
                        background: 'var(--bg-surface-alt)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <DuelTile type={color} size="xs" />
                      <span>
                        {pt ? `${DUEL_COLOR_VISUALS[color].pt} no topo` : `${DUEL_COLOR_VISUALS[color].en} on top`}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 2-Column Desktop / Stacked Mobile Tabletop */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* Left Column: Dome Market + Scoring Tablets + Sun/Moon Factories + Coach + Log */}
              <div className="lg:col-span-5 space-y-3">
                <DuelDomeMarket
                  state={state}
                  interactiveSetup={isHumanTurn && state.phase === 'setup_dome'}
                  interactivePlay={isHumanTurn && state.phase === 'play'}
                  selectedSetupMarketIndex={setupMarketIndex}
                  coachAction={activeCoachAction}
                  onSelectSetupPlate={(idx) => {
                    soundFx.playTileSelect();
                    setSetupMarketIndex(idx);
                    setDomeRotation(0);
                  }}
                  onClaimMarket={handleClaimMarketDome}
                  onClaimDeck={handleClaimDeckDome}
                  interactiveDraw={isHumanTurn && state.phase === 'draw_dome'}
                  onDrawAnother={handleDrawAnotherDome}
                  onRevealDraw={handleRevealDraw}
                  onPickDrawn={handlePickDrawn}
                />

                <DuelFactories
                  state={state}
                  interactive={isHumanTurn && state.phase === 'play'}
                  selected={selectedDraft}
                  coachAction={activeCoachAction}
                  onSelect={handleSelectDraft}
                  onTakeBonusChip={handleTakeBonusChip}
                />

                {/* Coach Hint Card */}
                {state.coachEnabled && isHumanTurn && state.phase === 'play' && coachAdvice && (
                  <div
                    className="surface-card rounded-2xl border p-3 space-y-1.5"
                    style={{ borderColor: showCoachMove ? 'var(--border-strong)' : 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                        💡 {pt ? 'Mestre do Duelo' : 'Duel Coach'}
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
                          ? 'Dica: enterre na pilha da Lua as cores que seu rival precisa e revele Fichas Bônus!'
                          : 'Tip: bury colors your rival needs at the bottom of Moon stacks, and unlock Bonus Chips!'}
                      </p>
                    )}
                  </div>
                )}

                {/* Table Log (Desktop) */}
                <div className="surface-card rounded-2xl border p-3 hidden lg:block" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Registro do Duelo' : 'Duel Log'}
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

              {/* Right Column: Primary Ceiling Board + Live Rival Ceiling Board */}
              <div className="lg:col-span-7 space-y-3">
                <DuelPlayerBoard
                  state={state}
                  player={primaryPlayer}
                  interactivePlay={
                    isHumanTurn && state.phase === 'play' && state.currentPlayerIndex === primaryIndex
                  }
                  selectedDraft={selectedDraft}
                  coachAction={activeCoachAction}
                  placingDomePlate={placingDomePlate}
                  placingRotation={domeRotation}
                  onRotateDome={() => setDomeRotation((r) => ((r + 1) % 4) as DuelRotation)}
                  onPlaceDomeSlot={handlePlaceDomeSlot}
                  onPlaceDraftLine={handlePlaceDraftLine}
                  onSelectTilingCol={handleSelectTilingCol}
                  onPass={handlePass}
                />

                {/* Live Rival Board (always visible on Desktop & Phone!) */}
                <section aria-label={pt ? 'Cúpula do Adversário' : "Rival's Ceiling"} className="space-y-1.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider px-0.5" style={{ color: 'var(--text-muted)' }}>
                    {pt ? 'Cúpula do Adversário' : "Rival's Palace Ceiling"}
                  </h2>
                  <DuelOpponentBoard
                    state={state}
                    playerIndex={opponentIndex}
                    isCurrentTurn={state.phase !== 'game_over' && state.currentPlayerIndex === opponentIndex}
                  />
                </section>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Modals */}
      <DuelSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onStart={onStartNewGame} />
      <DuelRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <DuelFinalScoreModal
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
