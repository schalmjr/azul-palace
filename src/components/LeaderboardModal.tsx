import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { getTodayKey } from '../engine/daily';
import { todayStandings, weekStandings, weekStartKey, type DailyScore } from '../engine/leaderboard';
import { getStandaloneUrl, isEmbeddedFrame } from '../firebase/client';
import {
  createGroup,
  joinGroup,
  leaveGroup,
  subscribeGroupScores,
  type FriendGroup,
} from '../firebase/groups';
import { formatRoomCode } from '../firebase/rooms';
import { useLocale } from '../i18n';
import { ModalDialog } from './ModalDialog';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  /** Null while loading. */
  groups: FriendGroup[] | null;
  unavailable: boolean;
  initialInviteCode: string;
  authNeedsBrowser: boolean;
  playedToday: boolean;
  onSignIn: () => Promise<void>;
  onPlayDaily: () => void;
}

const primaryStyle = { background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' };
const quietStyle = { borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' };
const inputStyle = { background: 'var(--bg-slot)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' };
const inputClass = 'w-full px-3 py-2 rounded-xl border text-sm';

const GroupForms: React.FC<{
  user: User;
  initialInviteCode: string;
  onDone: (code: string) => void;
}> = ({ user, initialInviteCode, onDone }) => {
  const pt = useLocale() === 'pt-BR';
  const firstName = user.displayName?.split(' ')[0] ?? '';
  const [name, setName] = useState(firstName);
  const [groupName, setGroupName] = useState('');
  const [code, setCode] = useState(initialInviteCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError('');
    try {
      onDone(await action());
    } catch (err) {
      const reason = err instanceof Error ? err.message : '';
      setError(
        reason === 'INVALID_CODE'
          ? pt
            ? 'O código tem 6 letras e números.'
            : 'The code has 6 letters and numbers.'
          : reason === 'CANNOT_JOIN'
            ? pt
              ? 'Nenhum grupo com vaga usa esse código. Confira com seu amigo.'
              : 'No group with room uses that code. Check it with your friend.'
            : pt
              ? 'Não foi possível salvar. Verifique a conexão e tente de novo.'
              : 'Could not save that. Check your connection and try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <div role="alert" className="rounded-xl px-3.5 py-2.5 text-xs font-semibold border border-rose-500/50 bg-rose-500/15">
          {error}
        </div>
      )}
      <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
        {pt ? 'Seu nome no placar' : 'Your name on the leaderboard'}
        <input className={`${inputClass} mt-1 font-normal`} style={inputStyle} maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <form
        className="rounded-xl p-3 border space-y-2"
        style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => joinGroup(code, name));
        }}
      >
        <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
          {pt ? 'Código de um amigo' : 'A friend’s code'}
          <input
            className={`${inputClass} mt-1 font-mono uppercase tracking-widest`}
            style={inputStyle}
            maxLength={8}
            placeholder="ABC DEF"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy || code.trim().length < 6} className="w-full py-2 rounded-xl font-bold cursor-pointer disabled:opacity-45" style={primaryStyle}>
          {pt ? 'Entrar no grupo' : 'Join group'}
        </button>
      </form>
      <form
        className="rounded-xl p-3 border space-y-2"
        style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--border-subtle)' }}
        onSubmit={(e) => {
          e.preventDefault();
          const fallback = pt ? 'Meus amigos' : 'My friends';
          void run(() => createGroup(groupName.trim() || fallback, name));
        }}
      >
        <label className="block text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
          {pt ? 'Ou crie um grupo' : 'Or start a group'}
          <input
            className={`${inputClass} mt-1 font-normal`}
            style={inputStyle}
            maxLength={30}
            placeholder={pt ? 'Meus amigos' : 'My friends'}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy} className="w-full py-2 rounded-xl font-bold border cursor-pointer hover:bg-white/10 disabled:opacity-45" style={quietStyle}>
          {pt ? 'Criar grupo' : 'Create group'}
        </button>
      </form>
    </div>
  );
};

