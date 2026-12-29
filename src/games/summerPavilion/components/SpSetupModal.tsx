import React, { useState } from 'react';
import type { AIDifficulty } from '../../../types/game';
import { DIFFICULTY_LABELS, useLocale } from '../../../i18n';
import { ModalDialog } from '../../../components/ModalDialog';
import type { SpBoardSide, SpGameMode, SpNewGameOptions } from '../types';

interface SpSetupModalProps {
  open: boolean;
  onClose: () => void;
  onStart: (options: SpNewGameOptions) => void;
}

export const SpSetupModal: React.FC<SpSetupModalProps> = ({ open, onClose, onStart }) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [mode, setMode] = useState<SpGameMode>('solo');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(2);
  const [difficulty, setDifficulty] = useState<AIDifficulty>('artisan');
  const [boardSide, setBoardSide] = useState<SpBoardSide>('colored');
  const [privacyHandoff, setPrivacyHandoff] = useState(false);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [names, setNames] = useState<string[]>(['', '', '', '']);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({
      mode,
      boardSide,
      playerCount,
      aiDifficulty: difficulty,
      privacyHandoff,
      coachEnabled,
      playerNames: mode === 'pass_and_play' ? names.slice(0, playerCount) : undefined,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Nova Partida — Pavilhão de Verão' : 'New Summer Pavilion Match'}
      subtitle={
        pt
          ? '6 rodadas com curingas rotativos, estrelas de 6 pontas e bônus de suprimento.'
          : '6 rounds of rotating wilds, six-pointed stars, and bonus tile chains.'
      }
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {/* Game Mode */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Modo de Jogo' : 'Game Mode'}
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

        {/* Players */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Jogadores (Fábricas)' : 'Players (Factories)'}
          </span>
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
                aria-pressed={playerCount === cnt}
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

        {/* Board Side */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Lado do Tabuleiro' : 'Board Side'}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([
              [
                'colored',
                pt ? 'Estrelas Coloridas (Lado A)' : 'Colored Stars (A-Side)',
                pt ? '6 estrelas de cor fixa + 1 central multicolorida.' : '6 fixed-color stars + 1 center multicolor star.',
              ],
              [
                'monochrome',
                pt ? 'Estrelas Monocromáticas (Lado B)' : 'Monochrome Stars (B-Side)',
                pt
                  ? 'Escolha livre de cor por estrela e números variados.'
                  : 'Choose each star’s color freely with remixed numbers.',
              ],
            ] as const).map(([side, label, desc]) => (
              <button
                key={side}
                type="button"
                onClick={() => setBoardSide(side)}
                aria-pressed={boardSide === side}
                className={`p-3 rounded-xl text-left border transition-all cursor-pointer ${
                  boardSide === side ? 'ring-2 ring-amber-400' : 'opacity-80 hover:opacity-100'
                }`}
                style={{
                  background: boardSide === side ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: boardSide === side ? 'var(--accent-primary)' : 'var(--border-subtle)',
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
              {Array.from({ length: playerCount }).map((_, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={18}
                  value={names[idx]}
                  onChange={(e) => {
                    const copy = [...names];
                    copy[idx] = e.target.value;
                    setNames(copy);
                  }}
                  placeholder={pt ? `Jogador ${idx + 1}` : `Player ${idx + 1}`}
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
            ✦ {pt ? 'Iniciar Pavilhão de Verão' : 'Start Summer Pavilion'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
