import React from 'react';
import { setLocale, useLocale } from '../i18n';
import { THEMES, type ThemeId } from '../theme';
import { TILE_STYLES } from '../tileStyles';
import { updatePreferences, usePreferences, type MotionSpeed, type PhoneView } from '../preferences';
import { useIsLandscapePhone, useIsPhone } from '../phoneLayout';
import { soundFx } from '../engine/sound';
import { AzulejoTile } from './AzulejoTile';
import { ModalDialog } from './ModalDialog';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
  soundEnabled: boolean;
  onToggleSound: (next: boolean) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  theme,
  onChangeTheme,
  soundEnabled,
  onToggleSound,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const prefs = usePreferences();
  const isLandscapePhone = useIsLandscapePhone();
  const isPhone = useIsPhone() || isLandscapePhone;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Configurações e Temas' : 'Settings & Themes'}
      subtitle={pt ? 'Personalize idioma, estilo dos azulejos, som, animação e paleta.' : 'Customize language, tile set, audio, motion, and palace palette.'}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5 text-sm">
        {/* Language */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Idioma / Language' : 'Language / Idioma'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {([
              ['en', 'English'],
              ['pt-BR', 'Português (Brasil)'],
            ] as const).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLocale(code)}
                className={`py-2 px-3 rounded-xl font-semibold border cursor-pointer ${
                  locale === code ? 'ring-2 ring-amber-400' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  background: locale === code ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: locale === code ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tile Styles */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Tipo de Azulejo' : 'Tile Style'}
          </span>
          <div className="space-y-1.5">
            {TILE_STYLES.map((ts) => {
              const active = ts.id === prefs.tileStyle;
              return (
                <button
                  key={ts.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    updatePreferences({ tileStyle: ts.id });
                    soundFx.playTileSelect();
                  }}
                  className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active ? 'ring-2 ring-amber-400' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    background: active ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {pt ? ts.namePt : ts.nameEn}
                    </span>
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {(['blue', 'yellow', 'red', 'black', 'teal', 'joker'] as const).map((c) => (
                        <AzulejoTile key={c} color={c} size="xs" tileStyle={ts.id} />
                      ))}
                    </span>
                  </div>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {pt ? ts.descPt : ts.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Themes */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Tema Visual' : 'Palace Theme'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {THEMES.map((t) => {
              const active = t.id === theme;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active ? 'ring-2 ring-amber-400' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{
                    background: active ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {pt ? t.namePt : t.nameEn}
                    </span>
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {t.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ background: hex }}
                        />
                      ))}
                    </span>
                  </div>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {pt ? t.descPt : t.descEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Audio */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Áudio Cerâmico' : 'Tabletop Audio'}
            </label>
            <button
              type="button"
              onClick={() => onToggleSound(!soundEnabled)}
              className="text-xs font-semibold px-3 py-1 rounded-lg border cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                background: soundEnabled ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                color: 'var(--text-primary)',
              }}
            >
              {soundEnabled ? (pt ? '🔊 Ligado' : '🔊 On') : pt ? '🔇 Mudo' : '🔇 Muted'}
            </button>
          </div>

          <div className="space-y-2">
            <label className="flex items-center justify-between gap-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>{pt ? 'Efeitos dos Azulejos' : 'Tile Effects'}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={prefs.fxVolume}
                disabled={!soundEnabled}
                onChange={(e) => {
                  updatePreferences({ fxVolume: Number(e.target.value) });
                  soundFx.playTileSelect();
                }}
                className="w-40 accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>{pt ? 'Música Acústica Ibérica' : 'Iberian Acoustic Music'}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={prefs.musicVolume}
                disabled={!soundEnabled}
                onChange={(e) => updatePreferences({ musicVolume: Number(e.target.value) })}
                className="w-40 accent-amber-500"
              />
            </label>
          </div>
        </div>

        {/* Phone vs Desktop Board Layout */}
        {isPhone ? (
          <div className="space-y-2.5">
            <span className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Tela do Celular' : 'Phone Screen'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['both', pt ? 'Os dois tabuleiros' : 'Both boards'],
                ['mine', pt ? 'Só o meu' : 'My board'],
                ['scroll', pt ? 'Azulejos maiores' : 'Larger tiles'],
              ] as [PhoneView, string][]).map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={prefs.phoneView === view}
                  onClick={() => updatePreferences({ phoneView: view })}
                  className={`py-1.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                    prefs.phoneView === view ? 'ring-2 ring-amber-400' : 'opacity-75'
                  }`}
                  style={{
                    background: prefs.phoneView === view ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                    borderColor: prefs.phoneView === view ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {
                {
                  both: pt
                    ? 'Seu tabuleiro e o de um adversário, inteiros na mesma tela.'
                    : "Your board and an opponent's, both whole on one screen.",
                  mine: pt
                    ? 'Seu tabuleiro inteiro. Toque em um jogador para ver o dele.'
                    : 'Your whole board. Tap a player to see theirs.',
                  scroll: pt ? 'Pode ser preciso rolar a tela.' : 'You may need to scroll.',
                }[prefs.phoneView]
              }
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Mesa no Computador' : 'Desktop Tabletop'}
            </span>
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={prefs.showDesktopOpponents}
                onChange={(e) => updatePreferences({ showDesktopOpponents: e.target.checked })}
                className="w-4 h-4 accent-amber-500"
              />
              <span className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                {pt
                  ? 'Mostrar os tabuleiros dos outros jogadores ao vivo na tela'
                  : 'Show other players’ boards live on the tabletop'}
              </span>
            </label>
          </div>
        )}

        {/* Motion & Accessibility */}
        <div className="space-y-2.5">
          <label className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Animações e Acessibilidade' : 'Motion & Accessibility'}
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['normal', pt ? 'Normal' : 'Normal'],
              ['fast', pt ? 'Rápido' : 'Fast'],
              ['off', pt ? 'Desligado' : 'Reduced'],
            ] as [MotionSpeed, string][]).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => updatePreferences({ motion: m })}
                className={`py-1.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  prefs.motion === m ? 'ring-2 ring-amber-400' : 'opacity-75'
                }`}
                style={{
                  background: prefs.motion === m ? 'var(--bg-surface-alt)' : 'var(--bg-slot)',
                  borderColor: prefs.motion === m ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={prefs.showPatternSymbols}
              onChange={(e) => updatePreferences({ showPatternSymbols: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              {pt
                ? 'Mostrar padrões geométricos nos azulejos (ajuda para daltonismo)'
                : 'Show geometric azulejo patterns on tiles (colorblind-friendly)'}
            </span>
          </label>
        </div>
      </div>
    </ModalDialog>
  );
};
