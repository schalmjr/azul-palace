import React from 'react';
import type { User } from 'firebase/auth';
import type { GameState } from '../types/game';
import {
  PLAYABLE_EDITIONS,
  type PlayableEditionId,
} from '../editions/registry';
import { formatDayKey, getTodayKey } from '../engine/daily';
import { getDailyStreak, loadRecords } from '../engine/records';
import { isRoomMyTurn, type OnlineRoom } from '../firebase/rooms';
import { useLocale } from '../i18n';
import type { SpGameState } from '../games/summerPavilion/types';
import { SP_TILE_COLORS } from '../games/summerPavilion/board';
import { SpDiamondTile } from '../games/summerPavilion/components/SpDiamondTile';
import type { SintraGameState } from '../games/sintra/types';
import { SINTRA_COLORS } from '../games/sintra/strips';
import { SintraPaneTile } from '../games/sintra/components/SintraPaneTile';
import type { DuelGameState } from '../games/duel/types';
import { DUEL_COLORS } from '../games/duel/plates';
import { DuelTile } from '../games/duel/components/DuelTile';
import type { QgGameState } from '../games/queensGarden/types';
import { QG_COLORS, QG_PATTERNS } from '../games/queensGarden/hex';
import { QgHexTileSvg } from '../games/queensGarden/components/QgHexTile';
import { AzulejoTile } from './AzulejoTile';

interface HomePageProps {
  selectedEdition: PlayableEditionId;
  onSelectEdition: (id: PlayableEditionId) => void;
  activeGame: GameState | null;
  activeSintraGame: SintraGameState | null;
  activeSpGame: SpGameState | null;
  activeQgGame: QgGameState | null;
  activeDuelGame: DuelGameState | null;
  user: User | null;
  myRooms: OnlineRoom[];
  onContinue: () => void;
  onContinueSintra: () => void;
  onContinueSp: () => void;
  onContinueQg: () => void;
  onContinueDuel: () => void;
  onStartTutorial: () => void;
  onStartDaily: () => void;
  onOpenLeaderboard: () => void;
  onOpenSetup: () => void;
  onOpenSintraSetup: () => void;
  onOpenSpSetup: () => void;
  onOpenQgSetup: () => void;
  onOpenDuelSetup: () => void;
  onOpenOnline: () => void;
  onOpenRules: () => void;
  onOpenSintraRules: () => void;
  onOpenSpRules: () => void;
  onOpenQgRules: () => void;
  onOpenDuelRules: () => void;
  onOpenSaves: () => void;
  onOpenRecords: () => void;
  onOpenSettings: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  selectedEdition,
  onSelectEdition,
  activeGame,
  activeSintraGame,
  activeSpGame,
  activeQgGame,
  activeDuelGame,
  user,
  myRooms,
  onContinue,
  onContinueSintra,
  onContinueSp,
  onContinueQg,
  onContinueDuel,
  onStartTutorial,
  onStartDaily,
  onOpenLeaderboard,
  onOpenSetup,
  onOpenSintraSetup,
  onOpenSpSetup,
  onOpenQgSetup,
  onOpenDuelSetup,
  onOpenOnline,
  onOpenRules,
  onOpenSintraRules,
  onOpenSpRules,
  onOpenQgRules,
  onOpenDuelRules,
  onOpenSaves,
  onOpenRecords,
  onOpenSettings,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const today = getTodayKey();
  const dailyStatus = getDailyStreak(loadRecords().matches, today);
  const myTurnRooms = user ? myRooms.filter((r) => isRoomMyTurn(r, user.uid)).length : 0;

