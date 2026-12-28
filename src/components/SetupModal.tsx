import React, { useState } from 'react';
import type { AIDifficulty, ExpansionKey, NewGameOptions, PlayerCount, WallVariant } from '../types/game';
import { WALL_VARIANTS } from '../engine/boards';
import { EXPANSION_KEYS, keysToExpansions } from '../engine/constants';
import { DIFFICULTY_LABELS, EXPANSION_LABELS, useLocale, WALL_LABELS } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface SetupModalProps {
  open: boolean;
  onClose: () => void;
  onStart: (options: NewGameOptions) => void;
}

export const SetupModal: React.FC<SetupModalProps> = ({ open, onClose, onStart }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [mode, setMode] = useState<'solo' | 'pass_and_play'>('solo');
  const [playerCount, setPlayerCount] = useState<PlayerCount>(2);
  const [difficulty, setDifficulty] = useState<AIDifficulty>('artisan');
  const [variant, setVariant] = useState<WallVariant>('standard');
  const [selectedExpansions, setSelectedExpansions] = useState<ExpansionKey[]>([]);
  const [privacyHandoff, setPrivacyHandoff] = useState(false);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [names, setNames] = useState<string[]>(['', '', '', '']);

  const toggleExpansion = (key: ExpansionKey) => {
    setSelectedExpansions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expansions = keysToExpansions(selectedExpansions);
    onStart({
      mode,
      variant,
      ...(expansions && { expansions }),
      playerCount,
      aiDifficulty: difficulty,
      privacyHandoff,
      coachEnabled,
      // Name fields only exist for Pass & Play; never let them rename the AI opponents
      playerNames: mode === 'pass_and_play' ? names.slice(0, playerCount) : undefined,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Configurar Nova Partida' : 'New Azul Match'}
      subtitle={pt ? 'Escolha o modo, o lado do tabuleiro e as expansões.' : 'Choose mode, board side, and optional expansions.'}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {/* Mode */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Modo de Jogo' : 'Game Mode'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['solo', pt ? 'Solo vs. IA' : 'Solo vs. AI'],
              ['pass_and_play', pt ? 'Passar o Aparelho' : 'Pass & Play'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMode(val)}
                className={`py-2.5 px-3 rounded-xl font-semibold border transition-all cursor-pointer ${
                  mode === val ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  background: mode === val ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: mode === val ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Player Count */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Jogadores (Fábricas)' : 'Players (Factories)'}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([
              [2, '2 (5)'],
              [3, '3 (7)'],
              [4, '4 (9)'],
            ] as const).map(([cnt, label]) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setPlayerCount(cnt)}
                className={`py-2 px-3 rounded-xl font-semibold border transition-all cursor-pointer ${
                  playerCount === cnt ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  background: playerCount === cnt ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: playerCount === cnt ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* AI Difficulty */}
        {mode === 'solo' && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nível da IA' : 'AI Difficulty'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['apprentice', 'artisan', 'master'] as const).map((diff) => {
                const meta = DIFFICULTY_LABELS[locale][diff];
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficulty(diff)}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      difficulty === diff ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      background: difficulty === diff ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                      borderColor: difficulty === diff ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {meta.name}
                  </button>
                );
              })}
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              {DIFFICULTY_LABELS[locale][difficulty].desc}
            </p>
          </div>
        )}

        {/* Pass & Play Names */}
        {mode === 'pass_and_play' && (
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nomes dos Jogadores' : 'Player Names'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: playerCount }, (_, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={18}
                  value={names[idx]}
                  onChange={(e) => {
                    const next = [...names];
                    next[idx] = e.target.value;
                    setNames(next);
                  }}
                  placeholder={pt ? `Jogador ${idx + 1}` : `Player ${idx + 1}`}
                  className="px-3 py-2 rounded-xl border text-sm"
                  style={{
                    background: 'var(--bg-slot)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Board Side */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Lado do Tabuleiro' : 'Board Side'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {WALL_VARIANTS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVariant(v)}
                className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
                  variant === v ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  background: variant === v ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: variant === v ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {WALL_LABELS[locale][v].name}
              </button>
            ))}
          </div>
        </div>

        {/* Official Expansions */}
        <fieldset className="space-y-1.5">
          <legend className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Expansões (Opcional)' : 'Expansions (Optional)'}
          </legend>
          <div className="space-y-1.5">
            {EXPANSION_KEYS.map((key) => {
              const checked = selectedExpansions.includes(key);
              const meta = EXPANSION_LABELS[locale][key];
              return (
                <label
                  key={key}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer select-none transition-colors ${
                    checked ? 'ring-1 ring-amber-400' : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{
                    background: checked ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleExpansion(key)}
                    className="mt-0.5 w-4 h-4 shrink-0 accent-amber-500"
                  />
                  <span className="min-w-0 leading-snug">
                    <span className="block text-xs sm:text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {meta.icon} {meta.name}
                    </span>
                    <span className="block text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {meta.desc}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Learning & Handoff toggles */}
        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-7">
            <input
              type="checkbox"
              checked={coachEnabled}
              onChange={(e) => setCoachEnabled(e.target.checked)}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              {pt ? 'Ativar Dicas do Treinador durante o jogo' : 'Enable live Coach Hints while playing'}
            </span>
          </label>

          {mode === 'pass_and_play' && (
            <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-7">
              <input
                type="checkbox"
                checked={privacyHandoff}
                onChange={(e) => setPrivacyHandoff(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
              <span className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                {pt ? 'Tela de passagem entre turnos' : 'Show pass-device screen between turns'}
              </span>
            </label>
          )}
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {pt ? 'Cancelar' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-sm font-bold shadow-lg cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Começar Partida' : 'Start Match'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
