import React, { useEffect, useState } from 'react';
import { useLocale } from '../../../i18n';
import { QG_COLORS, QG_PATTERN_VALUE, QG_PATTERNS, QG_ROUND_WHEEL } from '../hex';
import { findAcquireSources, previewAcquire, type QgAcquireCriteria } from '../rules';
import type { QgAction, QgColor, QgGameState, QgPattern, QgTakeChoice } from '../types';
import { QG_COLOR_VISUALS, QG_PATTERN_VISUALS, QgHexTileSvg } from './QgHexTile';

interface QgDisplayAreaProps {
  state: QgGameState;
  interactive: boolean;
  coachAction: QgAction | null;
  onAcquireColor: (color: QgColor, take?: QgTakeChoice) => void;
  onAcquirePattern: (pattern: QgPattern, take?: QgTakeChoice) => void;
}

export const QgDisplayArea: React.FC<QgDisplayAreaProps> = ({
  state,
  interactive,
  coachAction,
  onAcquireColor,
  onAcquirePattern,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const curPlayer = state.players[state.currentPlayerIndex];
  const curWheel = QG_ROUND_WHEEL[state.round] ?? [];

  // Open while the player decides which of several identical hexagons to take
  const [choice, setChoice] = useState<{ criteria: QgAcquireCriteria; take: QgTakeChoice } | null>(null);
  useEffect(() => setChoice(null), [state.turnNumber, state.currentPlayerIndex]);

  const acquire = (criteria: QgAcquireCriteria, take?: QgTakeChoice) =>
    criteria.kind === 'color' ? onAcquireColor(criteria.color, take) : onAcquirePattern(criteria.pattern, take);

  const startAcquire = (criteria: QgAcquireCriteria) => {
    const duplicates = [...findAcquireSources(state, criteria)].filter(([, sources]) => sources.length > 1);
    if (duplicates.length === 0) return acquire(criteria);
    // Start from the places the game would pick itself, which are known to fit in storage
    const preview = previewAcquire(state, curPlayer, criteria);
    const taken = new Set([
      ...preview.tiles.map((t) => (t.from === 'stack' ? 'stack' : state.displayClusters[t.from].id) + t.tile.color + t.tile.pattern),
      ...preview.expansions.map((e) => state.displayClusters[e.clusterIndex].id + e.expansion.color + e.expansion.pattern),
    ]);
    const take: QgTakeChoice = {};
    for (const [key, sources] of duplicates) {
      take[key] = (sources.find((s) => taken.has(s.sourceId + key.replace(':', ''))) ?? sources[0]).sourceId;
    }
    setChoice({ criteria, take });
  };

  const choiceSources = choice
    ? [...findAcquireSources(state, choice.criteria)].filter(([, sources]) => sources.length > 1)
    : [];
  // previewAcquire swaps sources when a choice would not fit, so compare with what was asked for
  const choiceFits =
    choice !== null &&
    (() => {
      const p = previewAcquire(state, curPlayer, choice.criteria, choice.take);
      const wantedExpansions = [...findAcquireSources(state, choice.criteria)].filter(
        ([key, sources]) => (sources.find((s) => s.sourceId === choice.take[key]) ?? sources[0]).kind === 'expansion'
      ).length;
      return p.fitsStorage && p.expansions.length === wantedExpansions;
    })();

  return (
    <section
      aria-label={pt ? 'Roda de Pontuação e Área de Escolha' : 'Scoring Wheel and Display Area'}
      className="space-y-3"
    >
      {/* Rotary Scoring Wheel + Supplies */}
      <div
        className="surface-card rounded-2xl border p-3 space-y-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              🎡 {pt ? `Roda — Rodada ${state.round}/4` : `Wheel — Round ${state.round}/4`}
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              {curWheel.map((w, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full border"
                  style={
                    w.kind === 'color' && w.color
                      ? {
                          background: QG_COLOR_VISUALS[w.color].bg,
                          borderColor: QG_COLOR_VISUALS[w.color].border,
                          color: QG_COLOR_VISUALS[w.color].ink,
                        }
                      : {
                          background: 'var(--bg-surface-alt)',
                          borderColor: 'var(--accent-primary)',
                          color: 'var(--text-primary)',
                        }
                  }
                >
                  {w.kind === 'color' && w.color
                    ? `${pt ? QG_COLOR_VISUALS[w.color].pt : QG_COLOR_VISUALS[w.color].en} +${w.pointsPerHex}`
                    : w.pattern
                      ? `${QG_PATTERN_VISUALS[w.pattern].icon} ${pt ? QG_PATTERN_VISUALS[w.pattern].pt : QG_PATTERN_VISUALS[w.pattern].en} +${w.pointsPerHex}`
                      : ''}
                </span>
              ))}
              <span
                className="text-[10px] font-semibold px-2 py-0.5 rounded-full border"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                🏛️ +1
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span title={pt ? 'Peças na bolsa' : 'Tiles in bag'}>🎒 {state.bag.length}</span>
            <span title={pt ? 'Torre de descarte' : 'Tower discard'}>🗼 {state.tower.length}</span>
          </div>
        </div>
      </div>

      {/* Display Area: Current Round Stack + Open Display Clusters + 1-Click Acquire Bar */}
      <div
        className="surface-card rounded-2xl border p-3 space-y-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            🌿 {pt ? 'Mesa de Jardins & Hexágonos' : 'Garden Display & Round Stack'}
          </h2>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {pt ? `Pilha R${state.round}: ${state.roundStack.length}` : `R${state.round} Stack: ${state.roundStack.length}`}
          </span>
        </div>

        {/* Round Stack Top + Open Clusters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {/* Top of Current Round Stack */}
          <div
            className="rounded-xl border p-2.5 space-y-1.5"
            style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-strong)' }}
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-amber-300">
              <span>📦 {pt ? 'Topo da Pilha da Rodada' : 'Current Round Stack'}</span>
              <span>({state.roundStack.length})</span>
            </div>
            {state.stackTopTiles.length === 0 ? (
              <span className="text-xs italic opacity-60" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Pilha esgotada nesta rodada' : 'Stack empty this round'}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {state.stackTopTiles.map((tile) => (
                  <QgHexTileSvg key={tile.id} color={tile.color} pattern={tile.pattern} size="sm" />
                ))}
              </div>
            )}
          </div>

          {/* Open Display Clusters */}
          <div
            className="rounded-xl border p-2.5 space-y-1.5"
            style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              🌸 {pt ? `Expansões Abertas (${state.displayClusters.length})` : `Open Display (${state.displayClusters.length})`}
            </div>
            {state.displayClusters.length === 0 ? (
              <span className="text-xs italic opacity-60" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Pegue do topo para revelar expansões' : 'Acquire from stack to reveal clusters'}
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {state.displayClusters.map((cluster) =>
                  cluster.flipped ? (
                    <div
                      key={cluster.id}
                      className="rounded-lg px-1.5 py-1 border border-emerald-400/60 bg-emerald-950/50 flex items-center gap-1"
                      title={pt ? 'Expansão de Pavilhão revelada! Coletável pela cor ou símbolo.' : 'Flipped Pavilion Expansion! Acquirable by its color or pattern.'}
                    >
                      <span className="text-[10px]">🏛️</span>
                      <QgHexTileSvg color={cluster.expansion.color} pattern={cluster.expansion.pattern} size="xs" />
                    </div>
                  ) : (
                    <div
                      key={cluster.id}
                      className="rounded-lg px-1.5 py-1 border border-white/10 bg-black/25 flex items-center gap-1"
                    >
                      {cluster.tiles.map((t) => (
                        <QgHexTileSvg key={t.id} color={t.color} pattern={t.pattern} size="xs" />
                      ))}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>

        {interactive && choice && (
          <div
            role="group"
            aria-label={pt ? 'Escolher entre hexágonos idênticos' : 'Choose between identical hexagons'}
            className="rounded-xl border p-2.5 space-y-2"
            style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--accent-primary)' }}
          >
            <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {pt
                ? 'Há hexágonos idênticos e você leva só um de cada. De onde quer pegar?'
                : 'Some hexagons are identical and you take only one of each. Where from?'}
            </p>
            {choiceSources.map(([key, sources]) => (
              <div key={key} className="flex flex-wrap gap-1.5">
                {sources.map((source) => {
                  const cluster = state.displayClusters.find((c) => c.id === source.sourceId);
                  const tiles = source.sourceId === 'stack' ? state.stackTopTiles : cluster?.tiles ?? [];
                  const chosen = choice.take[key] === source.sourceId;
                  const hex = source.kind === 'tile' ? source.tile : source.expansion;
                  const isLast = source.kind === 'tile' && source.from !== 'stack' && tiles.length === 1;
                  return (
                    <button
                      key={source.sourceId}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setChoice({ ...choice, take: { ...choice.take, [key]: source.sourceId } })}
                      className={`flex items-center gap-1 rounded-xl px-2 py-1 border text-[11px] font-semibold cursor-pointer ${
                        chosen ? 'ring-2 ring-amber-400' : ''
                      }`}
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <QgHexTileSvg color={hex.color} pattern={hex.pattern} size="xs" />
                      <span>
                        {source.kind === 'expansion'
                          ? pt ? 'a Expansão 🏛️' : 'the Expansion 🏛️'
                          : source.from === 'stack'
                            ? pt ? 'da pilha' : 'from the stack'
                            : isLast
                              ? pt ? 'da mesa (vira a Expansão)' : 'from the display (flips the Expansion)'
                              : pt ? 'da mesa, junto de' : 'from the display, next to'}
                      </span>
                      {source.kind === 'tile' && source.from !== 'stack' &&
                        tiles
                          .filter((t) => t.id !== source.tile.id)
                          .map((t) => <QgHexTileSvg key={t.id} color={t.color} pattern={t.pattern} size="xs" dim />)}
                    </button>
                  );
                })}
              </div>
            ))}
            {!choiceFits && (
              <p className="text-[11px]" style={{ color: '#fca5a5' }}>
                {pt ? 'Esta escolha não cabe no armazém.' : 'This choice does not fit in storage.'}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!choiceFits}
                onClick={() => acquire(choice.criteria, choice.take)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                {pt ? 'Coletar' : 'Acquire'}
              </button>
              <button
                type="button"
                onClick={() => setChoice(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {pt ? 'Cancelar' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {/* 1-Click Acquire by Color OR by Pattern */}
        <div className="space-y-2 pt-1 border-t border-white/10">
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Coletar por Cor (padrões distintos):' : 'Acquire by Color (distinct patterns):'}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {QG_COLORS.map((color) => {
              const prev = previewAcquire(state, curPlayer, { kind: 'color', color });
              const totalFound = prev.tiles.length + prev.expansions.length;
              const canClick = interactive && prev.fitsStorage;
              const isCoach = coachAction?.kind === 'acquire_color' && coachAction.color === color;
              const vis = QG_COLOR_VISUALS[color];
              return (
                <button
                  key={color}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && startAcquire({ kind: 'color', color })}
                  className={`rounded-xl px-2 py-1.5 border text-[11px] font-bold flex items-center justify-between gap-1 transition-all ${
                    canClick ? 'cursor-pointer hover:scale-[1.03] shadow' : 'opacity-35 cursor-not-allowed'
                  } ${isCoach ? 'ring-2 ring-cyan-300 animate-pulse' : ''}`}
                  style={{
                    background: vis.bg,
                    borderColor: isCoach ? '#67e8f9' : vis.border,
                    color: vis.ink,
                  }}
                >
                  <span className="truncate">{pt ? vis.pt.split(' ')[0] : vis.en.split(' ')[0]}</span>
                  <span>
                    {totalFound > 0
                      ? `${prev.tiles.length}${prev.expansions.length > 0 ? `+${prev.expansions.length}🏛` : ''}`
                      : '0'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Ou Coletar por Símbolo (cores distintas):' : 'Or Acquire by Pattern (distinct colors):'}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {QG_PATTERNS.map((pattern) => {
              const prev = previewAcquire(state, curPlayer, { kind: 'pattern', pattern });
              const totalFound = prev.tiles.length + prev.expansions.length;
              const canClick = interactive && prev.fitsStorage;
              const isCoach = coachAction?.kind === 'acquire_pattern' && coachAction.pattern === pattern;
              const pVis = QG_PATTERN_VISUALS[pattern];
              return (
                <button
                  key={pattern}
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && startAcquire({ kind: 'pattern', pattern })}
                  className={`rounded-xl px-2 py-1.5 border text-[11px] font-bold flex items-center justify-between gap-1 transition-all ${
                    canClick ? 'cursor-pointer hover:scale-[1.03]' : 'opacity-35 cursor-not-allowed'
                  } ${isCoach ? 'ring-2 ring-cyan-300 animate-pulse' : ''}`}
                  style={{
                    background: 'var(--bg-slot)',
                    borderColor: isCoach ? '#67e8f9' : canClick ? 'var(--border-strong)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>
                    {pVis.icon}
                    {QG_PATTERN_VALUE[pattern]}
                  </span>
                  <span>
                    {totalFound > 0
                      ? `${prev.tiles.length}${prev.expansions.length > 0 ? `+${prev.expansions.length}🏛` : ''}`
                      : '0'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