  const isClassic = selectedEdition === 'classic';
  const isSintra = selectedEdition === 'sintra';
  const isQg = selectedEdition === 'queens_garden';
  const isDuel = selectedEdition === 'duel';
  const hasActiveSintra = Boolean(activeSintraGame && activeSintraGame.phase !== 'game_over');
  const hasActiveSp = Boolean(activeSpGame && activeSpGame.phase !== 'game_over');
  const hasActiveQg = Boolean(activeQgGame && activeQgGame.phase !== 'game_over');
  const hasActiveDuel = Boolean(activeDuelGame && activeDuelGame.phase !== 'game_over');

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center px-4 pt-safe-8 pb-8 sm:pt-safe-12 sm:pb-12">
      <div className="w-full max-w-xl space-y-5">
        {/* Top utility row */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-xs font-semibold px-3 py-1.5 rounded-full border cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            ⚙️ {pt ? 'Configurações' : 'Settings'}
          </button>
        </div>

        {/* Royal Palace Emblem & Title */}
        <header className="text-center space-y-3">
          <div className="flex flex-col items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="Azul Palace royal azulejo emblem"
              width={88}
              height={88}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl shadow-xl ring-1 ring-amber-400/50"
            />
            {isClassic ? (
              <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                <AzulejoTile color="blue" size="xs" />
                <AzulejoTile color="yellow" size="xs" />
                <AzulejoTile color="red" size="xs" />
                <AzulejoTile color="teal" size="xs" />
                <AzulejoTile color="black" size="xs" />
              </div>
            ) : isSintra ? (
              <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                {SINTRA_COLORS.map((color) => (
                  <SintraPaneTile key={color} color={color} size="xs" />
                ))}
              </div>
            ) : isQg ? (
              <div className="flex items-center justify-center gap-1" aria-hidden="true">
                {QG_COLORS.map((color, idx) => (
                  <QgHexTileSvg key={color} color={color} pattern={QG_PATTERNS[idx]} size="xs" />
                ))}
              </div>
            ) : isDuel ? (
              <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                {DUEL_COLORS.map((color) => (
                  <DuelTile key={color} type={color} size="xs" />
                ))}
                <DuelTile type="special" size="xs" />
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
                {SP_TILE_COLORS.map((color, idx) => (
                  <SpDiamondTile key={color} color={color} size="xs" isWild={idx === 0} />
                ))}
              </div>
            )}
          </div>
          <div>
            <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {isClassic
                ? 'Azul Palace'
                : isSintra
                  ? pt
                    ? 'Vitrais de Sintra'
                    : 'Stained Glass of Sintra'
                  : isQg
                    ? pt
                      ? 'Jardim da Rainha'
                      : "Queen's Garden"
                    : isDuel
                      ? pt
                        ? 'Azul Duelo'
                        : 'Azul Duel'
                      : pt
                        ? 'Pavilhão de Verão'
                        : 'Summer Pavilion'}
            </h1>
            <p className="text-sm sm:text-base mt-1.5 max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
              {isClassic
                ? pt
                  ? 'Aprenda e jogue o clássico jogo de azulejos portugueses no computador, iPad ou celular.'
                  : 'Learn and play the classic Portuguese tile-drafting board game on computer, iPad, or phone.'
                : isSintra
                  ? pt
                    ? 'Mova seu Vidraceiro por 8 faixas dupla-face e pontue vitrais em cascata no Palácio de Sintra.'
                    : 'Guide your Glazier across 8 double-sided strips and score cascading stained-glass windows.'
                  : isQg
                    ? pt
                      ? 'Combine hexágonos por cor e símbolo, expanda com Pavilhões e pontue grupos conectados no jardim real.'
                      : 'Match hexagonal tiles by color and pattern, expand with Pavilions, and score connected garden groups.'
                    : isDuel
                      ? pt
                        ? 'Duelo estratégico 1v1 com Placas de Cúpula giratórias, pilhas Sol/Lua e Tábuas de Pontuação.'
                        : 'Head-to-head 2-player strategy with rotatable Dome-Plates, Sun/Moon stacks, and Scoring Tablets.'
                      : pt
                        ? 'Seis rodadas de curingas rotativos, losangos brilhantes, 7 estrelas e cadeias de bônus.'
                        : 'Six rounds of rotating wilds, diamond tiles, 7 six-pointed stars, and bonus tile chains.'}
            </p>
          </div>
        </header>

        {/* Edition Switcher Tabs — Complete 5-Edition Azul Collection! */}
        <div
          role="tablist"
          aria-label={pt ? 'Edições de Azul' : 'Azul Editions'}
          className="grid grid-cols-5 gap-1 p-1 sm:gap-1.5 sm:p-1.5 rounded-2xl border"
          style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
          onKeyDown={(e) => {
            const ids = PLAYABLE_EDITIONS.map((ed) => ed.id as PlayableEditionId);
            const cur = ids.indexOf(selectedEdition);
            let nextIdx = -1;
            if (e.key === 'ArrowRight') nextIdx = (cur + 1) % ids.length;
            else if (e.key === 'ArrowLeft') nextIdx = (cur - 1 + ids.length) % ids.length;
            else if (e.key === 'Home') nextIdx = 0;
            else if (e.key === 'End') nextIdx = ids.length - 1;
            if (nextIdx >= 0) {
              e.preventDefault();
              const nextId = ids[nextIdx];
              onSelectEdition(nextId);
              document.getElementById(`edition-tab-${nextId}`)?.focus();
            }
          }}
        >
          {PLAYABLE_EDITIONS.map((ed) => {
            const active = selectedEdition === ed.id;
            const hasSaved =
              ed.id === 'classic'
                ? Boolean(activeGame && activeGame.phase !== 'game_over')
                : ed.id === 'sintra'
                  ? hasActiveSintra
                  : ed.id === 'queens_garden'
                    ? hasActiveQg
                    : ed.id === 'duel'
                      ? hasActiveDuel
                      : hasActiveSp;
            return (
              <button
                key={ed.id}
                type="button"
                role="tab"
                id={`edition-tab-${ed.id}`}
                aria-selected={active}
                aria-controls={`edition-panel-${ed.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => onSelectEdition(ed.id as PlayableEditionId)}
                className={`relative min-w-0 px-0.5 pt-2 pb-1.5 sm:py-2.5 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                  active ? 'shadow-md' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  background: active ? 'var(--bg-surface)' : 'transparent',
                  borderBottom: active ? '3px solid var(--accent-primary)' : '3px solid transparent',
                }}
              >
                <span className="text-lg sm:text-xl leading-none" aria-hidden="true">
                  {ed.icon}
                </span>
                <span
                  className="text-[11px] font-bold max-w-full truncate leading-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {pt ? ed.shortTitlePt : ed.shortTitleEn}
                </span>
                <span className="text-[10px] leading-none" style={{ color: 'var(--text-muted)' }}>
                  {ed.year}
                </span>
                {hasSaved && (
                  <span
                    className="absolute top-1 right-1 w-2 h-2 rounded-full"
                    style={{ background: 'var(--accent-primary)' }}
                    role="img"
                    aria-label={pt ? 'Partida em andamento' : 'Match in progress'}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* ACTIVE EDITION PANEL */}
        {isClassic ? (
          <div role="tabpanel" id="edition-panel-classic" aria-labelledby="edition-tab-classic" className="space-y-2.5">
            {activeGame && activeGame.phase !== 'game_over' && (
              <button
                type="button"
                onClick={onContinue}
                className="w-full rounded-2xl px-5 py-4 text-left shadow-xl transition-transform active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <div>
                  <div className="text-base sm:text-lg font-bold">
                    {pt ? 'Continuar Partida' : 'Continue Match'}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {pt ? 'Rodada' : 'Round'} {activeGame.round} ·{' '}
                    {activeGame.tutorialActive
                      ? 'Tutorial'
                      : activeGame.dailyKey
                        ? `${pt ? 'Desafio Diário' : 'Daily Challenge'}`
                        : activeGame.players.map((p) => p.name).join(' vs. ')}
                  </div>
                </div>
                <span className="text-xl font-bold" aria-hidden="true">→</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSetup}
              className="w-full rounded-2xl px-5 py-4 text-left border shadow-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
              style={{
                background: !activeGame || activeGame.phase === 'game_over' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: !activeGame || activeGame.phase === 'game_over' ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div>
                <div className="text-base sm:text-lg font-bold">
                  {pt ? 'Nova Partida (Solo vs. IA / Local)' : 'New Game (Solo vs. AI / Pass & Play)'}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {pt
                    ? '2 a 4 jogadores · Parede Padrão, Cinza ou de Cristal · 3 níveis de IA'
                    : '2–4 players · Standard, Gray, or Crystal Wall · 3 AI difficulties'}
                </div>
              </div>
              <span className="text-xl" aria-hidden="true">🏛️</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onStartTutorial}
                className="surface-card rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    🎓 {pt ? 'Aprender Jogando' : 'Guided Tutorial'}
                  </strong>
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Primeira rodada passo a passo com dicas.' : 'Interactive step-by-step first round.'}
                </p>
              </button>

              <button
                type="button"
                onClick={onStartDaily}
                className="surface-card rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    📅 {pt ? 'Desafio Diário' : 'Daily Challenge'}
                  </strong>
                  {dailyStatus.streak > 0 && (
                    <span className="text-[11px] font-bold text-amber-400">🔥 {dailyStatus.streak}</span>
                  )}
                </div>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {dailyStatus.playedToday
                    ? `${pt ? 'Hoje' : 'Today'}: ${dailyStatus.todayScore} pts`
                    : formatDayKey(today, locale)}
                </p>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  🏅 {pt ? 'Placar dos Amigos' : 'Friends Leaderboard'}
                </strong>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Compare o Desafio Diário com seus amigos.' : 'Compare Daily Challenge scores with friends.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>

            <button
              type="button"
              onClick={onOpenOnline}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    🌍 {pt ? 'Jogar Online com Amigos' : 'Online Multiplayer Tables'}
                  </strong>
                  {myTurnRooms > 0 && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      {myTurnRooms} {pt ? 'sua vez' : 'your turn'}
                    </span>
                  )}
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Crie uma mesa e compartilhe o código de 6 letras.'
                    : 'Open a table and share a 6-character invite code.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>
          </div>
        ) : isSintra ? (
          <div role="tabpanel" id="edition-panel-sintra" aria-labelledby="edition-tab-sintra" className="space-y-2.5">
            {hasActiveSintra && activeSintraGame && (
              <button
                type="button"
                onClick={onContinueSintra}
                className="w-full rounded-2xl px-5 py-4 text-left shadow-xl transition-transform active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <div>
                  <div className="text-base sm:text-lg font-bold">
                    {pt ? 'Continuar Vitrais de Sintra' : 'Continue Stained Glass of Sintra'}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {pt ? `Rodada ${activeSintraGame.round}/6` : `Round ${activeSintraGame.round}/6`} ·{' '}
                    {activeSintraGame.boardSide === 'A'
                      ? pt
                        ? 'Lado A (Ornamentos)'
                        : 'Side A (Ornaments)'
                      : pt
                        ? 'Lado B (Cores)'
                        : 'Side B (Colors)'}{' '}
                    · {activeSintraGame.players.map((p) => p.name).join(' vs. ')}
                  </div>
                </div>
                <span className="text-xl font-bold" aria-hidden="true">→</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSintraSetup}
              className="w-full rounded-2xl px-5 py-4 text-left border shadow-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
              style={{
                background: !hasActiveSintra ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: !hasActiveSintra ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div>
                <div className="text-base sm:text-lg font-bold">
                  {pt ? 'Nova Partida — Vitrais de Sintra' : 'New Stained Glass of Sintra Match'}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {pt
                    ? '2–4 jogadores · Lado A (Ornamentos) ou Lado B (Cores) · 3 níveis de IA + Mestre'
                    : '2–4 players · Side A (Ornaments) or Side B (Color Multiplier) · 3 AI levels + Coach'}
                </div>
              </div>
              <span className="text-xl" aria-hidden="true">🪟</span>
            </button>

            <button
              type="button"
              onClick={onOpenSintraRules}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  📖 {pt ? 'Como Jogar Vitrais de Sintra' : 'How to Play Stained Glass of Sintra'}
                </strong>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Peão Vidraceiro, faixas dupla-face, cascata de janelas e Trilha de Vidro Quebrado.'
                    : 'Glazier pawn, double-sided strips, cascading windows, and Broken Glass Track.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>
          </div>
        ) : isQg ? (
          <div role="tabpanel" id="edition-panel-queens_garden" aria-labelledby="edition-tab-queens_garden" className="space-y-2.5">
            {hasActiveQg && activeQgGame && (
              <button
                type="button"
                onClick={onContinueQg}
                className="w-full rounded-2xl px-5 py-4 text-left shadow-xl transition-transform active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <div>
                  <div className="text-base sm:text-lg font-bold">
                    {pt ? 'Continuar Jardim da Rainha' : "Continue Queen's Garden"}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {pt ? `Rodada ${activeQgGame.round}/4` : `Round ${activeQgGame.round}/4`} ·{' '}
                    {activeQgGame.players.map((p) => p.name).join(' vs. ')}
                  </div>
                </div>
                <span className="text-xl font-bold" aria-hidden="true">→</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenQgSetup}
              className="w-full rounded-2xl px-5 py-4 text-left border shadow-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
              style={{
                background: !hasActiveQg ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: !hasActiveQg ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div>
                <div className="text-base sm:text-lg font-bold">
                  {pt ? 'Nova Partida — Jardim da Rainha' : "New Queen's Garden Match"}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {pt
                    ? '2–4 jogadores · 4 rodadas · Hexágonos por cor e símbolo, Pavilhões e Roda de Pontuação'
                    : '2–4 players · 4 rounds · Color/pattern hex matching, Pavilions & Rotary Wheel'}
                </div>
              </div>
              <span className="text-xl" aria-hidden="true">🌿</span>
            </button>

            <button
              type="button"
              onClick={onOpenQgRules}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  📖 {pt ? 'Como Jogar Jardim da Rainha' : "How to Play Queen's Garden"}
                </strong>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Custo 1–6 por símbolo, Curingas cercando fontes, expansões e grupos conectados.'
                    : 'Pattern costs 1–6, surrounding features for Jokers, expansions & connected groups.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>
          </div>
        ) : isDuel ? (
          <div role="tabpanel" id="edition-panel-duel" aria-labelledby="edition-tab-duel" className="space-y-2.5">
            {hasActiveDuel && activeDuelGame && (
              <button
                type="button"
                onClick={onContinueDuel}
                className="w-full rounded-2xl px-5 py-4 text-left shadow-xl transition-transform active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <div>
                  <div className="text-base sm:text-lg font-bold">
                    {pt ? 'Continuar Azul Duelo' : 'Continue Azul Duel'}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {pt ? `Rodada ${activeDuelGame.round}/5` : `Round ${activeDuelGame.round}/5`} ·{' '}
                    {activeDuelGame.players.map((p) => p.name).join(' vs. ')}
                  </div>
                </div>
                <span className="text-xl font-bold" aria-hidden="true">→</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenDuelSetup}
              className="w-full rounded-2xl px-5 py-4 text-left border shadow-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
              style={{
                background: !hasActiveDuel ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: !hasActiveDuel ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div>
                <div className="text-base sm:text-lg font-bold">
                  {pt ? 'Nova Partida — Azul Duelo' : 'New Azul Duel Match'}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {pt
                    ? '2 jogadores · 5 rodadas · Placas de Cúpula, Sol/Lua e 8 Tábuas de Pontuação'
                    : '2 players · 5 rounds · Rotatable Dome-Plates, Sun/Moon Stacks & 8 Scoring Tablets'}
                </div>
              </div>
              <span className="text-xl" aria-hidden="true">🌙</span>
            </button>

            <button
              type="button"
              onClick={onOpenDuelRules}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  📖 {pt ? 'Como Jogar Azul Duelo' : 'How to Play Azul Duel'}
                </strong>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Cúpulas 2×2 giratórias, pilhas da Lua, Fichas Bônus e Peças Especiais.'
                    : 'Rotatable 2×2 Dome-Plates, Moon LIFO stacks, Bonus Chips, and Special Tiles.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>
          </div>
        ) : (
          <div role="tabpanel" id="edition-panel-summer_pavilion" aria-labelledby="edition-tab-summer_pavilion" className="space-y-2.5">
            {hasActiveSp && activeSpGame && (
              <button
                type="button"
                onClick={onContinueSp}
                className="w-full rounded-2xl px-5 py-4 text-left shadow-xl transition-transform active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                <div>
                  <div className="text-base sm:text-lg font-bold">
                    {pt ? 'Continuar Pavilhão de Verão' : 'Continue Summer Pavilion'}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {pt ? `Rodada ${activeSpGame.round}/6` : `Round ${activeSpGame.round}/6`} ·{' '}
                    {activeSpGame.boardSide === 'colored'
                      ? pt
                        ? 'Lado A'
                        : 'A-Side'
                      : pt
                        ? 'Monocromático B'
                        : 'Monochrome B'}{' '}
                    · {activeSpGame.players.map((p) => p.name).join(' vs. ')}
                  </div>
                </div>
                <span className="text-xl font-bold" aria-hidden="true">→</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSpSetup}
              className="w-full rounded-2xl px-5 py-4 text-left border shadow-md transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
              style={{
                background: !hasActiveSp ? 'var(--accent-primary)' : 'var(--bg-surface)',
                color: !hasActiveSp ? 'var(--accent-primary-ink)' : 'var(--text-primary)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div>
                <div className="text-base sm:text-lg font-bold">
                  {pt ? 'Nova Partida — Pavilhão de Verão' : 'New Summer Pavilion Match'}
                </div>
                <div className="text-xs opacity-80 mt-0.5">
                  {pt
                    ? '2–4 jogadores · Estrelas Coloridas (A) ou Monocromáticas (B) · 3 níveis de IA + Mestre'
                    : '2–4 players · Colored (A) or Monochrome (B) Stars · 3 AI levels + Coach'}
                </div>
              </div>
              <span className="text-xl" aria-hidden="true">✦</span>
            </button>

            <button
              type="button"
              onClick={onOpenSpRules}
              className="surface-card w-full rounded-2xl px-4 py-3.5 text-left transition-all hover:brightness-110 cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <strong className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  📖 {pt ? 'Como Jogar Pavilhão de Verão' : 'How to Play Summer Pavilion'}
                </strong>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Curingas rotativos, Pilares/Estátuas/Janelas, 4 cantos de reserva e pontuação final.'
                    : 'Rotating wilds, Pillars/Statues/Windows, 4 corner slots, and star bonuses.'}
                </p>
              </div>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">→</span>
            </button>
          </div>
        )}

        {/* Footer Links (Classic Rules, Saves & Sync, and Records) */}
        {isClassic && (
          <nav
            aria-label={pt ? 'Mais opções' : 'More options'}
            className="flex items-center justify-center flex-wrap gap-2 pt-2"
          >
            {[
              [pt ? '📖 Regras' : '📖 Rules', onOpenRules],
              [pt ? '💾 Salvos & Nuvem' : '💾 Saves & Sync', onOpenSaves],
              [pt ? '🏆 Recordes' : '🏆 Records', onOpenRecords],
            ].map(([label, fn], idx) => (
              <button
                key={idx}
                type="button"
                onClick={fn as () => void}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {label as string}
              </button>
            ))}
          </nav>
        )}
      </div>
    </main>
  );
};

