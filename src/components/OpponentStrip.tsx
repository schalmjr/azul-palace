import React from 'react';
import type { GameState } from '../types/game';
import { useLocale } from '../i18n';

interface OpponentStripProps {
  state: GameState;
  viewingIndex: number;
  onSelectPlayer: (index: number) => void;
}

const MINI_COLOR: Record<string, string> = {
  blue: '#2563eb',
  yellow: '#eab308',
  red: '#dc2626',
  black: '#334155',
  teal: '#06b6d4',
};

export const OpponentStrip: React.FC<OpponentStripProps> = ({ state, viewingIndex, onSelectPlayer }) => {
  const pt = useLocale() === 'pt-BR';

  return (
    <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar -mx-1 -mt-1 p-1" role="tablist" aria-label={pt ? 'Jogadores' : 'Players'}>
      {state.players.map((p, idx) => {
        const isTurn = idx === state.activePlayerIndex && state.phase === 'drafting';
        const isViewing = idx === viewingIndex;
        return (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={isViewing}
            onClick={() => onSelectPlayer(idx)}
            className={`surface-card rounded-xl px-2.5 py-2 flex items-center gap-2.5 shrink-0 transition-all cursor-pointer text-left ${
              isViewing ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-(--bg-canvas)' : 'opacity-80 hover:opacity-100'
            } ${isTurn ? 'border-amber-400!' : ''}`}
          >
            {/* Mini 5x5 Wall Preview */}
            <div
              className="grid grid-cols-5 gap-[2px] p-1 rounded-md shrink-0"
              style={{ background: 'var(--bg-slot)' }}
              aria-hidden="true"
            >
              {p.wall.flatMap((row, r) =>
                row.map((cell, c) => (
                  <span
                    key={`${r}-${c}`}
                    className="w-2 h-2 rounded-[2px]"
                    style={{
                      background: cell ? MINI_COLOR[cell] : 'rgba(148,163,184,0.18)',
                    }}
                  />
                ))
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {isTurn && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                    title={pt ? 'Turno atual' : 'Active turn'}
                  />
                )}
                <span className="text-xs font-bold truncate max-w-[6.5rem]" style={{ color: 'var(--text-primary)' }}>
                  {p.name}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <strong style={{ color: 'var(--accent-primary)' }}>{p.score} pts</strong>
                {p.floor.length > 0 && <span className="text-rose-400">↘{p.floor.length}</span>}
                {p.hasFirstMarker && <span className="text-amber-300 font-bold">①</span>}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
