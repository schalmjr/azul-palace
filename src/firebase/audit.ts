import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { keysToExpansions } from '../engine/constants';
import { isValidGameState } from '../engine/storage';
import { isLegalOnlineDeal, isLegalTransition } from '../engine/verify';
import type { GameState } from '../types/game';
import { db } from './client';
import type { OnlineRoom } from './rooms';

export interface TableWarning {
  /** Player whose browser sent the move. */
  uid: string;
  round: number;
}

interface MoveDoc {
  moveNumber: number;
  actorId: string;
  round: number;
  stateJson: string;
}

function parseState(json: string): GameState | null {
  try {
    const parsed: unknown = JSON.parse(json);
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Every board of an online table in the order they were played, for its replay. */
export async function fetchTableStates(code: string): Promise<GameState[]> {
  const snap = await getDocs(query(collection(db, 'rooms', code, 'moves'), orderBy('moveNumber')));
  const states = snap.docs.map((d) => parseState((d.data() as MoveDoc).stateJson));
  return states.every((s) => s !== null) ? states : [];
}

/**
 * Replays a table's move log through the game rules and reports moves they do not allow.
 * Firestore rules only check whose turn it is, so this is how honest players notice a forged board.
 */
export function createTableAuditor(): (room: OnlineRoom) => Promise<TableWarning[]> {
  const warnings: TableWarning[] = [];
  let checked = 0;
  let lastActor = '';
  // Boards the next move may start from. More than one when the latest board may have been
  // disputed, because a dispute returns the table to the board before it.
  let bases: GameState[] = [];
  let queue: Promise<unknown> = Promise.resolve();

  const warn = (uid: string, round: number) => {
    if (!warnings.some((w) => w.uid === uid && w.round === round)) warnings.push({ uid, round });
  };

  const checkMove = (room: OnlineRoom, move: MoveDoc) => {
    const next = parseState(move.stateJson);
    const legal =
      next !== null &&
      (move.moveNumber === 1
        ? isLegalOnlineDeal(next, room.variant, room.names, keysToExpansions(room.expansions))
        : bases.some((base) => isLegalTransition(base, next)));
    if (!legal) warn(move.actorId, move.round);
    if (next) bases = legal && next.phase !== 'game_over' ? [next] : [...bases, next];
    checked = move.moveNumber;
    lastActor = move.actorId;
  };

  const run = async (room: OnlineRoom): Promise<TableWarning[]> => {
    if (room.moves > checked) {
      const snap = await getDocs(
        query(
          collection(db, 'rooms', room.code, 'moves'),
          where('moveNumber', '>', checked),
          where('moveNumber', '<=', room.moves),
          orderBy('moveNumber')
        )
      );
      for (const d of snap.docs) checkMove(room, d.data() as MoveDoc);
    }
    // The table's turn is stored beside the board, so it can be forged separately
    if (room.status === 'playing' && room.moves === checked) {
      const board = parseState(room.stateJson);
      if (board && board.activePlayerIndex !== room.turn) warn(lastActor, room.round);
    }
    return [...warnings];
  };

  return (room) => {
    const result = queue.then(() => run(room));
    queue = result.catch(() => {});
    return result;
  };
}
