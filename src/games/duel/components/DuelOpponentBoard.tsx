import React from 'react';
import { useLocale } from '../../../i18n';
import { DUEL_DOME_SLOTS } from '../plates';
import { computeRoundPenalty } from '../rules';
import type { DuelGameState } from '../types';
import { DuelBonusChipBadge, DuelFirstPlayerBadge, DuelTile } from './DuelTile';

interface DuelOpponentBoardProps {
  state: DuelGameState;
  playerIndex: 0 | 1;
  isCurrentTurn: boolean;
}

/**
 * Live compact rival ceiling & pattern line overview (visible simultaneously on desktop and phone!).
 */
export const DuelOpponentBoard: React.FC<DuelOpponentBoardProps> = ({
  state,
  playerIndex,
  isCurrentTurn,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const player = state.players[playerIndex];
  const penalty = computeRoundPenalty(player);

  return (
    <article
      aria-label={pt ? `Cúpula de ${player.name}` : `${player.name}'s ceiling`}
      className={`surface-card rounded-2xl border p-3 space-y-2 transition-all ${
        isCurrentTurn ? 'ring-2 ring-amber-400' : ''
      }`}
      style={{ borderColor: isCurrentTurn ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0"
            style={{ background: player.accentColor, color: '#0f172a' }}
            aria-hidden="true"
          >
            {player.avatar}
          </span>
          <strong className="text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
            {player.name}
          </strong>
          {isCurrentTurn && (
            <span className="text-[10px] font-bold text-amber-300 shrink-0">
              {pt ? '• vez' : '• turn'}
            </span>
          )}
          {player.hasFirstPlayerToken && <DuelFirstPlayerBadge compact />}
          {player.passed && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-200">
              {pt ? 'Passou' : 'Passed'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {penalty > 0 && <span className="text-rose-400 font-bold">-{penalty}</span>}
          <span
            className="font-extrabold px-2.5 py-0.5 rounded-full"
            style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-primary)' }}
          >
            {player.score} pts
          </span>
        </div>
      </div>

      {/* Compact Pattern Lines + 3×3 Dome Ceiling side-by-side */}
      <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
        {/* Compact 6 pattern lines */}
        <div className="space-y-1">
          {player.lines.map((line, rIdx) => (
            <div key={rIdx} className="flex items-center justify-end gap-0.5 h-[19px]">
              <span className="text-[9px] font-mono opacity-45 mr-auto">{rIdx + 1}</span>
              {Array.from({ length: line.capacity }).map((_, sIdx) => {
                const filled = sIdx >= line.capacity - line.count;
                return (
                  <span
                    key={sIdx}
                    className="w-4 h-4 rounded-full flex items-center justify-center border border-slate-600/40"
                  >
                    {filled && line.color ? <DuelTile type={line.color} size="xxs" /> : null}
                  </span>
                );
              })}
            </div>
          ))}
        </div>

        {/* Compact 3×3 Dome Ceiling */}
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: DUEL_DOME_SLOTS }).map((_, domeIdx) => {
            const dome = player.domes[domeIdx];
            if (!dome) {
              return (
                <div
                  key={domeIdx}
                  className="w-10 h-10 rounded-lg border border-dashed border-slate-600/45 bg-black/20"
                />
              );
            }
            return (
              <div
                key={domeIdx}
                className="w-10 h-10 rounded-lg border p-0.5 grid grid-cols-2 grid-rows-2 gap-0.5 place-items-center bg-black/30"
                style={{ borderColor: dome.tiles.every(Boolean) ? '#fbbf24' : 'var(--border-subtle)' }}
              >
                {dome.spaces.map((sp, cIdx) => {
                  const placed = dome.tiles[cIdx];
                  return placed ? (
                    <DuelTile key={cIdx} type={placed} size="xxs" />
                  ) : (
                    <DuelTile key={cIdx} type={sp} size="xxs" ghost className="opacity-65" />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Opponent Bonus Chips & Broken Count */}
      {(player.bonusChips.length > 0 || player.brokenTiles.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10 text-[10px]">
          <div className="flex items-center gap-1 flex-wrap">
            <span style={{ color: 'var(--text-muted)' }}>🌙</span>
            {player.bonusChips.map((c, idx) => (
              <DuelBonusChipBadge key={idx} color={c} size="xs" />
            ))}
          </div>
          {player.brokenTiles.length > 0 && (
            <span className="text-rose-300 font-semibold">
              💔 {player.brokenTiles.length}/4
            </span>
          )}
        </div>
      )}
    </article>
  );
};
