/** Runs the real online-table code against firestore.rules in the emulator: npm run test:rules */
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, Timestamp, serverTimestamp, updateDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { describe, expect, it, vi } from 'vitest';

const client = vi.hoisted(() => ({
  db: null as unknown,
  auth: { currentUser: null as { uid: string } | null },
  OperationType: { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' },
  handleFirestoreError: (err: unknown): never => {
    throw err;
  },
}));
vi.mock('../src/firebase/client', () => client);

import { chooseAIDoubleChoice, chooseAIFactorySplit, chooseAIMove, chooseAIWallCol } from '../src/engine/ai';
import { createTableAuditor } from '../src/firebase/audit';
import {
  applyDoubleChoice,
  applyDraftMove,
  applyFactorySplit,
  applyWallColumnChoice,
  continueFromRoundRecap,
} from '../src/engine/gameReducer';
import type { ExpansionKey, GameState, WallVariant } from '../src/types/game';
import {
  canStandInForTurn,
  createOnlineRoom,
  isProposedEndVerified,
  joinOnlineRoom,
  parseRoomState,
  pushOnlineMove,
  reclaimOwnSeat,
  resolveOnlineMatchEnd,
  standInForAwayPlayer,
  startOnlineRoom,
  type OnlineRoom,
} from '../src/firebase/rooms';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':');
const dbs = new Map<string, Firestore>();
function dbFor(uid: string): Firestore {
  let db = dbs.get(uid);
  if (!db) {
    db = getFirestore(initializeApp({ projectId: 'demo-azul' }, uid));
    // The emulator treats the bare token "owner" as an admin that bypasses rules
    connectFirestoreEmulator(db, host, Number(port), { mockUserToken: uid === 'admin' ? 'owner' : { sub: uid } });
    dbs.set(uid, db);
  }
  return db;
}
function as(uid: string) {
  client.db = dbFor(uid);
  client.auth.currentUser = { uid };
}
const read = async (code: string, uid = 'admin') => (await getDoc(doc(dbFor(uid), 'rooms', code))).data() as OnlineRoom;
const ageBy = (code: string, ms: number) =>
  updateDoc(doc(dbFor('admin'), 'rooms', code), { serverUpdatedAt: Timestamp.fromMillis(Date.now() - ms) });

async function startTable(variant: WallVariant = 'standard', expansions?: readonly ExpansionKey[]): Promise<string> {
  as('alice');
  const { code } = await createOnlineRoom('Alice', variant, expansions);
  as('bob');
  await joinOnlineRoom(code, 'Bob');
  as('alice');
  await startOnlineRoom(code);
  return code;
}

/** Tile like the app's AI does: always taking the first legal column can block every row, so the match never ends. */
function chooseWallCol(s: GameState): number {
  const { playerIndex, row, color, legalCols } = s.pendingWallChoice!;
  const line = s.players[playerIndex].patternLines[row];
  const isJoker = (line.jokerCount ?? 0) > 0 || color === 'joker';
  return chooseAIWallCol(s, playerIndex, row, color, legalCols, 'master', isJoker);
}

async function playMove(code: string, room: OnlineRoom) {
  const s = parseRoomState(room)!;
  const next =
    s.phase === 'drafting'
      ? applyDraftMove(s, chooseAIMove(s, 'master')!)
      : s.phase === 'factory_split'
        ? applyFactorySplit(s, chooseAIFactorySplit(s, s.pendingFactorySplit!))
        : s.phase === 'double_choice'
          ? applyDoubleChoice(s, chooseAIDoubleChoice(s, s.pendingDoubleChoice!.playerIndex, s.pendingDoubleChoice!.options, false))
          : s.phase === 'wall_choice'
            ? applyWallColumnChoice(s, chooseWallCol(s))
            : continueFromRoundRecap(s);
  await pushOnlineMove(code, room.moves, next);
}

/** Play legal moves until someone proposes the match end. Returns proposer and the other player. */
async function playToEnd(code: string) {
  let room = await read(code);
  for (let i = 0; i < 400 && room.status === 'playing'; i++) {
    as(room.seats[room.turn]);
    await playMove(code, room);
    room = await read(code);
  }
  expect(room.status).toBe('pending_over');
  return { proposer: room.pendingOverBy, other: room.owners.find((o) => o !== room.pendingOverBy)! };
}

