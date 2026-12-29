import React, { useState } from 'react';
import { ModalDialog } from '../../../components/ModalDialog';
import { DIFFICULTY_LABELS, useLocale } from '../../../i18n';
import type { AIDifficulty } from '../../../types/game';
import type { DuelGameMode, DuelNewGameOptions, DuelTabletPreset } from '../types';

interface DuelSetupModalProps {
  open: boolean;
  onClose: () => void;
  onStart: (options: DuelNewGameOptions) => void;
}

export const DuelSetupModal: React.FC<DuelSetupModalProps> = ({ open, onClose, onStart }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [mode, setMode] = useState<DuelGameMode>('solo');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('artisan');
  const [tabletPreset, setTabletPreset] = useState<DuelTabletPreset>('starter');
  const [privacyHandoff, setPrivacyHandoff] = useState(false);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [names, setNames] = useState<[string, string]>(['', '']);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({
      mode,
      aiDifficulty: difficulty,
      tabletPreset,
      privacyHandoff,
      coachEnabled,
      playerNames: mode === 'pass_and_play' ? names : undefined,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Nova Partida — Azul Duelo' : 'New Azul Duel Match'}
      subtitle={
        pt
          ? 'Duelo estratégico para 2 jogadores · 5 rodadas · Placas de Cúpula, Fábricas Sol/Lua e Tábuas de Pontuação.'
          : 'Head-to-head 2-player strategy · 5 rounds · Dome-Plates, Sun/Moon Stacks & Endgame Scoring Tablets.'
      }
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {/* Game Mode */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Modo de Duelo (2 Jogadores)' : 'Duel Mode (2 Players)'}
          </span>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['solo', pt ? 'Solo vs. IA' : 'Solo vs. AI'],
              ['pass_and_play', pt ? 'Passar o Aparelho' : 'Pass & Play'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setMode(val)}
                aria-pressed={mode === val}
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

        {/* Scoring Tablets Preset */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Tábuas de Pontuação Final (3 por partida)' : 'Endgame Scoring Tablets (3 per match)'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([
              [
                'starter',
                pt ? 'Clássicas (1ª Partida)' : 'Starter Set (First Game)',
                pt
                  ? 'Colunas Completas (+7), Linhas Completas (+3) e Borda Real (+1).'
                  : 'Complete Columns (+7), Complete Rows (+3), and Royal Border (+1).',
              ],
              [
                'random',
                pt ? 'Aleatórias (8 Objetivos)' : 'Randomized (8 Tablets)',
                pt
                  ? 'Sorteia 3 entre Diagonais, Cúpulas de Canto, Curingas, Especiais e mais!'
                  : 'Draws 3 from Diagonals, Corner Domes, All Jokers, Special Mastery & more!',
              ],
            ] as const).map(([val, label, desc]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTabletPreset(val)}
                aria-pressed={tabletPreset === val}
                className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                  tabletPreset === val ? 'ring-2 ring-amber-400' : 'opacity-80 hover:opacity-100'
                }`}
                style={{
                  background: tabletPreset === val ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: tabletPreset === val ? 'var(--accent-primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="font-bold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                  {label}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {desc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* AI Difficulty */}
        {mode === 'solo' && (
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Dificuldade da IA' : 'AI Difficulty'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['apprentice', 'artisan', 'master'] as const).map((diff) => {
                const info = DIFFICULTY_LABELS[locale][diff];
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficulty(diff)}
                    aria-pressed={difficulty === diff}
                    className={`py-2 px-2 rounded-xl font-semibold border transition-all cursor-pointer text-xs sm:text-sm ${
                      difficulty === diff ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      background: difficulty === diff ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                      borderColor: difficulty === diff ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {info.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Pass & Play custom names */}
        {mode === 'pass_and_play' && (
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nomes dos Jogadores (opcional)' : 'Player Names (optional)'}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[0, 1].map((idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={18}
                  value={names[idx]}
                  onChange={(e) => {
                    const copy: [string, string] = [...names];
                    copy[idx] = e.target.value;
                    setNames(copy);
                  }}
                  placeholder={pt ? `Artista ${idx + 1}` : `Artist ${idx + 1}`}
                  aria-label={pt ? `Nome do Jogador ${idx + 1}` : `Player ${idx + 1} name`}
                  className="px-3 py-2 rounded-xl border text-xs sm:text-sm"
                  style={{
                    background: 'var(--bg-slot)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={privacyHandoff}
                onChange={(e) => setPrivacyHandoff(e.target.checked)}
                className="rounded accent-amber-400"
              />
              {pt ? 'Tela de transição entre turnos' : 'Show pass-the-device curtain between turns'}
            </label>
          </div>
        )}

        {/* Coach hints toggle */}
        <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
          <input
            type="checkbox"
            checked={coachEnabled}
            onChange={(e) => setCoachEnabled(e.target.checked)}
            className="rounded accent-amber-400"
          />
          {pt ? 'Ativar dicas táticas do Mestre (Coach)' : 'Enable tactical Coach hints'}
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer hover:bg-white/10"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {pt ? 'Cancelar' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-lg cursor-pointer hover:brightness-110"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            🌙 {pt ? 'Iniciar Azul Duelo' : 'Start Azul Duel'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
