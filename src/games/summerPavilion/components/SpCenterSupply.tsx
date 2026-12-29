import React from 'react';
import { getWildColorForRound, SP_WILD_ORDER } from '../board';
import type { SpGameState } from '../types';
import { SP_COLOR_VISUALS, SpDiamondTile } from './SpDiamondTile';

interface SpCenterSupplyProps {
  state: SpGameState;
  canPickBonus: boolean;
  coachSupplyIndex?: number | null;
  onPickSupply: (index: number) => void;
  pt: boolean;
}

export const SpCenterSupply: React.FC<SpCenterSupplyProps> = ({
  state,
  canPickBonus,
  coachSupplyIndex = null,
  onPickSupply,
  pt,
}) => {
  const wild = getWildColorForRound(state.round);
  const wildVis = SP_COLOR_VISUALS[wild];

  return (
    <div
      className={`surface-card rounded-2xl p-3 sm:p-3.5 space-y-3 transition-all ${
        canPickBonus ? 'ring-2 ring-amber-400 shadow-[0_0_24px_rgba(250,204,21,0.28)]' : ''
      }`}
    >
      {/* 6-Round Wild Color Track */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Curingas por Rodada' : 'Wilds by Round'}
          </span>
          <span
            className="text-[11px] font-bold px-2 py-0.5 rounded-full"
            style={{ background: wildVis.bg, color: wildVis.ink }}
          >
            ★ R{state.round}: {pt ? wildVis.pt : wildVis.en}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>🎒 {state.bag.length}</span>
          <span>🗼 {state.tower.length}</span>
        </div>
      </div>

      {/* 6 round pills */}
      <div className="grid grid-cols-6 gap-1">
        {SP_WILD_ORDER.map((color, idx) => {
          const roundNum = idx + 1;
          const isCurrent = roundNum === state.round;
          const isNext = roundNum === state.round + 1;
          const isPast = roundNum < state.round;
          const vis = SP_COLOR_VISUALS[color];
          return (
            <div
              key={color}
              className={`rounded-lg px-1 py-1 text-center border transition-all ${
                isCurrent ? 'ring-2 ring-amber-300 scale-[1.03]' : isPast ? 'opacity-40' : 'opacity-85'
              }`}
              style={{
                background: isCurrent ? vis.bg : 'var(--bg-slot)',
                borderColor: isCurrent ? '#fde047' : isNext ? vis.border : 'var(--border-subtle)',
                color: isCurrent ? vis.ink : 'var(--text-secondary)',
              }}
            >
              <div className="text-[10px] font-extrabold leading-none">R{roundNum}</div>
              <div className="flex items-center justify-center gap-0.5 mt-0.5">
                <span
                  className="inline-block w-2.5 h-2.5 rotate-45 rounded-[2px] border border-white/40"
                  style={{ background: vis.bgLight }}
                  aria-hidden="true"
                />
                <span className="text-[10px] font-semibold truncate hidden sm:inline">
                  {pt ? vis.pt : vis.en}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 10-Space Central Supply */}
      <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {canPickBonus ? (
              <span className="text-amber-300 animate-pulse">
                ✨{' '}
                {pt
                  ? `Escolha ${state.pendingBonusPicks} peça${state.pendingBonusPicks > 1 ? 's' : ''} bônus do Suprimento!`
                  : `Pick ${state.pendingBonusPicks} bonus tile${state.pendingBonusPicks > 1 ? 's' : ''} from Supply!`}
              </span>
            ) : (
              <span>{pt ? 'Suprimento Central (Bônus)' : 'Central Bonus Supply'}</span>
            )}
          </div>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Pilar +1 · Estátua +2 · Janela +3' : 'Pillar +1 · Statue +2 · Window +3'}
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 justify-items-center">
          {state.supply.map((tile, idx) => {
            if (!tile) {
              return (
                <div
                  key={`supply-empty-${idx}`}
                  className="w-7 h-10 rounded-md border border-dashed flex items-center justify-center text-[10px]"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  ·
                </div>
              );
            }
            const vis = SP_COLOR_VISUALS[tile];
            const isCoach = canPickBonus && coachSupplyIndex === idx;
            return (
              <div
                key={`supply-${idx}`}
                className={isCoach ? 'ring-2 ring-sky-400 rounded-md p-0.5' : undefined}
              >
                <SpDiamondTile
                  color={tile}
                  size="sm"
                  isWild={tile === wild}
                  selected={isCoach}
                  onClick={canPickBonus ? () => onPickSupply(idx) : undefined}
                  ariaLabel={
                    canPickBonus
                      ? pt
                        ? `Pegar bônus ${vis.pt} do Suprimento`
                        : `Take bonus ${vis.en} from Supply`
                      : pt
                        ? `Suprimento: ${vis.pt}`
                        : `Supply: ${vis.en}`
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
