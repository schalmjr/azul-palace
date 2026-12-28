import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { ExpansionKey, GameState, PlayerCount, WallVariant } from '../types/game';
import { EXPANSION_KEYS, keysToExpansions } from '../engine/constants';
import { createNewGame } from '../engine/gameReducer';
import { isValidGameState } from '../engine/storage';
import { isLegalTransition } from '../engine/verify';
import { auth, db, handleFirestoreError, OperationType } from './client';

export interface OnlineRoom {
  code: string;
  status: 'lobby' | 'playing' | 'pending_over' | 'over';
  hostId: string;
  variant: WallVariant;
  /** Optional official expansion keys enabled for this table (omitted when none). */
  expansions?: ExpansionKey[];
  owners: string[];
  names: string[];
  seats: string[];
  members: string[];
  turn: number;
  round: number;
  moves: number;
  pendingOverBy: string;
  pendingStateJson: string;
  stateJson: string;
  serverCreatedAt: Timestamp | unknown;
  serverUpdatedAt: Timestamp | unknown;
}

export const AWAY_TIMEOUT_MS = 3 * 60_000; // 3 minutes enforced by Firestore server clock
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LEN = 6;

export function timestampToMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function isPermissionDenied(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
}

export function generateRoomCode(): string {
  const bytes = new Uint32Array(CODE_LEN);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
}

export function normalizeRoomCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length !== CODE_LEN) return null;
  for (const ch of cleaned) {
    if (!CODE_CHARS.includes(ch)) return null;
  }
  return cleaned;
}

export function formatRoomCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

export function cleanPlayerName(raw: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim().slice(0, 20);
  return trimmed || 'Artisan';
}

