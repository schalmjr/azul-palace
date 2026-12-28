import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/firebase/client', () => ({ db: null, auth: { currentUser: null }, OperationType: {}, handleFirestoreError: vi.fn() }));

import { applyDraftMove, createNewGame } from '../src/engine/gameReducer';
import { getSendingMove, type OnlineRoom, type SendingMove } from '../src/firebase/rooms';

describe('A move on its way to an online table', () => {
  const before = createNewGame({ mode: 'online', variant: 'standard', playerCount: 2, seed: 5 });
  const color = before.factories[0][0];
  const state = applyDraftMove(before, { source: { kind: 'factory', index: 0 }, color, target: { kind: 'line', row: 4 } });
  const room = { code: 'ABC123', status: 'playing', moves: 7, stateJson: JSON.stringify(before) } as OnlineRoom;
  const sending: SendingMove = { code: 'ABC123', moves: 7, state };

  it('keeps the tiles on the line until the table answers', () => {
    expect(getSendingMove(room, sending)?.state.players[0].patternLines[4].color).toBe(color);
  });

  it('gives way to the table once it moves on, closes, or another table is opened', () => {
    expect(getSendingMove({ ...room, moves: 8 }, sending)).toBeNull();
    expect(getSendingMove({ ...room, status: 'pending_over' }, sending)).toBeNull();
    expect(getSendingMove({ ...room, code: 'XYZ789' }, sending)).toBeNull();
    expect(getSendingMove(null, sending)).toBeNull();
    expect(getSendingMove(room, null)).toBeNull();
  });
});
