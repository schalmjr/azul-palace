import React, { useEffect, useMemo, useState } from 'react';
import { soundFx } from '../../../engine/sound';
import { toggleLocale, useLocale } from '../../../i18n';
import { getSpaceCost, getWildColorForRound, SP_MAX_CORNER_KEEP, SP_MAX_ROUNDS, SP_TILE_COLORS } from '../board';
import {
  chooseBestKeepTiles,
  chooseSpAIBonusPick,
  chooseSpAIDraft,
  chooseSpAIPlaceOrPass,
  getSpCoachAdvice,
} from '../ai';
import {
  applySpDraft,
  applySpPass,
  applySpPickBonus,
  applySpPlace,
  dismissSpHandoff,
  toggleSpCoachHints,
} from '../reducer';
import { countTileColors, getLegalPlacements } from '../rules';
import { pushSpUndoHistory } from '../storage';
import type {
  SpDraftMove,
  SpGameState,
  SpNewGameOptions,
  SpPlaceMove,
  SpStarId,
  SpTileColor,
} from '../types';
import { SpCenterSupply } from './SpCenterSupply';
import { SP_COLOR_VISUALS, SpDiamondTile, SpStartPlayerToken } from './SpDiamondTile';
import { SpFactoryArea } from './SpFactoryArea';
import { SpFinalScoreModal } from './SpFinalScoreModal';
import { SpOpponentBoard } from './SpOpponentBoard';
import { SpPavilionBoard } from './SpPavilionBoard';
import { SpRulesModal } from './SpRulesModal';
import { SpSetupModal } from './SpSetupModal';

interface SummerPavilionAppProps {
  state: SpGameState;
  history: SpGameState[];
  onUpdateState: (nextState: SpGameState, nextHistory: SpGameState[]) => void;
  onStartNewGame: (options: SpNewGameOptions) => void;
  onBackHome: () => void;
  onOpenSettings: () => void;
}

