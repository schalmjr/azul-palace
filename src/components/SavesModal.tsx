import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { GameState } from '../types/game';
import type { ReplayLog } from '../engine/replay';
import {
  createSaveId,
  decodeSaveCode,
  deleteSaveSlot,
  encodeSaveCode,
  listSaveSlots,
  upsertSaveSlot,
  type SavedBundle,
  type SaveSlot,
} from '../engine/storage';
import {
  deleteCloudSave,
  parseCloudGame,
  uploadCloudSave,
  type CloudSaveDoc,
} from '../firebase/sync';
import { getStandaloneUrl, isEmbeddedFrame } from '../firebase/client';
import { useLocale } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface SavesModalProps {
  open: boolean;
  onClose: () => void;
  currentBundle: SavedBundle | null;
  user: User | null;
  cloudSaves: CloudSaveDoc[];
  authNeedsBrowser: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  /** Saves from another device or a code hold only the board, so they come without a replay. */
  onLoadGame: (state: GameState, replay?: ReplayLog) => void;
  onNotify: (msg: string) => void;
}

export const SavesModal: React.FC<SavesModalProps> = ({
  open,
  onClose,
  currentBundle,
  user,
  cloudSaves,
  authNeedsBrowser,
  onSignIn,
  onSignOut,
  onLoadGame,
  onNotify,
}) => {
  const pt = useLocale() === 'pt-BR';
  const currentState = currentBundle?.state ?? null;
  const [slots, setSlots] = useState<SaveSlot[]>(() => listSaveSlots());
  const [slotName, setSlotName] = useState('');
  const [importText, setImportText] = useState('');
  const [busy, setBusy] = useState(false);

  // Slots can also be written from outside this modal
  useEffect(() => {
    if (open) setSlots(listSaveSlots());
  }, [open]);

  const handleSaveSlot = async () => {
    if (!currentState) return;
    const id = createSaveId();
    const label =
      slotName.trim() ||
      `${pt ? 'Rodada' : 'Round'} ${currentState.round} · ${currentState.players.map((p) => p.name).join(', ')}`;
    const next = upsertSaveSlot({
      id,
      name: label.slice(0, 60),
      kind: 'manual',
      savedAt: Date.now(),
      bundle: { state: currentState, history: [], replay: currentBundle?.replay },
    });
    setSlots(next);
    setSlotName('');

    if (user) {
      setBusy(true);
      try {
        await uploadCloudSave('slot', id, label, currentState);
        onNotify(pt ? 'Salvo neste aparelho e na nuvem!' : 'Saved locally and synced to cloud!');
      } catch {
        onNotify(pt ? 'Salvo neste aparelho.' : 'Saved locally.');
      } finally {
        setBusy(false);
      }
    } else {
      onNotify(pt ? 'Partida salva neste aparelho!' : 'Match saved to this device!');
    }
  };

  const handleCopyCode = async () => {
    if (!currentState) return;
    try {
      await navigator.clipboard.writeText(encodeSaveCode(currentState));
      onNotify(pt ? 'Código de salvamento copiado!' : 'Save code copied to clipboard!');
    } catch {
      onNotify(pt ? 'Não foi possível copiar automaticamente.' : 'Could not access clipboard.');
    }
  };

  const handleImportCode = () => {
    const parsed = decodeSaveCode(importText);
    if (!parsed) {
      onNotify(pt ? 'Código inválido.' : 'Invalid save code.');
      return;
    }
    setImportText('');
    onLoadGame(parsed);
    onClose();
  };

  const showOpenBrowser = authNeedsBrowser || isEmbeddedFrame();

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Jogos Salvos e Sincronização' : 'Saved Games & Cloud Sync'}
      subtitle={
        pt
          ? 'Continue a mesma partida no computador, iPad ou celular.'
          : 'Continue the same match across computer, iPad, and phone.'
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5 text-sm">
        {/* Google Cloud Sync Section */}
        <section
          className="rounded-xl p-3.5 border space-y-2.5"
          style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                {pt ? 'Sincronização entre Aparelhos' : 'Cross-Device Sync'}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {user
                  ? `${pt ? 'Conectado como' : 'Signed in as'} ${user.displayName || user.email}`
                  : pt
                    ? 'Entre com o Google para sincronizar partidas e recordes automaticamente.'
                    : 'Sign in with Google to automatically sync saves and records across devices.'}
              </p>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer hover:bg-white/10"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                {pt ? 'Sair' : 'Sign Out'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="text-xs font-bold px-3.5 py-2 rounded-xl cursor-pointer shadow"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                {pt ? 'Entrar com Google' : 'Sign in with Google'}
              </button>
            )}
          </div>

          {!user && showOpenBrowser && (
            <div className="pt-1">
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold underline"
                style={{ color: 'var(--accent-secondary)' }}
              >
                ↗ {pt ? 'Abrir no navegador para entrar' : 'Open in Browser to Sign In'}
              </a>
            </div>
          )}

          {user && cloudSaves.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Na sua conta Google' : 'Synced to your account'}
              </div>
              {cloudSaves.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 border text-xs"
                  style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {item.name}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {pt ? 'Rodada' : 'Round'} {item.round} · {new Date(item.updatedAt).toLocaleString(pt ? 'pt-BR' : 'en-US')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseCloudGame(item);
                        if (parsed) {
                          onLoadGame(parsed);
                          onClose();
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      {pt ? 'Abrir' : 'Load'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCloudSave(item.id)}
                      aria-label="Delete cloud save"
                      className="px-2 py-1 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Save Current Match */}
        {currentState && (
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Salvar Partida Atual' : 'Save Current Match'}
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={50}
                value={slotName}
                onChange={(e) => setSlotName(e.target.value)}
                placeholder={pt ? 'Nome do salvamento (opcional)' : 'Save slot name (optional)'}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSlot()}
                className="px-4 py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer shrink-0"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                {pt ? 'Salvar' : 'Save'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="text-xs font-semibold underline cursor-pointer"
              style={{ color: 'var(--accent-secondary)' }}
            >
              📋 {pt ? 'Copiar código offline desta partida' : 'Copy portable offline save code'}
            </button>
          </section>
        )}

        {/* Local Save Slots */}
        <section className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Salvos neste Aparelho' : 'Saved on This Device'}
          </h2>
          {slots.length === 0 ? (
            <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Nenhum salvamento manual ainda.' : 'No manual save slots yet.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {slots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 border text-xs"
                  style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {slot.name}
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {new Date(slot.savedAt).toLocaleString(pt ? 'pt-BR' : 'en-US')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadGame(slot.bundle.state, slot.bundle.replay);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                      style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                    >
                      {pt ? 'Abrir' : 'Load'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlots(deleteSaveSlot(slot.id))}
                      aria-label="Delete slot"
                      className="px-2 py-1 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Import Offline Code */}
        <section className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {pt ? 'Importar Código de Salvamento' : 'Import Save Code'}
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="AZUL1:..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs font-mono"
              style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              onClick={handleImportCode}
              disabled={!importText.trim()}
              className="px-3.5 py-2 rounded-xl font-semibold text-xs border cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              {pt ? 'Importar' : 'Import'}
            </button>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
};
