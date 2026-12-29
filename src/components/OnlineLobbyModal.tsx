import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import type { ExpansionKey, WallVariant } from '../types/game';
import {
  createOnlineRoom,
  formatRoomCode,
  isRoomMyTurn,
  joinOnlineRoom,
  startOnlineRoom,
  type OnlineRoom,
} from '../firebase/rooms';
import { getStandaloneUrl, isEmbeddedFrame } from '../firebase/client';
import { WALL_VARIANTS } from '../engine/boards';
import { EXPANSION_KEYS } from '../engine/constants';
import { EXPANSION_LABELS, useLocale, WALL_LABELS } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface OnlineLobbyModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  myRooms: OnlineRoom[];
  activeRoom: OnlineRoom | null;
  initialInviteCode?: string;
  authNeedsBrowser: boolean;
  onSignIn: () => Promise<void>;
  onSelectRoom: (code: string) => void;
  onNotify: (msg: string) => void;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  open,
  onClose,
  user,
  myRooms,
  activeRoom,
  initialInviteCode = '',
  authNeedsBrowser,
  onSignIn,
  onSelectRoom,
  onNotify,
}) => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const [displayName, setDisplayName] = useState(() => user?.displayName?.split(' ')[0] || '');
  const [joinCode, setJoinCode] = useState(initialInviteCode);
  const [variant, setVariant] = useState<WallVariant>('standard');
  const [selectedExpansions, setSelectedExpansions] = useState<ExpansionKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleExpansion = (key: ExpansionKey) => {
    setSelectedExpansions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const effectiveName = displayName.trim() || user?.displayName?.split(' ')[0] || (pt ? 'Artesão' : 'Artisan');

  const handleCreate = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const room = await createOnlineRoom(effectiveName, variant, selectedExpansions);
      onSelectRoom(room.code);
      onNotify(pt ? `Mesa ${formatRoomCode(room.code)} criada!` : `Table ${formatRoomCode(room.code)} opened!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const room = await joinOnlineRoom(joinCode, effectiveName);
      onSelectRoom(room.code);
      setJoinCode('');
      if (room.status === 'playing') onClose();
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      const map: Record<string, string> = {
        INVALID_CODE: pt ? 'Código deve ter 6 letras/números.' : 'Invite code must be 6 valid characters.',
        NOT_FOUND: pt ? 'Mesa não encontrada.' : 'Table not found.',
        ALREADY_STARTED: pt ? 'Esta partida já começou.' : 'That table has already started.',
        ROOM_FULL: pt ? 'Esta mesa já tem 4 jogadores.' : 'That table is already full (4 players).',
      };
      setErrorMsg(map[code] ?? code);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async (code: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('table', code);
    try {
      await navigator.clipboard.writeText(url.toString());
      onNotify(pt ? 'Link de convite copiado!' : 'Invite link copied!');
    } catch {
      onNotify(`${pt ? 'Código:' : 'Code:'} ${formatRoomCode(code)}`);
    }
  };

  const handleStartTable = async (code: string) => {
    setErrorMsg('');
    setBusy(true);
    try {
      await startOnlineRoom(code);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(
        msg === 'NEED_2_PLAYERS'
          ? pt
            ? 'É preciso pelo menos 2 jogadores para começar.'
            : 'Need at least 2 players seated to start.'
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Mesas Online (2–4 Jogadores)' : 'Online Tables (2–4 Players)'}
      subtitle={
        pt
          ? 'Jogue com amigos, cada um no seu computador, iPad ou celular.'
          : 'Play together with friends, each on their own computer, iPad, or phone.'
      }
      maxWidthClass="max-w-xl"
    >
      {!user ? (
        <div className="space-y-4 text-center py-4">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {pt
              ? 'Entre com sua conta Google para criar ou entrar em uma mesa online.'
              : 'Sign in with Google to open a table or join a friend’s invite code.'}
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="px-5 py-2.5 rounded-xl font-bold text-sm shadow-lg cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Entrar com Google' : 'Sign in with Google'}
          </button>
          {(authNeedsBrowser || isEmbeddedFrame()) && (
            <div>
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold underline"
                style={{ color: 'var(--accent-secondary)' }}
              >
                ↗ {pt ? 'Abrir no navegador para entrar' : 'Open in Browser to Sign In'}
              </a>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-xs font-semibold border border-rose-500/50 bg-rose-500/15 text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Active Lobby Card (if waiting to start) */}
          {activeRoom && activeRoom.status === 'lobby' && (
            <div
              className="rounded-2xl p-4 border space-y-3"
              style={{ background: 'rgba(37,99,235,0.14)', borderColor: 'var(--border-strong)' }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    {pt ? 'Sala de Espera' : 'Waiting Lobby'}
                  </span>
                  <div className="text-2xl font-mono font-bold tracking-widest mt-0.5">
                    {formatRoomCode(activeRoom.code)}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    <span>{WALL_LABELS[locale][activeRoom.variant].name}</span>
                    {activeRoom.expansions?.map((key) => (
                      <span
                        key={key}
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                        style={{ background: 'rgba(234, 179, 8, 0.18)', color: 'var(--accent-primary)' }}
                      >
                        {EXPANSION_LABELS[locale][key].icon} {EXPANSION_LABELS[locale][key].short}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite(activeRoom.code)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer hover:bg-white/10"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  🔗 {pt ? 'Copiar Link de Convite' : 'Copy Invite Link'}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {activeRoom.names.map((n, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full text-xs font-semibold"
                    style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  >
                    {idx === 0 ? '👑 ' : '✦ '}
                    {n}
                  </span>
                ))}
              </div>

              {activeRoom.hostId === user.uid ? (
                <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {activeRoom.owners.length < 2
                      ? pt
                        ? 'Aguardando pelo menos 1 amigo entrar…'
                        : 'Waiting for at least 1 friend to join…'
                      : pt
                        ? `${activeRoom.owners.length} jogadores prontos!`
                        : `${activeRoom.owners.length} players ready!`}
                  </span>
                  <button
                    type="button"
                    disabled={busy || activeRoom.owners.length < 2}
                    onClick={() => void handleStartTable(activeRoom.code)}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40"
                    style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                  >
                    {pt ? 'Iniciar Partida Online →' : 'Start Online Match →'}
                  </button>
                </div>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {pt
                    ? 'Aguardando o anfitrião iniciar a partida…'
                    : 'Waiting for the host to start the match…'}
                </p>
              )}
            </div>
          )}

          {/* Display Name */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
              {pt ? 'Seu Nome na Mesa' : 'Your Table Name'}
            </label>
            <input
              type="text"
              maxLength={20}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={user.displayName?.split(' ')[0] || 'Artisan'}
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          {/* Open New Table OR Join Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="rounded-xl p-3.5 border space-y-2.5"
              style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                {pt ? 'Abrir Nova Mesa' : 'Open a New Table'}
              </h2>
              <select
                value={variant}
                onChange={(e) => setVariant(e.target.value as WallVariant)}
                className="w-full px-2.5 py-2 rounded-lg border text-xs"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                {WALL_VARIANTS.map((v) => (
                  <option key={v} value={v}>
                    {WALL_LABELS[locale][v].name}
                  </option>
                ))}
              </select>
              <fieldset className="space-y-1">
                <legend className="text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  {pt ? 'Expansões (Opcional)' : 'Expansions (Optional)'}
                </legend>
                {EXPANSION_KEYS.map((key) => {
                  const checked = selectedExpansions.includes(key);
                  const meta = EXPANSION_LABELS[locale][key];
                  return (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs cursor-pointer select-none min-h-8 px-1.5 rounded-lg hover:bg-white/5"
                      style={{ color: checked ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExpansion(key)}
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span>
                        {meta.icon} {meta.name}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreate()}
                className="w-full py-2 rounded-xl font-bold text-xs sm:text-sm cursor-pointer"
                style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
              >
                {pt ? 'Criar Mesa' : 'Create Table'}
              </button>
            </div>

            <form
              onSubmit={(e) => void handleJoin(e)}
              className="rounded-xl p-3.5 border space-y-2.5"
              style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
            >
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                {pt ? 'Entrar com Código' : 'Join with Code'}
              </h2>
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABC DEF"
                className="w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase tracking-widest"
                style={{ background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button
                type="submit"
                disabled={busy || joinCode.trim().length < 6}
                className="w-full py-2 rounded-xl font-bold text-xs sm:text-sm border cursor-pointer disabled:opacity-45 hover:bg-white/10"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                {pt ? 'Entrar na Mesa' : 'Join Table'}
              </button>
            </form>
          </div>

          {/* Active Tables List */}
          {myRooms.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {pt ? 'Suas Mesas Online' : 'Your Online Tables'}
              </h2>
              <div className="space-y-1.5">
                {myRooms.slice(0, 8).map((r) => {
                  const myTurn = isRoomMyTurn(r, user.uid);
                  return (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => {
                        onSelectRoom(r.code);
                        if (r.status !== 'lobby') onClose();
                      }}
                      className="w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 hover:bg-white/5 cursor-pointer"
                      style={{
                        background: 'var(--bg-surface-alt)',
                        borderColor: myTurn ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs">{formatRoomCode(r.code)}</span>
                          <span className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                            {r.names.join(', ')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          <span>
                            {r.status === 'lobby'
                              ? pt
                                ? 'Aguardando início'
                                : 'In lobby'
                              : r.status === 'over'
                                ? pt
                                  ? 'Finalizada'
                                  : 'Finished'
                                : `${pt ? 'Rodada' : 'Round'} ${r.round}`}
                          </span>
                          {r.expansions?.map((key) => (
                            <span
                              key={key}
                              title={EXPANSION_LABELS[locale][key].name}
                              className="text-[10px] font-bold px-1.5 py-0.2 rounded-full"
                              style={{ background: 'rgba(234, 179, 8, 0.16)', color: 'var(--accent-primary)' }}
                            >
                              {EXPANSION_LABELS[locale][key].icon}
                            </span>
                          ))}
                        </div>
                      </div>
                      {myTurn && (
                        <span
                          className="text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0"
                          style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                        >
                          {pt ? 'Sua vez!' : 'Your turn!'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
};
