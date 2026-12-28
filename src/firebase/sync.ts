import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { GameState } from '../types/game';
import { isValidGameState } from '../engine/storage';
import { loadRecords, saveRecords, type RecordsStore } from '../engine/records';
import { auth, db, handleFirestoreError, OperationType } from './client';

export interface CloudSaveDoc {
  id: string;
  ownerId: string;
  kind: 'active' | 'slot' | 'records';
  name: string;
  payload: string;
  round: number;
  updatedAt: number;
}

function makeDocId(uid: string, localKey: string): string {
  const safe = localKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'item';
  return `${uid}_${safe}`;
}

export async function uploadCloudSave(
  kind: 'active' | 'slot',
  localKey: string,
  name: string,
  state: GameState
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const docId = makeDocId(user.uid, localKey);
  const ref = doc(db, 'saves', docId);
  const payload = JSON.stringify(state);
  if (payload.length > 195000) return;

  try {
    await setDoc(ref, {
      ownerId: user.uid,
      kind,
      name: name.slice(0, 80),
      payload,
      round: state.round,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${docId}`);
  }
}

export async function deleteCloudSave(docId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await deleteDoc(doc(db, 'saves', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `saves/${docId}`);
  }
}

export async function uploadCloudRecords(store: RecordsStore): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const docId = makeDocId(user.uid, 'records');
  const payload = JSON.stringify(store);
  if (payload.length > 195000) return;

  try {
    await setDoc(doc(db, 'saves', docId), {
      ownerId: user.uid,
      kind: 'records',
      name: 'Palace Records',
      payload,
      round: 0,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saves/${docId}`);
  }
}

/** Merge cloud records into local records without losing matches from either device. */
export function mergeRecordsStore(cloud: RecordsStore): RecordsStore {
  const local = loadRecords();
  const byId = new Map(local.matches.map((m) => [m.id, m]));
  for (const m of cloud.matches) {
    if (!byId.has(m.id)) byId.set(m.id, m);
  }
  const mergedMatches = [...byId.values()].sort((a, b) => b.playedAt - a.playedAt).slice(0, 100);
  const mergedUnlocked: Record<string, number> = { ...local.unlocked };
  for (const [k, ts] of Object.entries(cloud.unlocked)) {
    if (!mergedUnlocked[k] || ts < mergedUnlocked[k]) mergedUnlocked[k] = ts;
  }
  const merged: RecordsStore = { matches: mergedMatches, unlocked: mergedUnlocked };
  saveRecords(merged);
  return merged;
}

/**
 * Subscribe to the signed-in user's synced cloud saves.
 * Always called ONLY after auth.currentUser resolves.
 */
export function subscribeUserSaves(
  uid: string,
  onChange: (saves: CloudSaveDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'saves'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: CloudSaveDoc[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.payload === 'string' && typeof d.kind === 'string') {
          list.push({
            id: docSnap.id,
            ownerId: String(d.ownerId ?? uid),
            kind: d.kind as CloudSaveDoc['kind'],
            name: String(d.name ?? 'Saved Game'),
            payload: d.payload,
            round: typeof d.round === 'number' ? d.round : 1,
            updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
          });
        }
      });
      list.sort((a, b) => b.updatedAt - a.updatedAt);

      // Automatically merge synced records if present
      const recDoc = list.find((s) => s.kind === 'records');
      if (recDoc) {
        try {
          const parsed = JSON.parse(recDoc.payload) as RecordsStore;
          if (parsed && Array.isArray(parsed.matches) && parsed.unlocked) {
            mergeRecordsStore(parsed);
          }
        } catch {
          // Ignore malformed cloud records
        }
      }

      onChange(list.filter((s) => s.kind !== 'records'));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'saves');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function parseCloudGame(docItem: CloudSaveDoc): GameState | null {
  try {
    const parsed = JSON.parse(docItem.payload);
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