const GroupBoard: React.FC<{ group: FriendGroup; uid: string }> = ({ group, uid }) => {
  const pt = useLocale() === 'pt-BR';
  const today = getTodayKey();
  const [scores, setScores] = useState<DailyScore[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [span, setSpan] = useState<'today' | 'week'>('today');
  // Feedback sits on the buttons, because an open dialog covers the app's toasts
  const [invite, setInvite] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [leaving, setLeaving] = useState<'idle' | 'asked' | 'failed'>('idle');

  useEffect(() => {
    setFailed(false);
    return subscribeGroupScores(group.code, weekStartKey(today), setScores, () => setFailed(true));
  }, [group.code, today]);

  const rows = (span === 'today' ? todayStandings : weekStandings)(group.members, scores ?? [], today);

  const copyInvite = async () => {
    const url = new URL(window.location.origin);
    url.searchParams.set('friends', group.code);
    try {
      await navigator.clipboard.writeText(url.toString());
      setInvite('copied');
    } catch {
      setInvite('failed');
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5">
        {(['today', 'week'] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={span === id}
            onClick={() => setSpan(id)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${span === id ? 'ring-2 ring-amber-400' : 'opacity-75'}`}
            style={quietStyle}
          >
            {id === 'today' ? (pt ? 'Hoje' : 'Today') : pt ? 'Últimos 7 dias' : 'Last 7 days'}
          </button>
        ))}
      </div>

      {failed ? (
        <p className="text-center py-4" style={{ color: 'var(--text-muted)' }}>
          {pt ? 'Não foi possível carregar o placar agora.' : 'Could not load the scores right now.'}
        </p>
      ) : (
        <ol className="space-y-1.5" aria-busy={scores === null}>
          {rows.map((row) => (
            <li
              key={row.uid}
              className="rounded-xl px-3 py-2.5 border flex items-center gap-3"
              style={{
                background: 'var(--bg-surface-alt)',
                borderColor: row.uid === uid ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="w-6 text-center font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {row.rank ?? '–'}
              </span>
              <span className="flex-1 min-w-0 truncate font-semibold">
                {group.names[row.uid]}
                {row.uid === uid && <span style={{ color: 'var(--text-muted)' }}> ({pt ? 'você' : 'you'})</span>}
              </span>
              {row.rank === null ? (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {scores === null ? '…' : pt ? 'Ainda não jogou' : 'Not played yet'}
                </span>
              ) : (
                <span className="text-right">
                  {span === 'week' && (
                    <span className="text-xs mr-2" style={{ color: 'var(--text-muted)' }}>
                      {row.daysPlayed} {row.daysPlayed === 1 ? (pt ? 'dia' : 'day') : pt ? 'dias' : 'days'}
                    </span>
                  )}
                  {row.won && <span title={pt ? 'Venceu a IA' : 'Beat the AI'}>👑 </span>}
                  <strong className="font-display text-base tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {row.points}
                  </strong>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}

      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        {pt
          ? 'Vale a primeira partida que você terminar no dia. Todos recebem os mesmos azulejos.'
          : 'Your first finished match of the day counts. Everyone gets the same tiles.'}
      </p>

      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button type="button" onClick={() => void copyInvite()} className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer hover:bg-white/10" style={quietStyle}>
          {invite === 'copied'
            ? `✓ ${pt ? 'Link copiado' : 'Link copied'}`
            : invite === 'failed'
              ? pt
                ? 'Envie este código'
                : 'Share this code'
              : `🔗 ${pt ? 'Convidar' : 'Invite'}`}{' '}
          · <span className="font-mono">{formatRoomCode(group.code)}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (leaving === 'asked') leaveGroup(group.code).catch(() => setLeaving('failed'));
            else setLeaving('asked');
          }}
          onBlur={() => setLeaving('idle')}
          className="px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer hover:bg-white/10"
          style={{ color: leaving === 'idle' ? 'var(--text-muted)' : '#fb7185' }}
        >
          {leaving === 'asked'
            ? pt
              ? 'Toque de novo para sair'
              : 'Tap again to leave'
            : leaving === 'failed'
              ? pt
                ? 'Não deu certo. Tentar de novo?'
                : 'That did not work. Try again?'
              : pt
                ? 'Sair do grupo'
                : 'Leave group'}
        </button>
      </div>
    </div>
  );
};

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  onClose,
  user,
  groups,
  unavailable,
  initialInviteCode,
  authNeedsBrowser,
  playedToday,
  onSignIn,
  onPlayDaily,
}) => {
  const pt = useLocale() === 'pt-BR';
  const [chosenCode, setChosenCode] = useState('');
  const [adding, setAdding] = useState(Boolean(initialInviteCode));

  const group = groups?.find((g) => g.code === chosenCode) ?? groups?.[0];
  // An invite to a group the player is already in needs no form
  const invitedAlready = Boolean(groups?.some((g) => g.code === initialInviteCode));
  const showForms = !group || (adding && !(invitedAlready && chosenCode === ''));

  let body: React.ReactNode;
  if (!user) {
    body = (
      <div className="space-y-4 text-center py-4">
        <p style={{ color: 'var(--text-secondary)' }}>
          {pt
            ? 'Entre com sua conta Google para comparar o Desafio Diário com seus amigos.'
            : 'Sign in with Google to compare Daily Challenge scores with your friends.'}
        </p>
        <button type="button" onClick={() => void onSignIn()} className="px-5 py-2.5 rounded-xl font-bold shadow-lg cursor-pointer" style={primaryStyle}>
          {pt ? 'Entrar com Google' : 'Sign in with Google'}
        </button>
        {(authNeedsBrowser || isEmbeddedFrame()) && (
          <div>
            <a href={getStandaloneUrl()} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline" style={{ color: 'var(--accent-secondary)' }}>
              ↗ {pt ? 'Abrir no navegador para entrar' : 'Open in Browser to Sign In'}
            </a>
          </div>
        )}
      </div>
    );
  } else if (unavailable || !groups) {
    body = (
      <p className="text-center py-6" style={{ color: 'var(--text-muted)' }}>
        {unavailable
          ? pt
            ? 'O placar não está disponível agora. Tente mais tarde.'
            : 'The leaderboard is not available right now. Try again later.'
          : pt
            ? 'Carregando…'
            : 'Loading…'}
      </p>
    );
  } else {
    body = (
      <div className="space-y-3">
        {groups.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button
                key={g.code}
                type="button"
                aria-pressed={!showForms && g.code === group?.code}
                onClick={() => {
                  setChosenCode(g.code);
                  setAdding(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  !showForms && g.code === group?.code ? 'ring-1 ring-amber-400' : 'opacity-75'
                }`}
                style={quietStyle}
              >
                {g.name}
              </button>
            ))}
            <button
              type="button"
              aria-label={pt ? 'Outro grupo' : 'Another group'}
              aria-pressed={showForms}
              onClick={() => {
                setAdding(true);
                setChosenCode(group?.code ?? '');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${showForms ? 'ring-1 ring-amber-400' : 'opacity-75'}`}
              style={quietStyle}
            >
              +
            </button>
          </div>
        )}
        {!playedToday && !showForms && (
          <button type="button" onClick={onPlayDaily} className="w-full py-2.5 rounded-xl font-bold cursor-pointer" style={primaryStyle}>
            {pt ? 'Jogar o desafio de hoje' : 'Play today’s challenge'}
          </button>
        )}
        {showForms ? (
          <GroupForms
            user={user}
            initialInviteCode={invitedAlready ? '' : initialInviteCode}
            onDone={(code) => {
              setChosenCode(code);
              setAdding(false);
            }}
          />
        ) : (
          group && <GroupBoard key={group.code} group={group} uid={user.uid} />
        )}
      </div>
    );
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={pt ? 'Placar dos Amigos' : 'Friends Leaderboard'}
      subtitle={pt ? 'Desafio Diário' : 'Daily Challenge'}
      maxWidthClass="max-w-md"
    >
      <div className="text-sm">{body}</div>
    </ModalDialog>
  );
};
