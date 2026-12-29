import React from 'react';
import { getWildColorForRound, SP_TILE_COLORS } from '../board';
import { countTileColors, getLegalDraftMoves, previewDraftOutcome } from '../rules';
import type { SpDraftMove, SpGameState, SpTileColor } from '../types';
import { SP_COLOR_VISUALS, SpDiamondTile, SpStartPlayerToken } from './SpDiamondTile';

interface SpFactoryAreaProps {
  state: SpGameState;
  interactive: boolean;
  coachMove?: SpDraftMove | null;
  onDraft: (move: SpDraftMove) => void;
  pt: boolean;
}

export const SpFactoryArea: React.FC<SpFactoryAreaProps> = ({
  state,
  interactive,
  coachMove = null,
  onDraft,
  pt,
}) => {
  const wild = getWildColorForRound(state.round);
  const legalMoves = interactive ? getLegalDraftMoves(state) : [];

  const isLegal = (source: 'factory' | 'center', color: SpTileColor, factoryIndex?: number) =>
    legalMoves.some((m) => m.source === source && m.color === color && m.factoryIndex === factoryIndex);

  const isCoach = (source: 'factory' | 'center', color: SpTileColor, factoryIndex?: number) =>
    coachMove?.source === source && coachMove?.color === color && coachMove?.factoryIndex === factoryIndex;

  const renderColorGroups = (
    tiles: readonly SpTileColor[],
    source: 'factory' | 'center',
    factoryIndex?: number
  ) => {
    const counts = countTileColors(tiles);
    const presentColors = SP_TILE_COLORS.filter((c) => counts[c] > 0);
    const hasNonWild = presentColors.some((c) => c !== wild);

    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {presentColors.map((color) => {
          const count = counts[color];
          const canDraft = isLegal(source, color, factoryIndex);
          const vis = SP_COLOR_VISUALS[color];
          const move: SpDraftMove = { source, factoryIndex, color };
          const preview = canDraft ? previewDraftOutcome(state, move) : null;
          const highlighted = isCoach(source, color, factoryIndex);

          return (
            <button
              key={color}
              type="button"
              disabled={!canDraft}
              onClick={canDraft ? () => onDraft(move) : undefined}
              title={
                canDraft && preview
                  ? `${pt ? 'Pegar' : 'Take'} ${preview.taken.length} ${
                      preview.extraWildTaken ? (pt ? '(inclui +1 curinga)' : '(includes +1 wild)') : ''
                    }${preview.takesFirstPlayerToken ? ` · -${preview.firstPlayerPenalty} pts` : ''}`
                  : color === wild && hasNonWild
                    ? pt
                      ? 'Curinga vem automaticamente (+1) ao pegar outra cor'
                      : 'Wild tile comes automatically (+1) when picking another color'
                    : undefined
              }
              className={`group relative flex items-center gap-0.5 px-1.5 py-1 rounded-xl border transition-all ${
                canDraft
                  ? 'cursor-pointer hover:scale-105 hover:brightness-110 active:scale-95'
                  : 'cursor-default opacity-75'
              } ${highlighted ? 'ring-2 ring-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.65)]' : ''}`}
              style={{
                background: canDraft ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.25)',
                borderColor: highlighted
                  ? '#38bdf8'
                  : color === wild
                    ? 'rgba(250,204,21,0.55)'
                    : 'var(--border-subtle)',
              }}
              aria-label={
                canDraft && preview
                  ? pt
                    ? `Pegar ${vis.pt} (${preview.taken.length} peças${preview.extraWildTaken ? ', +1 curinga' : ''})`
                    : `Draft ${vis.en} (${preview.taken.length} tiles${preview.extraWildTaken ? ', +1 wild' : ''})`
                  : `${count} ${pt ? vis.pt : vis.en}`
              }
            >
              {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
                <SpDiamondTile key={i} color={color} size="xs" isWild={color === wild} />
              ))}
              {count > 4 && (
                <span className="text-[10px] font-extrabold px-1" style={{ color: 'var(--text-primary)' }}>
                  ×{count}
                </span>
              )}
              {canDraft && preview?.extraWildTaken && (
                <span className="text-[9px] font-extrabold px-1 py-0.5 rounded bg-amber-400 text-slate-950 ml-0.5">
                  +1★
                </span>
              )}
              {canDraft && preview?.takesFirstPlayerToken && (
                <span className="text-[9px] font-extrabold px-1 py-0.5 rounded bg-rose-500 text-white ml-0.5">
                  -{preview.firstPlayerPenalty}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Factory Coasters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {state.factories.map((tiles, fIdx) => {
          const empty = tiles.length === 0;
          return (
            <div
              key={`sp-factory-${fIdx}`}
              className={`surface-card rounded-2xl p-2.5 flex flex-col items-center justify-center min-h-[82px] transition-opacity ${
                empty ? 'opacity-35' : ''
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
                {pt ? `Fábrica ${fIdx + 1}` : `Factory ${fIdx + 1}`}
              </div>
              {empty ? (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Vazia' : 'Empty'}
                </span>
              ) : (
                renderColorGroups(tiles, 'factory', fIdx)
              )}
            </div>
          );
        })}
      </div>

      {/* Center of the Table */}
      <div
        className="surface-card rounded-2xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3"
        style={{ borderColor: state.center.length > 0 ? 'var(--border-strong)' : 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5 shrink-0">
          {state.centerHasFirstPlayerToken && <SpStartPlayerToken size="sm" />}
          <div>
            <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              {pt ? 'Centro da Mesa' : 'Center of the Table'}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {state.centerHasFirstPlayerToken
                ? pt
                  ? '1º a pegar leva o marcador (-1 pt por peça)'
                  : '1st picker takes Start Token (-1 pt per tile)'
                : pt
                  ? 'Marcador de 1º jogador já retirado'
                  : 'Start Player token claimed'}
            </div>
          </div>
        </div>

        <div className="flex-1 flex justify-center sm:justify-end">
          {state.center.length === 0 ? (
            <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nenhuma peça no centro ainda' : 'No tiles in center yet'}
            </span>
          ) : (
            renderColorGroups(state.center, 'center')
          )}
        </div>
      </div>
    </div>
  );
};
