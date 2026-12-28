import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { DailyScore } from '../engine/leaderboard';
import { auth, db, handleFirestoreError, OperationType } from './client';
import { cleanPlayerName, generateRoomCode, isPermissionDenied, normalizeRoomCode } from './rooms';

/** Friends who share a Daily Challenge leaderboard. Only members can read it. */
export interface FriendGroup {
  code: string;
  name: string;
  members: string[];
  names: Record<string, string>;
}

export const MAX_GROUP_MEMBERS = 20;

function requireUid(): string {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in.');
  return user.uid;
}

export async function createGroup(groupName: string, displayName: string): Promise<string> {
  const uid = requireUid();
  for (let attempt = 0; ; attempt++) {
    const code = generateRoomCode();
    try {
      await setDoc(doc(db, 'groups', code), {
        code,
        name: groupName.replace(/\s+/g, ' ').trim().slice(0, 30) || 'Azul Palace',
        members: [uid],
        names: { [uid]: cleanPlayerName(displayName) },
        createdAt: serverTimestamp(),
      });
      return code;
    } catch (err) {
      // A code already in use is refused, because writing over someone's group is not allowed
      if (isPermissionDenied(err) && attempt < 3) continue;
      handleFirestoreError(err, OperationType.CREATE, `groups/${code}`);
    }
  }
}

/**
 * Join with a friend's code, or change your own name in a group you are already in.
 * Outsiders cannot read a group, so a wrong code and a full group look the same: CANNOT_JOIN.
 */
export async function joinGroup(codeInput: string, displayName: string): Promise<string> {
  const uid = requireUid();
  const code = normalizeRoomCode(codeInput);
  if (!code) throw new Error('INVALID_CODE');
  try {
    await updateDoc(doc(db, 'groups', code), {
      members: arrayUnion(uid),
      [`names.${uid}`]: cleanPlayerName(displayName),
    });
    return code;
  } catch (err) {
    if (isPermissionDenied(err) || (err as { code?: string })?.code === 'not-found') throw new Error('CANNOT_JOIN');
    handleFirestoreError(err, OperationType.UPDATE, `groups/${code}`);
  }
}

export async function leaveGroup(code: string): Promise<void> {
  const uid = requireUid();
  try {
    await updateDoc(doc(db, 'groups', code), { members: arrayRemove(uid), [`names.${uid}`]: deleteField() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${code}`);
  }
}

/** Post a day's score once. The first one stands, so posting again leaves it alone. */
export async function postDailyScore(code: string, score: Omit<DailyScore, 'uid'>): Promise<void> {
  const uid = requireUid();
  const id = `${score.day}_${uid}`;
  const ref = doc(db, 'groups', code, 'scores', id);
  try {
    if ((await getDoc(ref)).exists()) return;
    await setDoc(ref, { uid, day: score.day, score: score.score, won: score.won, createdAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${code}/scores/${id}`);
  }
}

export function subscribeMyGroups(
  uid: string,
  onChange: (groups: FriendGroup[]) => void,
  onError: () => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'groups'), where('members', 'array-contains', uid)),
    (snap) => onChange(snap.docs.map((d) => d.data() as FriendGroup).sort((a, b) => a.name.localeCompare(b.name))),
    onError
  );
}

export function subscribeGroupScores(
  code: string,
  sinceDay: string,
  onChange: (scores: DailyScore[]) => void,
  onError: () => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'groups', code, 'scores'), where('day', '>=', sinceDay)),
    (snap) => onChange(snap.docs.map((d) => d.data() as DailyScore)),
    onError
  );
}
