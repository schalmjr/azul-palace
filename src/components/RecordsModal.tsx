import React, { useMemo, useState } from 'react';
import { ACHIEVEMENTS, getDailyStreak, loadRecords } from '../engine/records';
import { getTodayKey } from '../engine/daily';
import { listReplays, type SavedReplay } from '../engine/storage';
import { useLocale } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface RecordsModalProps {
  open: boolean;
  onClose: () => void;
  onWatchReplay: (replay: SavedReplay) => void;
}

export const RecordsModal: React.FC<RecordsModalProps> = ({ open, onClose, onWatchReplay }) => {
  const pt = useLocale() === 'pt-BR';
  const [tab, setTab] = useState<'stats' | 'achievements' | 'history'>('stats');
  const store = loadRecords();
  const replays = useMemo(() => new Map(open ? listReplays().map((r) => [r.gameId, r]) : []), [open]);
  const today = getTodayKey();
  const daily = getDailyStreak(store.matches, today);

  const totalGames = store.matches.length;
  const totalWins = store.matches.filter((m) => m.won).length;
  const bestScore = totalGames > 0 ? Math.max(...store.matches.map((m) => m.myScore)) : 0;
  const avgScore =
    totalGames > 0 ? Math.round(store.matches.reduce((s, m) => s + m.myScore, 0) / totalGames) : 0;
  const unlockedCount = Object.keys(store.unlocked).length;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Recordes e Conquistas' : 'Palace Records & Achievements'}
      subtitle={
        pt
          ? `${totalGames} partidas · ${unlockedCount}/${ACHIEVEMENTS.length} conquistas`
          : `${totalGames} matches · ${unlockedCount}/${ACHIEVEMENTS.length} achievements`
      }
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          {([
            ['stats', pt ? 'Resumo' : 'Summary'],
            ['achievements', pt ? `Conquistas (${unlockedCount})` : `Achievements (${unlockedCount})`],
            ['history', pt ? 'Histórico' : 'History'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                tab === id ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
              }`}
              style={{
                background: tab === id ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                borderColor: tab === id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'stats' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: pt ? 'Melhor Pontuação' : 'Personal Best', value: bestScore },
              { label: pt ? 'Média de Pontos' : 'Average Score', value: avgScore },
              { label: pt ? 'Vitórias' : 'Wins', value: `${totalWins}/${totalGames}` },
              { label: pt ? 'Sequência Diária' : 'Daily Streak', value: `🔥 ${daily.streak}` },
            ].map((stat, idx) => (
              <div
                key={idx}
                className="rounded-xl p-3.5 border text-center"
                style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-2xl font-display font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {stat.value}
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'achievements' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = Boolean(store.unlocked[a.id]);
              return (
                <div
                  key={a.id}
                  className={`rounded-xl p-3 border flex items-start gap-3 ${unlocked ? '' : 'opacity-45'}`}
                  style={{
                    background: unlocked ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: unlocked ? 'var(--border-strong)' : 'var(--border-subtle)',
                  }}
                >
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {a.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {pt ? a.titlePt : a.titleEn}
                    </div>
                    <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {pt ? a.descPt : a.descEn}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-2">
            {store.matches.length === 0 ? (
              <p className="text-sm text-center py-6" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Complete uma partida para registrar seu histórico aqui.' : 'Finish a match to record your history here.'}
              </p>
            ) : (
              store.matches.slice(0, 25).map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs"
                  style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {m.won ? '👑 ' : ''}
                      {m.dailyKey
                        ? `${pt ? 'Desafio Diário' : 'Daily'} (${m.dailyKey})`
                        : m.mode === 'online'
                          ? pt
                            ? 'Mesa Online'
                            : 'Online Table'
                          : m.mode === 'pass_and_play'
                            ? `${pt ? 'Local' : 'Pass & Play'} (${m.playerCount}p)`
                            : `Solo vs. ${m.aiDifficulty ?? 'AI'}`}
                    </strong>
                    <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {new Date(m.playedAt).toLocaleDateString(pt ? 'pt-BR' : 'en-US')} · {m.rounds}{' '}
                      {pt ? 'rodadas' : 'rounds'} · {m.completedCols} {pt ? 'col.' : 'cols'} · {m.completedColors}{' '}
                      {pt ? 'cores' : 'sets'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {replays.has(m.id) && (
                      <button
                        type="button"
                        onClick={() => onWatchReplay(replays.get(m.id)!)}
                        className="mr-3 px-2.5 py-1.5 rounded-lg font-bold border cursor-pointer hover:bg-white/10"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        ▶ Replay
                      </button>
                    )}
                    <span className="text-base font-display font-bold" style={{ color: 'var(--accent-primary)' }}>
                      {m.myScore}
                    </span>
                    <span className="ml-1" style={{ color: 'var(--text-muted)' }}>
                      pts
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
