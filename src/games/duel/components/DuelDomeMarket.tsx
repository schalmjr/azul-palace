import React from 'react';
import { useLocale } from '../../../i18n';
import { DUEL_SCORING_TABLETS, evaluateScoringTablet } from '../plates';
import { canDrawAnotherDuelDome } from '../reducer';
import type { DuelAction, DuelDomePlateDef, DuelGameState, DuelPendingDomeDraw } from '../types';
import { DuelTile } from './DuelTile';

interface DuelDomeMarketProps {
  state: DuelGameState;
  interactiveSetup: boolean;
  interactivePlay: boolean;
  selectedSetupMarketIndex: number | null;
  coachAction: DuelAction | null;
  onSelectSetupPlate: (marketIndex: number) => void;
  onClaimMarket: (marketIndex: number) => void;
  onClaimDeck: () => void;
  /** True when the viewer is the one buying face-down plates right now. */
  interactiveDraw: boolean;
  onDrawAnother: () => void;
  onRevealDraw: () => void;
  onPickDrawn: (index: number) => void;
}

const DomePlatePreview: React.FC<{ plate: DuelDomePlateDef }> = ({ plate }) => (
  <div className="grid grid-cols-2 gap-1 p-1.5 rounded-xl bg-black/30 border border-white/10">
    {plate.cells.map((cell, idx) => (
      <DuelTile key={idx} type={cell} size="xs" ghost={cell !== 'joker' && cell !== 'special'} />
    ))}
  </div>
);

/** The kind is printed on the back of every plate, so it is known even face-down. */
const domeKindLabel = (kind: DuelDomePlateDef['kind'], pt: boolean): string =>
  kind === 'joker' ? (pt ? '🌈 Curinga' : '🌈 Joker') : pt ? '✦ Especial' : '✦ Special';

/** Buying from the face-down pile: draw at 1 pt each, look, keep one, return the rest. */
const DuelDomeDraw: React.FC<{
  state: DuelGameState;
  draw: DuelPendingDomeDraw;
  onDrawAnother: () => void;
  onReveal: () => void;
  onPick: (index: number) => void;
}> = ({ state, draw, onDrawAnother, onReveal, onPick }) => {
  const pt = useLocale() === 'pt-BR';
  const prompt = !draw.revealed
    ? pt
      ? 'Compre mais placas por 1 pt cada, ou pare e olhe.'
      : 'Draw more plates for 1 pt each, or stop and look.'
    : draw.kept === null
      ? pt
        ? 'Toque na placa que você quer manter.'
        : 'Tap the plate you want to keep.'
      : pt
        ? 'Toque na próxima placa que volta para o fundo do baralho.'
        : 'Tap the next plate to go to the bottom of the deck.';
  return (
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{ background: 'rgba(245, 158, 11, 0.12)', borderColor: '#fbbf24' }}
    >
      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
        {prompt}
      </p>
      <div className="flex flex-wrap gap-2">
        {draw.plates.map((plate, idx) =>
          draw.revealed ? (
            <button
              key={plate.id}
              type="button"
              onClick={() => onPick(idx)}
              className="rounded-xl cursor-pointer hover:brightness-125"
              aria-label={`${pt ? 'Placa' : 'Plate'} ${idx + 1}: ${domeKindLabel(plate.kind, pt)}`}
            >
              <DomePlatePreview plate={plate} />
            </button>
          ) : (
            <span
              key={plate.id}
              className="rounded-xl border px-2 py-3 text-[10px] font-bold"
              style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              {domeKindLabel(plate.kind, pt)}
            </span>
          )
        )}
      </div>
      {!draw.revealed && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canDrawAnotherDuelDome(state)}
            onClick={onDrawAnother}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ borderColor: 'var(--accent-primary)', color: 'var(--text-primary)' }}
          >
            {pt ? 'Comprar outra (-1 pt)' : 'Draw another (-1 pt)'}
          </button>
          <button
            type="button"
            onClick={onReveal}
            className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Parar e olhar' : 'Stop and look'}
          </button>
        </div>
      )}
    </div>
  );
};

/**
 * Displays the 3 face-up Dome-Plates (+ deck draw for 1 pt) AND the 3 active Endgame Scoring Tablets
 * with live scores for both players.
 */