export const SummerPavilionApp: React.FC<SummerPavilionAppProps> = ({
  state,
  history,
  onUpdateState,
  onStartNewGame,
  onBackHome,
  onOpenSettings,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';

  const [selectedColor, setSelectedColor] = useState<SpTileColor | null>(null);
  const [pendingSlotOptions, setPendingSlotOptions] = useState<{
    starId: SpStarId;
    slotIndex: number;
    options: SpPlaceMove[];
  } | null>(null);
  const [passPickerOpen, setPassPickerOpen] = useState(false);
  const [keptIndices, setKeptIndices] = useState<number[]>([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [finalModalOpen, setFinalModalOpen] = useState(false);

  const currentPlayer = state.players[state.currentPlayerIndex];
  const isHumanTurn =
    !currentPlayer.isAI &&
    state.phase !== 'game_over' &&
    state.phase !== 'handoff';

  // Whose board should be shown as primary?
  // In Solo mode always show Human (player 0); in Pass & Play show current player!
  const primaryIndex = state.mode === 'solo' ? 0 : state.currentPlayerIndex;
  const primaryPlayer = state.players[primaryIndex];
  const opponentIndices = state.players.map((_, idx) => idx).filter((idx) => idx !== primaryIndex);

  const wild = getWildColorForRound(state.round);
  const wildVis = SP_COLOR_VISUALS[wild];

  // Clear transient selections whenever turn or phase changes
  useEffect(() => {
    setPendingSlotOptions(null);
    setPassPickerOpen(false);
    setKeptIndices([]);
    setSelectedColor(null);
  }, [state.turnNumber, state.phase, state.currentPlayerIndex]);

  // Open final score modal automatically on game over
  useEffect(() => {
    if (state.phase === 'game_over') {
      setFinalModalOpen(true);
      soundFx.playVictory();
    }
  }, [state.phase]);

  // AI turn runner
  useEffect(() => {
    if (state.phase === 'game_over' || state.phase === 'handoff') return;
    if (!currentPlayer.isAI) return;

    const difficulty = currentPlayer.aiDifficulty ?? 'artisan';
    const delay = state.phase === 'bonus_pick' ? 480 : 620;

    const timer = window.setTimeout(() => {
      if (state.phase === 'draft') {
        const move = chooseSpAIDraft(state, difficulty);
        if (move) {
          soundFx.playTileSelect();
          onUpdateState(applySpDraft(state, move), history);
        }
      } else if (state.phase === 'bonus_pick') {
        const idx = chooseSpAIBonusPick(state, difficulty);
        if (idx >= 0) {
          soundFx.playTilePlace(1);
          onUpdateState(applySpPickBonus(state, idx), history);
        }
      } else if (state.phase === 'place') {
        const decision = chooseSpAIPlaceOrPass(state, difficulty);
        if (decision.kind === 'place') {
          soundFx.playWallScore(2);
          onUpdateState(applySpPlace(state, decision.move), history);
        } else {
          soundFx.playTileSelect();
          onUpdateState(applySpPass(state, decision.move), history);
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [state, currentPlayer, history, onUpdateState]);

  const legalPlacements = useMemo(() => {
    if (!isHumanTurn || state.phase !== 'place' || state.currentPlayerIndex !== primaryIndex) {
      return [];
    }
    return getLegalPlacements(state, primaryPlayer, false);
  }, [isHumanTurn, state, primaryIndex, primaryPlayer]);

  const coachAdvice = useMemo(() => {
    if (!state.coachEnabled || !isHumanTurn) return null;
    return getSpCoachAdvice(state);
  }, [state, isHumanTurn]);

  const commitState = (next: SpGameState) => {
    if (next === state) return;
    onUpdateState(next, pushSpUndoHistory(history, state));
  };

  const handleDraft = (move: SpDraftMove) => {
    if (!isHumanTurn || state.phase !== 'draft') return;
    soundFx.playTilePlace(2);
    commitState(applySpDraft(state, move));
  };

  const handlePickBonus = (supplyIndex: number) => {
    if (!isHumanTurn || state.phase !== 'bonus_pick') return;
    soundFx.playWallScore(3);
    commitState(applySpPickBonus(state, supplyIndex));
  };

  const handlePlaceMove = (move: SpPlaceMove) => {
    if (!isHumanTurn || state.phase !== 'place') return;
    soundFx.playWallScore(2);
    setPendingSlotOptions(null);
    commitState(applySpPlace(state, move));
  };

  const handleSelectBoardSlot = (starId: SpStarId, slotIndex: number) => {
    if (!isHumanTurn || state.phase !== 'place') return;
    const matching = legalPlacements.filter(
      (m) => m.starId === starId && m.slotIndex === slotIndex && (!selectedColor || m.tileColor === selectedColor)
    );
    if (matching.length === 0) return;
    if (matching.length === 1) {
      handlePlaceMove(matching[0]);
      return;
    }
    setPendingSlotOptions({ starId, slotIndex, options: matching });
  };

  const handleStartPass = () => {
    if (!isHumanTurn || state.phase !== 'place') return;
    const pool = primaryPlayer.pool;
    // In Round 6, no tiles carry over; if pool <= 4 in Rounds 1-5, automatically keep all of them!
    if (state.round >= SP_MAX_ROUNDS || pool.length === 0) {
      soundFx.playTileSelect();
      commitState(applySpPass(state, { keepTiles: [] }));
      return;
    }
    if (pool.length <= SP_MAX_CORNER_KEEP) {
      soundFx.playTileSelect();
      commitState(applySpPass(state, { keepTiles: [...pool] }));
      return;
    }
    // Pre-select smart keep tiles (next-round wilds first)
    const suggested = chooseBestKeepTiles(state, primaryPlayer);
    const chosenIndices: number[] = [];
    const used = new Set<number>();
    for (const color of suggested) {
      const idx = pool.findIndex((c, i) => c === color && !used.has(i));
      if (idx !== -1) {
        used.add(idx);
        chosenIndices.push(idx);
      }
    }
    setKeptIndices(chosenIndices);
    setPassPickerOpen(true);
  };

  const handleConfirmPass = () => {
    const keepTiles = keptIndices.map((idx) => primaryPlayer.pool[idx]).filter(Boolean);
    soundFx.playTileSelect();
    setPassPickerOpen(false);
    commitState(applySpPass(state, { keepTiles }));
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    onUpdateState(prev, history.slice(0, -1));
  };

  const poolCounts = countTileColors(primaryPlayer.pool);
  const poolColorsPresent = SP_TILE_COLORS.filter((c) => poolCounts[c] > 0);

  const phaseLabel =
    state.phase === 'draft'
      ? pt
        ? 'Fase 1: Adquirir Peças'
        : 'Phase 1: Acquire Tiles'
      : state.phase === 'bonus_pick'
        ? pt
          ? 'Bônus do Suprimento!'
          : 'Bonus Supply Pick!'
        : state.phase === 'place'
          ? pt
            ? 'Fase 2: Colocar Peças'
            : 'Phase 2: Play Tiles'
          : state.phase === 'game_over'
            ? pt
              ? 'Partida Encerrada'
              : 'Match Complete'
            : pt
              ? 'Troca de Jogador'
              : 'Pass Device';

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 backdrop-blur-md border-b px-3 sm:px-5 pt-safe-2.5 pb-2.5"
        style={{ background: 'rgba(9, 13, 22, 0.82)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10 shrink-0"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              ← {pt ? 'Início' : 'Home'}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-display font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  ✦ {pt ? 'Pavilhão de Verão' : 'Summer Pavilion'}
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-600/30 text-purple-200 border border-purple-400/30 hidden sm:inline">
                  {state.boardSide === 'colored'
                    ? pt
                      ? 'Lado A'
                      : 'A-Side'
                    : pt
                      ? 'Monocromático B'
                      : 'Monochrome B'}
                </span>
              </div>
              <div className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {pt ? `Rodada ${state.round}/6` : `Round ${state.round}/6`}
                </span>
                <span>·</span>
                <span>{phaseLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              title={pt ? 'Desfazer última jogada' : 'Undo last move'}
            >
              ↩ {pt ? 'Desfazer' : 'Undo'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateState(toggleSpCoachHints(state), history)}
              aria-pressed={state.coachEnabled}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10 ${
                state.coachEnabled ? 'ring-1 ring-sky-400' : 'opacity-70'
              }`}
              style={{ borderColor: 'var(--border-subtle)', color: state.coachEnabled ? '#7dd3fc' : 'var(--text-secondary)' }}
            >
              💡 {pt ? 'Mestre' : 'Coach'}
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              📖 {pt ? 'Regras' : 'Rules'}
            </button>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              ✨ {pt ? 'Novo' : 'New'}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={pt ? 'Temas e Som' : 'Themes & Audio'}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              🎨
            </button>
            <button
              type="button"
              onClick={toggleLocale}
              aria-label="Toggle language"
              className="px-2 py-1.5 rounded-xl text-xs font-bold border cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {pt ? 'PT' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 py-4">
        {state.phase === 'handoff' ? (
          <div className="max-w-md mx-auto my-12 surface-card rounded-3xl p-6 text-center space-y-4">
            <div className="text-4xl">{currentPlayer.avatar}</div>
            <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {pt ? `Vez de ${currentPlayer.name}` : `${currentPlayer.name}'s Turn`}
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {pt ? 'Passe o aparelho e toque abaixo quando estiver pronto.' : 'Pass the device and tap below when ready.'}
            </p>
            <button
              type="button"
              onClick={() => onUpdateState(dismissSpHandoff(state), history)}
              className="px-6 py-3 rounded-xl font-bold shadow-lg cursor-pointer hover:brightness-110"
              style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
            >
              {pt ? 'Estou Pronto' : "I'm Ready"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
            {/* LEFT / PRIMARY TABLE COLUMN */}
            <div className="space-y-3.5 min-w-0">
              {/* Turn & Coach Banner */}
              <div className="surface-card rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl shrink-0" aria-hidden="true">
                    {currentPlayer.avatar}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <strong className="text-sm sm:text-base" style={{ color: 'var(--text-primary)' }}>
                        {state.phase === 'game_over'
                          ? pt
                            ? 'Pavilhão Concluído!'
                            : 'Pavilion Complete!'
                          : currentPlayer.isAI
                            ? pt
                              ? `${currentPlayer.name} está jogando…`
                              : `${currentPlayer.name} is thinking…`
                            : pt
                              ? `Sua vez, ${currentPlayer.name}`
                              : `Your turn, ${currentPlayer.name}`}
                      </strong>
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                        style={{ background: wildVis.bg, color: wildVis.ink }}
                      >
                        ★ {pt ? `Curinga: ${wildVis.pt}` : `Wild: ${wildVis.en}`}
                      </span>
                    </div>
                    {coachAdvice && (
                      <p className="text-xs mt-1 text-sky-300">
                        💡 {pt ? coachAdvice.reasonPt : coachAdvice.reasonEn}
                      </p>
                    )}
                  </div>
                </div>

                {state.phase === 'game_over' && (
                  <button
                    type="button"
                    onClick={() => setFinalModalOpen(true)}
                    className="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer hover:brightness-110"
                    style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                  >
                    🏆 {pt ? 'Ver Placar Final' : 'View Final Score'}
                  </button>
                )}
              </div>

              {/* 6-Round Wild Track + 10-Tile Bonus Supply */}
              <SpCenterSupply
                state={state}
                canPickBonus={isHumanTurn && state.phase === 'bonus_pick'}
                coachSupplyIndex={coachAdvice?.kind === 'bonus_pick' ? coachAdvice.supplyIndex ?? null : null}
                onPickSupply={handlePickBonus}
                pt={pt}
              />

              {/* Phase 1 Factories + Center */}
              {state.phase === 'draft' && (
                <SpFactoryArea
                  state={state}
                  interactive={isHumanTurn}
                  coachMove={coachAdvice?.kind === 'draft' ? coachAdvice.draftMove ?? null : null}
                  onDraft={handleDraft}
                  pt={pt}
                />
              )}

              {/* Primary Player Hand / Pool + Interactive 7-Star Board */}
              <section className="surface-card rounded-2xl p-3.5 sm:p-4 space-y-3.5">
                {/* Player Header + Score + Pass Button */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg">{primaryPlayer.avatar}</span>
                    <strong className="text-sm sm:text-base truncate" style={{ color: 'var(--text-primary)' }}>
                      {primaryPlayer.name}
                    </strong>
                    {primaryPlayer.hasFirstPlayerToken && <SpStartPlayerToken size="sm" />}
                    <span
                      className="text-xs sm:text-sm font-extrabold px-2.5 py-0.5 rounded-full"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      {primaryPlayer.score} pts
                    </span>
                    {primaryPlayer.passed && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-slate-200">
                        {pt ? 'Passou esta rodada' : 'Passed this round'}
                      </span>
                    )}
                  </div>

                  {isHumanTurn && state.phase === 'place' && state.currentPlayerIndex === primaryIndex && (
                    <button
                      type="button"
                      onClick={handleStartPass}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        legalPlacements.length === 0
                          ? 'ring-2 ring-amber-400 animate-pulse'
                          : 'hover:bg-white/10'
                      }`}
                      style={{
                        background: legalPlacements.length === 0 ? 'var(--accent-primary)' : 'var(--bg-slot)',
                        color: legalPlacements.length === 0 ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                        borderColor: legalPlacements.length === 0 ? 'var(--accent-primary)' : 'var(--border-strong)',
                      }}
                    >
                      {state.round >= SP_MAX_ROUNDS
                        ? pt
                          ? `Passar & Encerrar (${primaryPlayer.pool.length > 0 ? `-${primaryPlayer.pool.length} pts` : '0'})`
                          : `Pass & Finish (${primaryPlayer.pool.length > 0 ? `-${primaryPlayer.pool.length} pts` : '0'})`
                        : pt
                          ? `Passar (${Math.min(SP_MAX_CORNER_KEEP, primaryPlayer.pool.length)} guardadas)`
                          : `Pass (Keep up to ${Math.min(SP_MAX_CORNER_KEEP, primaryPlayer.pool.length)})`}
                    </button>
                  )}
                </div>

                {/* Player's Active Tile Pool */}
                <div
                  className="rounded-xl p-2.5 border space-y-1.5"
                  style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    <span className="font-bold uppercase tracking-wider">
                      {pt
                        ? `Suas Peças (${primaryPlayer.pool.length})`
                        : `Your Tile Pool (${primaryPlayer.pool.length})`}
                    </span>
                    {state.phase === 'place' && isHumanTurn && primaryPlayer.pool.length > 0 && (
                      <span>
                        {selectedColor
                          ? pt
                            ? `Filtrando: ${SP_COLOR_VISUALS[selectedColor].pt} (toque para limpar)`
                            : `Filtering: ${SP_COLOR_VISUALS[selectedColor].en} (tap to clear)`
                          : pt
                            ? 'Toque num espaço brilhante no tabuleiro ou filtre uma cor'
                            : 'Tap a glowing board space, or tap a color to filter'}
                      </span>
                    )}
                  </div>

                  {poolColorsPresent.length === 0 ? (
                    <div className="text-xs italic py-1" style={{ color: 'var(--text-muted)' }}>
                      {state.phase === 'draft'
                        ? pt
                          ? 'Escolha peças nas Fábricas ou no Centro acima.'
                          : 'Draft tiles from the Factories or Center above.'
                        : primaryPlayer.cornerStorage.length > 0
                          ? pt
                            ? `${primaryPlayer.cornerStorage.length} peça(s) guardada(s) nos cantos para a próxima rodada.`
                            : `${primaryPlayer.cornerStorage.length} tile(s) stored in corners for next round.`
                          : pt
                            ? 'Nenhuma peça restante na mão.'
                            : 'No tiles remaining in hand.'}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {poolColorsPresent.map((color) => {
                        const vis = SP_COLOR_VISUALS[color];
                        const isSel = selectedColor === color;
                        return (
                          <SpDiamondTile
                            key={color}
                            color={color}
                            size="md"
                            isWild={color === wild}
                            selected={isSel}
                            badge={`×${poolCounts[color]}`}
                            onClick={
                              state.phase === 'place' && isHumanTurn
                                ? () => setSelectedColor((cur) => (cur === color ? null : color))
                                : undefined
                            }
                            ariaLabel={`${poolCounts[color]} ${pt ? vis.pt : vis.en}${color === wild ? ' (Wild)' : ''}`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Inline Multi-Option Placement Picker (when multiple colors or wild splits fit the clicked space) */}
                {pendingSlotOptions && (
                  <div
                    className="rounded-xl p-3 border space-y-2"
                    style={{ background: 'var(--bg-surface-alt)', borderColor: '#facc15' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                        {pt
                          ? `Escolha como pagar o espaço #${getSpaceCost(state.boardSide, pendingSlotOptions.starId, pendingSlotOptions.slotIndex)}:`
                          : `Choose payment for space #${getSpaceCost(state.boardSide, pendingSlotOptions.starId, pendingSlotOptions.slotIndex)}:`}
                      </strong>
                      <button
                        type="button"
                        onClick={() => setPendingSlotOptions(null)}
                        className="text-xs font-bold px-2 py-1 rounded-lg hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {pendingSlotOptions.options.map((opt, idx) => {
                        const cost = getSpaceCost(state.boardSide, opt.starId, opt.slotIndex);
                        const vis = SP_COLOR_VISUALS[opt.tileColor];
                        const baseUsed = opt.tileColor === wild ? cost : cost - opt.wildCount;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handlePlaceMove(opt)}
                            className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer hover:brightness-110 flex items-center gap-1.5"
                            style={{ background: vis.bg, color: vis.ink, borderColor: vis.border }}
                          >
                            <span>
                              {pt ? vis.pt : vis.en}: {baseUsed}
                            </span>
                            {opt.tileColor !== wild && opt.wildCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-black/30 text-amber-200">
                                +{opt.wildCount} ★
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Inline Pass & Keep-Up-To-4 Picker (when pool > 4 in Rounds 1-5) */}
                {passPickerOpen && (
                  <div
                    className="rounded-xl p-3 border space-y-2.5"
                    style={{ background: 'var(--bg-surface-alt)', borderColor: '#facc15' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                          {pt
                            ? `Escolha até 4 peças para guardar nos cantos (${keptIndices.length}/4)`
                            : `Choose up to 4 tiles to keep in corners (${keptIndices.length}/4)`}
                        </strong>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {pt
                            ? `As outras ${primaryPlayer.pool.length - keptIndices.length} serão descartadas (-${primaryPlayer.pool.length - keptIndices.length} pts).`
                            : `The other ${primaryPlayer.pool.length - keptIndices.length} will be discarded (-${primaryPlayer.pool.length - keptIndices.length} pts).`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPassPickerOpen(false)}
                        className="text-xs font-bold px-2 py-1 rounded-lg hover:bg-white/10 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {primaryPlayer.pool.map((color, idx) => {
                        const isKept = keptIndices.includes(idx);
                        return (
                          <SpDiamondTile
                            key={`keep-${idx}`}
                            color={color}
                            size="sm"
                            selected={isKept}
                            dimmed={!isKept && keptIndices.length >= SP_MAX_CORNER_KEEP}
                            onClick={() => {
                              setKeptIndices((prev) => {
                                if (prev.includes(idx)) return prev.filter((i) => i !== idx);
                                if (prev.length >= SP_MAX_CORNER_KEEP) return prev;
                                return [...prev, idx];
                              });
                            }}
                          />
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPassPickerOpen(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        {pt ? 'Voltar' : 'Back'}
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmPass}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer hover:brightness-110"
                        style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                      >
                        {pt ? 'Confirmar Passe' : 'Confirm Pass'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Interactive 7-Star Royal Pavilion SVG Board */}
                <div className="max-w-[540px] mx-auto">
                  <SpPavilionBoard
                    player={primaryPlayer}
                    boardSide={state.boardSide}
                    legalMoves={legalPlacements}
                    selectedColor={selectedColor}
                    coachMove={coachAdvice?.kind === 'place' ? coachAdvice.placeMove ?? null : null}
                    lastPlacement={
                      state.lastPlacement?.playerIndex === primaryIndex ? state.lastPlacement : undefined
                    }
                    onSelectSlot={handleSelectBoardSlot}
                    pt={pt}
                  />
                </div>
              </section>
            </div>

            {/* RIGHT / OPPONENTS & LOG COLUMN (Always live on desktop, stacks below on phone) */}
            <aside className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider px-1" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Outros Pavilhões' : 'Other Pavilions'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                {opponentIndices.map((idx) => (
                  <SpOpponentBoard
                    key={state.players[idx].id}
                    player={state.players[idx]}
                    boardSide={state.boardSide}
                    round={state.round}
                    isCurrentTurn={state.currentPlayerIndex === idx && state.phase !== 'game_over'}
                    pt={pt}
                  />
                ))}
              </div>

              {/* Recent Match Log */}
              <div className="surface-card rounded-2xl p-3 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Registro da Partida' : 'Table Log'}
                </div>
                <ul className="space-y-1 text-[11px] max-h-40 overflow-y-auto" style={{ color: 'var(--text-secondary)' }}>
                  {[...state.log].reverse().slice(0, 12).map((entry, idx) => (
                    <li key={idx} className="leading-snug border-b border-white/5 pb-1 last:border-b-0">
                      {entry}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Modals */}
      <SpSetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onStart={onStartNewGame} />
      <SpRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <SpFinalScoreModal
        open={finalModalOpen && state.phase === 'game_over'}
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