// Full games are a few hundred emulator round trips
describe('online tables under firestore.rules', { timeout: 60_000 }, () => {
  it.each(['standard', 'variant', 'crystal_double', 'crystal_bonus'] as const)('plays a full %s game that the other player confirms', async (variant) => {
    const code = await startTable(variant);
    expect(parseRoomState(await read(code))!.variant).toBe(variant);
    const { other } = await playToEnd(code);
    expect(isProposedEndVerified(await read(code))).toBe(true);
    as(other);
    await resolveOnlineMatchEnd(code, true);
    const done = await read(code);
    expect(done.status).toBe('over');
    expect(parseRoomState(done)!.phase).toBe('game_over');
    expect(await createTableAuditor()(done)).toEqual([]);
  });

  it('plays a full verified online match with all three official expansions enabled', async () => {
    const code = await startTable('standard', ['joker_tiles', 'special_factories', 'double_markers']);
    const initial = parseRoomState(await read(code))!;
    expect(initial.expansions).toEqual({
      jokerTiles: true,
      specialFactories: true,
      doubleScoreMarkers: true,
    });
    const { other } = await playToEnd(code);
    expect(isProposedEndVerified(await read(code))).toBe(true);
    as(other);
    await resolveOnlineMatchEnd(code, true);
    const done = await read(code);
    expect(done.status).toBe('over');
    expect(await createTableAuditor()(done)).toEqual([]);
  });

  it('lets the proposer finish an unanswered match, but only after the away window', async () => {
    const code = await startTable();
    const { proposer } = await playToEnd(code);
    const pending = await read(code);
    const finish = {
      status: 'over',
      stateJson: pending.pendingStateJson,
      pendingStateJson: '',
      pendingOverBy: '',
    };
    const direct = (extra = {}) =>
      updateDoc(doc(dbFor(proposer), 'rooms', code), { ...finish, serverUpdatedAt: serverTimestamp(), ...extra });

    await ageBy(code, 170_000);
    await expect(direct()).rejects.toThrow(/PERMISSION_DENIED|permission/i);
    await ageBy(code, 181_000);
    await expect(direct({ stateJson: pending.stateJson })).rejects.toThrow(/PERMISSION_DENIED|permission/i);
    as(proposer);
    await resolveOnlineMatchEnd(code, true);
    expect((await read(code)).status).toBe('over');
  });

  it('flags a proposed ending that does not follow from the agreed board', async () => {
    const code = await startTable();
    const room = await read(code);
    const forged = { ...parseRoomState(room)!, phase: 'game_over' as const };
    as('alice');
    await pushOnlineMove(code, room.moves, forged);
    expect(isProposedEndVerified(await read(code))).toBe(false);
    as('bob');
    await resolveOnlineMatchEnd(code, false);
    expect((await read(code)).status).toBe('playing');
  });

  it('names the player behind a forged board and does not blame the honest moves after it', async () => {
    const code = await startTable();
    as('bob');
    const audit = createTableAuditor();
    let room = await read(code);
    expect(await audit(room)).toEqual([]);

    as('alice');
    const s = parseRoomState(room)!;
    const forged = applyDraftMove(s, chooseAIMove(s, 'master')!);
    forged.players[0].score = 999;
    await pushOnlineMove(code, room.moves, forged);
    room = await read(code);
    as('bob');
    expect(await audit(room)).toEqual([{ uid: 'alice', round: 1 }]);

    await playMove(code, room);
    room = await read(code);
    expect(await audit(room)).toEqual([{ uid: 'alice', round: 1 }]);
    // Someone opening the table later reaches the same conclusion from the log alone
    expect(await createTableAuditor()(room)).toEqual([{ uid: 'alice', round: 1 }]);
  });

  it('notices a player who keeps the turn, and accepts play that resumes after a dispute', async () => {
    const code = await startTable();
    const room = await read(code);
    as('alice');
    const s = parseRoomState(room)!;
    const next = applyDraftMove(s, chooseAIMove(s, 'master')!);
    await pushOnlineMove(code, room.moves, next);
    expect(await createTableAuditor()(await read(code))).toEqual([]);
    await updateDoc(doc(dbFor('admin'), 'rooms', code), { turn: 0 });
    expect(await createTableAuditor()(await read(code))).toEqual([{ uid: 'alice', round: 1 }]);

    const second = await startTable();
    const { other } = await playToEnd(second);
    as(other);
    await resolveOnlineMatchEnd(second, false);
    await playToEnd(second);
    expect(await createTableAuditor()(await read(second))).toEqual([]);
  });

  it('does not let the host swap the board or expansions after others have joined', async () => {
    as('alice');
    const { code } = await createOnlineRoom('Alice', 'standard', ['joker_tiles']);
    as('bob');
    await joinOnlineRoom(code, 'Bob');
    const start = (extra: object) => {
      const db = dbFor('alice');
      const batch = writeBatch(db);
      const stateJson = '{}';
      batch.set(doc(db, 'rooms', code, 'moves', '1'), { moveNumber: 1, actorId: 'alice', round: 1, stateJson, createdAt: serverTimestamp() });
      batch.update(doc(db, 'rooms', code), { status: 'playing', round: 1, moves: 1, stateJson, serverUpdatedAt: serverTimestamp(), ...extra });
      return batch.commit();
    };
    await expect(start({ variant: 'crystal_bonus' })).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(start({ expansions: ['joker_tiles', 'double_markers'] })).rejects.toMatchObject({ code: 'permission-denied' });
    await start({});
    expect((await read(code)).status).toBe('playing');
  });

  it('allows a stand-in only after 3 minutes, and lets the player reclaim the seat', async () => {
    const code = await startTable();
    as('bob');
    expect(canStandInForTurn(await read(code), 'bob')).toBe(false);
    await ageBy(code, 181_000);
    await standInForAwayPlayer(code);
    expect((await read(code)).seats).toEqual(['bob', 'bob']);
    as('alice');
    await reclaimOwnSeat(code);
    expect((await read(code)).seats).toEqual(['alice', 'bob']);
  });

  it('blocks outsiders and out-of-turn moves', async () => {
    const code = await startTable();
    await expect(read(code, 'eve')).rejects.toThrow();
    as('bob');
    await expect(playMove(code, await read(code))).rejects.toThrow();
  });
});
