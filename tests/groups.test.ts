/** Runs the friends leaderboard code against firestore.rules in the emulator: npm run test:rules */
import { initializeApp } from 'firebase/app';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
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

import type { DailyScore } from '../src/engine/leaderboard';
import {
  createGroup,
  joinGroup,
  leaveGroup,
  postDailyScore,
  subscribeGroupScores,
  subscribeMyGroups,
  type FriendGroup,
} from '../src/firebase/groups';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':');
const dbs = new Map<string, Firestore>();
function as(uid: string): Firestore {
  let db = dbs.get(uid);
  if (!db) {
    db = getFirestore(initializeApp({ projectId: 'demo-azul' }, `groups-${uid}`));
    connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { sub: uid } });
    dbs.set(uid, db);
  }
  client.db = db;
  client.auth.currentUser = { uid };
  return db;
}
const dayFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const today = dayFromNow(0);

/** The emulator words refusals differently from case to case, but the code is always the same. */
const expectDenied = (attempt: Promise<unknown>) => expect(attempt).rejects.toMatchObject({ code: 'permission-denied' });

const readGroup = async (uid: string, code: string) => (await getDoc(doc(as(uid), 'groups', code))).data() as FriendGroup;
const readScores = (uid: string, code: string) => {
  as(uid);
  return new Promise<DailyScore[]>((resolve, reject) => {
    const stop = subscribeGroupScores(
      code,
      dayFromNow(-6),
      (scores) => {
        resolve(scores);
        setTimeout(() => stop());
      },
      () => reject({ code: 'permission-denied' })
    );
  });
};

async function groupOfTwo(): Promise<string> {
  as('ana');
  const code = await createGroup('Sunday tiles', 'Ana');
  as('bia');
  await joinGroup(code.toLowerCase(), 'Bia');
  return code;
}

describe('friends leaderboard under firestore.rules', { timeout: 30_000 }, () => {
  it('lets friends join by code, rename themselves and leave', async () => {
    const code = await groupOfTwo();
    expect(await readGroup('ana', code)).toMatchObject({ members: ['ana', 'bia'], names: { ana: 'Ana', bia: 'Bia' } });
    as('bia');
    await joinGroup(code, 'Beatriz');
    expect((await readGroup('ana', code)).names.bia).toBe('Beatriz');

    as('bia');
    const mine = await new Promise<FriendGroup[]>((resolve, reject) => {
      const stop = subscribeMyGroups('bia', (groups) => { resolve(groups); setTimeout(() => stop()); }, () => reject(new Error('denied')));
    });
    expect(mine.map((g) => g.code)).toContain(code);

    await leaveGroup(code);
    expect(await readGroup('ana', code)).toMatchObject({ members: ['ana'], names: { ana: 'Ana' } });
    await expectDenied(readGroup('bia', code));
  });

  it('keeps the first score of the day and shows it to the whole group', async () => {
    const code = await groupOfTwo();
    await postDailyScore(code, { day: today, score: 61, won: true });
    await postDailyScore(code, { day: today, score: 99, won: true });
    expect(await readScores('ana', code)).toMatchObject([{ uid: 'bia', day: today, score: 61, won: true }]);
    await expectDenied(updateDoc(doc(as('bia'), 'groups', code, 'scores', `${today}_bia`), { score: 99 }));
  });

  it('refuses scores for someone else, for other days, and impossible ones', async () => {
    const code = await groupOfTwo();
    const write = (id: string, data: object) =>
      setDoc(doc(as('bia'), 'groups', code, 'scores', id), { uid: 'bia', day: today, score: 50, won: false, createdAt: serverTimestamp(), ...data });
    await expectDenied(write(`${today}_ana`, { uid: 'ana' }));
    await expectDenied(write(`${today}_ana`, {}));
    await expectDenied(write(`${today}_bia`, { score: 301 }));
    await expectDenied(write(`${today}_bia`, { score: -1 }));
    await expectDenied(write(`${today}_bia`, { note: 'hi' }));
    for (const day of [dayFromNow(-4), dayFromNow(3)]) {
      await expectDenied(write(`${day}_bia`, { day }));
    }
    await write(`${today}_bia`, {});
  });

  it('keeps outsiders out and members away from each other’s entries', async () => {
    const code = await groupOfTwo();
    await expectDenied(readGroup('eve', code));
    await expectDenied(getDocs(query(collection(as('eve'), 'groups'), where('code', '==', code))));
    await expectDenied(readScores('eve', code));
    as('eve');
    await expectDenied(postDailyScore(code, { day: today, score: 50, won: false }));
    await expect(joinGroup('ZZZZZZ', 'Eve')).rejects.toThrow('CANNOT_JOIN');
    await expect(joinGroup('ABC', 'Eve')).rejects.toThrow('INVALID_CODE');

    const ref = doc(as('bia'), 'groups', code);
    await expectDenied(updateDoc(ref, { 'names.ana': 'Oops' }));
    await expectDenied(updateDoc(ref, { members: ['bia'], names: { bia: 'Bia' } }));
    await expectDenied(updateDoc(ref, { members: ['ana', 'bia', 'eve'] }));
    await expectDenied(updateDoc(ref, { name: 'Mine now' }));
    await expectDenied(updateDoc(ref, { names: { ana: 'Ana' } }));
    await expectDenied(updateDoc(doc(as('eve'), 'groups', code), { members: ['ana', 'bia', 'eve'] }));
    await expectDenied(
      setDoc(doc(as('eve'), 'groups', 'EVE234'), { code: 'EVE234', name: 'No name', members: ['eve'], names: {}, createdAt: serverTimestamp() })
    );
    await expectDenied(readScores('eve', 'ZZZZZZ'));
  });

  it('stops at 20 friends', async () => {
    as('m0');
    const code = await createGroup('Full house', 'M0');
    for (let i = 1; i < 20; i++) {
      as(`m${i}`);
      await joinGroup(code, `M${i}`);
    }
    as('m20');
    await expect(joinGroup(code, 'M20')).rejects.toThrow('CANNOT_JOIN');
  });
});
