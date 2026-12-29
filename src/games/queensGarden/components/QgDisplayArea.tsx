import React from 'react';
import { useLocale } from '../../../i18n';
import { QG_COLORS, QG_PATTERN_VALUE, QG_PATTERNS, QG_ROUND_WHEEL } from '../hex';
import { previewAcquire } from '../rules';
import type { QgAction, QgColor, QgGameState, QgPattern } from '../types';
import { QG_COLOR_VISUALS, QG_PATTERN_VISUALS, QgHexTileSvg, QgJokerHexBadge } from './QgHexTile';

interface QgDisplayAreaProps {
  state: QgGameState;
  interactive: boolean;
  coachAction: QgAction | null;
  onAcquireColor: (color: QgColor) => void;
  onAcquirePattern: (pattern: QgPattern) => void;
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
            <QgJokerHexBadge count={state.jokerSupply} />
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
                  onClick={() => canClick && onAcquireColor(color)}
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
                  onClick={() => canClick && onAcquirePattern(pattern)}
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