/** Shows the proposed final state while pending confirmation, or the committed board state otherwise. */
export function parseRoomState(room: OnlineRoom): GameState | null {
  const raw = room.status === 'pending_over' && room.pendingStateJson ? room.pendingStateJson : room.stateJson;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isRoomMyTurn(room: OnlineRoom, uid: string): boolean {
  return room.status === 'playing' && room.seats[room.turn] === uid;
}

export function canStandInForTurn(room: OnlineRoom, uid: string, now = Date.now()): boolean {
  if (room.status !== 'playing') return false;
  if (!room.members.includes(uid)) return false;
  if (room.seats[room.turn] === uid) return false;
  const lastMs = timestampToMillis(room.serverUpdatedAt);
  if (lastMs <= 0) return false;
  return now - lastMs >= AWAY_TIMEOUT_MS;
}

export function canConfirmMatchEnd(room: OnlineRoom, uid: string): boolean {
  return (
    room.status === 'pending_over' &&
    room.owners.includes(uid) &&
    room.pendingOverBy !== '' &&
    room.pendingOverBy !== uid
  );
}

/**
 * The proposer may finalize a match end alone once everyone else has had the away window to answer.
 * Mirrors validFinalizeUnansweredEnd in firestore.rules.
 */
export function canFinalizeUnansweredEnd(room: OnlineRoom, uid: string, now = Date.now()): boolean {
  if (room.status !== 'pending_over' || room.pendingOverBy !== uid) return false;
  const lastMs = timestampToMillis(room.serverUpdatedAt);
  return lastMs > 0 && now - lastMs >= AWAY_TIMEOUT_MS;
}

/**
 * True when the proposed ending is exactly what the engine produces from the last agreed board.
 * Disputing such an ending can only lead back to the same recap, so the UI does not offer it.
 */
export function isProposedEndVerified(room: OnlineRoom): boolean {
  if (room.status !== 'pending_over') return false;
  try {
    const agreed: unknown = JSON.parse(room.stateJson);
    const proposed: unknown = JSON.parse(room.pendingStateJson);
    return (
      isValidGameState(agreed) &&
      isValidGameState(proposed) &&
      proposed.phase === 'game_over' &&
      isLegalTransition(agreed, proposed)
    );
  } catch {
    return false;
  }
}

export async function createOnlineRoom(
  displayName: string,
  variant: WallVariant,
  expansions?: readonly ExpansionKey[]
): Promise<OnlineRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in to open an online table.');

  const name = cleanPlayerName(displayName);
  const cleanExpansions = expansions
    ? EXPANSION_KEYS.filter((k) => expansions.includes(k))
    : [];

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const ref = doc(db, 'rooms', code);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) continue;
    } catch (err) {
      if (isPermissionDenied(err)) continue;
      handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
    }

    try {
      const room: OnlineRoom = {
        code,
        status: 'lobby',
        hostId: user.uid,
        variant,
        ...(cleanExpansions.length > 0 && { expansions: cleanExpansions }),
        owners: [user.uid],
        names: [name],
        seats: [user.uid],
        members: [user.uid],
        turn: 0,
        round: 0,
        moves: 0,
        pendingOverBy: '',
        pendingStateJson: '',
        stateJson: '',
        serverCreatedAt: serverTimestamp(),
        serverUpdatedAt: serverTimestamp(),
      };
      await setDoc(ref, room);
      return room;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${code}`);
    }
  }
  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinOnlineRoom(codeInput: string, displayName: string): Promise<OnlineRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in to join an online table.');

  const code = normalizeRoomCode(codeInput);
  if (!code) throw new Error('INVALID_CODE');

  const name = cleanPlayerName(displayName);
  const ref = doc(db, 'rooms', code);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('NOT_FOUND');
      const room = snap.data() as OnlineRoom;

      if (room.members.includes(user.uid)) {
        return room;
      }

      if (room.status !== 'lobby') throw new Error('ALREADY_STARTED');
      if (room.owners.length >= 4) throw new Error('ROOM_FULL');

      const nextOwners = [...room.owners, user.uid];
      const nextNames = [...room.names, name];
      const nextSeats = [...room.seats, user.uid];
      const nextMembers = [...room.members, user.uid];
      const nextRoom: OnlineRoom = {
        ...room,
        owners: nextOwners,
        names: nextNames,
        seats: nextSeats,
        members: nextMembers,
        serverUpdatedAt: serverTimestamp(),
      };
      tx.set(ref, nextRoom);
      return nextRoom;
    });
  } catch (err) {
    if (err instanceof Error && ['NOT_FOUND', 'ALREADY_STARTED', 'ROOM_FULL'].includes(err.message)) {
      throw err;
    }
    if (isPermissionDenied(err)) {
      throw new Error('ALREADY_STARTED');
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

export async function startOnlineRoom(code: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in.');
  const ref = doc(db, 'rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('NOT_FOUND');
      const room = snap.data() as OnlineRoom;
      if (room.hostId !== user.uid) throw new Error('NOT_HOST');
      if (room.status !== 'lobby') return;
      if (room.owners.length < 2) throw new Error('NEED_2_PLAYERS');

      const expansions = keysToExpansions(room.expansions);
      const state = createNewGame({
        mode: 'online',
        variant: room.variant,
        ...(expansions && { expansions }),
        playerCount: room.owners.length as PlayerCount,
        playerNames: room.names,
        coachEnabled: false,
        gameId: `room-${code}-${Date.now().toString(36)}`,
      });
      const initialStateJson = JSON.stringify(state);

      // Atomically record initial dealt board as moves/1 for complete replayability
      const moveRef = doc(db, 'rooms', code, 'moves', '1');
      tx.set(moveRef, {
        moveNumber: 1,
        actorId: user.uid,
        round: 1,
        stateJson: initialStateJson,
        createdAt: serverTimestamp(),
      });

      tx.set(ref, {
        ...room,
        status: 'playing',
        turn: 0,
        round: 1,
        moves: 1,
        pendingOverBy: '',
        pendingStateJson: '',
        stateJson: initialStateJson,
        serverUpdatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && ['NOT_FOUND', 'NOT_HOST', 'NEED_2_PLAYERS'].includes(err.message)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

/** A move this device has made that the table has not confirmed yet. */
export interface SendingMove {
  code: string;
  /** The table's move count when it was made */
  moves: number;
  state: GameState;
}

/** The move still on its way to `room`, or null once the table has moved on. */
export function getSendingMove(room: OnlineRoom | null, sending: SendingMove | null): SendingMove | null {
  return room && sending && room.status === 'playing' && room.code === sending.code && room.moves === sending.moves
    ? sending
    : null;
}

export async function pushOnlineMove(code: string, expectedMoves: number, nextState: GameState): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in.');
  const ref = doc(db, 'rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('NOT_FOUND');
      const room = snap.data() as OnlineRoom;
      if (room.moves !== expectedMoves) throw new Error('STALE_MOVE');
      if (room.status !== 'playing') return;

      const nextMoveNum = room.moves + 1;
      const nextStateJson = JSON.stringify(nextState);
      const isFinishing = nextState.phase === 'game_over';

      // Atomically record immutable move history entry
      const moveRef = doc(db, 'rooms', code, 'moves', String(nextMoveNum));
      tx.set(moveRef, {
        moveNumber: nextMoveNum,
        actorId: user.uid,
        round: nextState.round,
        stateJson: nextStateJson,
        createdAt: serverTimestamp(),
      });

      if (isFinishing) {
        // Keep undisputed stateJson, round, and turn intact until opponent confirms!
        tx.set(ref, {
          ...room,
          status: 'pending_over',
          moves: nextMoveNum,
          pendingOverBy: user.uid,
          pendingStateJson: nextStateJson,
          serverUpdatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          ...room,
          status: 'playing',
          turn: nextState.activePlayerIndex,
          round: nextState.round,
          moves: nextMoveNum,
          pendingOverBy: '',
          pendingStateJson: '',
          stateJson: nextStateJson,
          serverUpdatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && ['NOT_FOUND', 'STALE_MOVE'].includes(err.message)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

/**
 * Confirm or dispute a proposed match ending.
 * - Accept: another player (or the proposer, once the away window has passed) commits pendingStateJson into stateJson and sets status = 'over'.
 * - Dispute: discards pendingStateJson and returns status = 'playing' on the untouched undisputed stateJson.
 */
export async function resolveOnlineMatchEnd(code: string, accept: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const ref = doc(db, 'rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as OnlineRoom;
      const allowed =
        canConfirmMatchEnd(room, user.uid) || (accept && canFinalizeUnansweredEnd(room, user.uid));
      if (!allowed) return;

      if (accept) {
        tx.update(ref, {
          status: 'over',
          stateJson: room.pendingStateJson,
          pendingStateJson: '',
          pendingOverBy: '',
          serverUpdatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          status: 'playing',
          pendingStateJson: '',
          pendingOverBy: '',
          serverUpdatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

export async function standInForAwayPlayer(code: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const ref = doc(db, 'rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as OnlineRoom;
      if (!canStandInForTurn(room, user.uid)) return;
      const nextSeats = [...room.seats];
      nextSeats[room.turn] = user.uid;
      tx.update(ref, {
        seats: nextSeats,
        serverUpdatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

/** Reclaim own seat WITHOUT mutating serverUpdatedAt so away-turn timers are never reset. */
export async function reclaimOwnSeat(code: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const ref = doc(db, 'rooms', code);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as OnlineRoom;
      if (room.status !== 'playing') return;
      const idx = room.owners.indexOf(user.uid);
      if (idx < 0 || room.seats[idx] === user.uid) return;
      const nextSeats = [...room.seats];
      nextSeats[idx] = user.uid;
      tx.update(ref, {
        seats: nextSeats,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${code}`);
  }
}

export function subscribeMyRooms(
  uid: string,
  onChange: (rooms: OnlineRoom[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'rooms'), where('members', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rooms: OnlineRoom[] = [];
      snap.forEach((d) => rooms.push(d.data() as OnlineRoom));
      rooms.sort((a, b) => timestampToMillis(b.serverUpdatedAt) - timestampToMillis(a.serverUpdatedAt));
      onChange(rooms);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'rooms');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeRoom(
  code: string,
  onChange: (room: OnlineRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'rooms', code);
  return onSnapshot(
    ref,
    (snap) => {
      onChange(snap.exists() ? (snap.data() as OnlineRoom) : null);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `rooms/${code}`);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