export const DuelDomeMarket: React.FC<DuelDomeMarketProps> = ({
  state,
  interactiveSetup,
  interactivePlay,
  selectedSetupMarketIndex,
  coachAction,
  onSelectSetupPlate,
  onClaimMarket,
  onClaimDeck,
  interactiveDraw,
  onDrawAnother,
  onRevealDraw,
  onPickDrawn,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const curPlayer = state.players[state.currentPlayerIndex];
  const hasOpenSlot = curPlayer.domes.some((d) => d === null);
  const canClaimInPlay = interactivePlay && curPlayer.domeTokensLeft > 0 && hasOpenSlot;
  const canDrawDeck = canClaimInPlay && state.domeDeck.length > 0 && curPlayer.score >= 1;

  return (
    <section
      aria-label={pt ? 'Placas de Cúpula e Tábuas de Pontuação' : 'Dome-Plates and Scoring Tablets'}
      className="surface-card rounded-2xl border p-3 space-y-3"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      {/* Dome-Plates Row */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              🏛️ {pt ? 'Placas de Cúpula' : 'Dome-Plates'}
            </h2>
            {state.round < 5 && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--bg-surface-alt)', color: 'var(--accent-primary)' }}
              >
                {pt ? `Fichas: ${curPlayer.domeTokensLeft}/2` : `Tokens: ${curPlayer.domeTokensLeft}/2`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span title={pt ? 'Peças na bolsa' : 'Tiles in bag'}>🎒 {state.bag.length}</span>
            <span title={pt ? 'Torre de descarte' : 'Tower discard'}>🗼 {state.tower.length}</span>
          </div>
        </div>

        {state.round >= 5 ? (
          <div className="text-xs italic px-2 py-1 rounded-lg bg-black/20" style={{ color: 'var(--text-muted)' }}>
            {pt
              ? 'Rodada Final (5/5) — todas as 9 Placas de Cúpula já foram instaladas!'
              : 'Final Round (5/5) — all 9 Dome-Plates are already installed!'}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {state.domeMarket.map((plate, idx) => {
              const isSelectedSetup = interactiveSetup && selectedSetupMarketIndex === idx;
              const isCoach = coachAction?.kind === 'claim_dome_market' && coachAction.marketIndex === idx;
              const clickable = plate !== null && (interactiveSetup || canClaimInPlay);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!clickable}
                  onClick={() => {
                    if (interactiveSetup) onSelectSetupPlate(idx);
                    else if (canClaimInPlay) onClaimMarket(idx);
                  }}
                  aria-pressed={isSelectedSetup}
                  className={`rounded-xl border p-1.5 flex flex-col items-center justify-center gap-1 transition-all ${
                    plate === null
                      ? 'opacity-30 border-dashed'
                      : clickable
                        ? 'cursor-pointer hover:scale-[1.03]'
                        : 'opacity-80 cursor-default'
                  } ${isSelectedSetup ? 'ring-2 ring-amber-400 shadow-lg' : ''} ${
                    isCoach ? 'ring-2 ring-cyan-300 animate-pulse' : ''
                  }`}
                  style={{
                    background: isSelectedSetup ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: isSelectedSetup ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  {plate ? (
                    <>
                      <DomePlatePreview plate={plate} />
                      <span className="text-[9px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                        {domeKindLabel(plate.kind, pt)}
                      </span>
                    </>
                  ) : (
                    <span className="text-[10px] py-5" style={{ color: 'var(--text-muted)' }}>
                      —
                    </span>
                  )}
                </button>
              );
            })}

            {/* Draw from Deck (-1 pt) */}
            <button
              type="button"
              disabled={!canDrawDeck}
              onClick={onClaimDeck}
              className={`rounded-xl border p-1.5 flex flex-col items-center justify-center gap-1 text-center transition-all ${
                canDrawDeck
                  ? 'cursor-pointer hover:scale-[1.03]'
                  : 'opacity-45 cursor-not-allowed'
              } ${coachAction?.kind === 'claim_dome_deck' ? 'ring-2 ring-cyan-300 animate-pulse' : ''}`}
              style={{
                background: 'var(--bg-slot)',
                borderColor: canDrawDeck ? 'var(--border-strong)' : 'var(--border-subtle)',
              }}
              title={pt ? 'Gaste 1 ponto para comprar do baralho fechado' : 'Spend 1 point to draw from the face-down stack'}
            >
              <span className="text-lg" aria-hidden="true">🃏</span>
              <span className="text-[10px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                {pt ? `Baralho (${state.domeDeck.length})` : `Deck (${state.domeDeck.length})`}
              </span>
              {state.domeDeck.length > 0 && (
                <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                  {domeKindLabel(state.domeDeck[state.domeDeck.length - 1].kind, pt)}
                </span>
              )}
              <span className="text-[9px] font-bold text-amber-300">-1 pt</span>
            </button>
          </div>
        )}
      </div>

      {interactiveDraw && state.pendingDraw && (
        <DuelDomeDraw
          state={state}
          draw={state.pendingDraw}
          onDrawAnother={onDrawAnother}
          onReveal={onRevealDraw}
          onPick={onPickDrawn}
        />
      )}

      {/* 3 Active Scoring Tablets with Live Progress */}
      <div className="space-y-1.5 pt-1 border-t border-white/10">
        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          🏆 {pt ? 'Tábuas de Pontuação Final' : 'Endgame Scoring Tablets'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {state.scoringTablets.map((tabId) => {
            const meta = DUEL_SCORING_TABLETS[tabId];
            const p0Pts = evaluateScoringTablet(state.players[0], tabId);
            const p1Pts = evaluateScoringTablet(state.players[1], tabId);
            return (
              <div
                key={tabId}
                className="rounded-xl p-2 border space-y-1"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
                title={pt ? meta.descPt : meta.descEn}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {meta.icon} {pt ? meta.titlePt : meta.titleEn}
                  </span>
                </div>
                <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {pt ? meta.descPt : meta.descEn}
                </p>
                <div className="flex items-center justify-between text-[10px] font-bold pt-0.5">
                  <span style={{ color: state.players[0].accentColor }}>
                    {state.players[0].name.slice(0, 8)}: {p0Pts >= 0 ? `+${p0Pts}` : p0Pts}
                  </span>
                  <span style={{ color: state.players[1].accentColor }}>
                    {state.players[1].name.slice(0, 8)}: {p1Pts >= 0 ? `+${p1Pts}` : p1Pts}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
