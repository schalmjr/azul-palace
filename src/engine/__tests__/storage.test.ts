import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../../types/game';
import { chooseAIMove } from '../ai';
import { applyDraftMove, applyWallColumnChoice, continueFromRoundRecap, createNewGame, createTutorialGame } from '../gameReducer';
import {
  decodeSaveCode,
  encodeSaveCode,
  isValidGameState,
  listSaveSlots,
  loadActiveGame,
  persistActiveGame,
  upsertSaveSlot,
} from '../storage';

const roundTrip = (s: GameState) => JSON.parse(JSON.stringify(s)) as unknown;

function playThrough(start: GameState, visit: (s: GameState) => void): GameState {
  let s = start;
  for (let i = 0; i < 1000 && s.phase !== 'game_over'; i++) {
    visit(s);
    if (s.phase === 'drafting') s = applyDraftMove(s, chooseAIMove(s, 'artisan')!);
    else if (s.phase === 'wall_choice') s = applyWallColumnChoice(s, s.pendingWallChoice!.legalCols[0]);
    else s = continueFromRoundRecap(s);
  }
  visit(s);
  return s;
}

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
});

describe('save validation', () => {
  it('accepts every state of complete games in every mode, wall, and player count', () => {
    const phases = new Set<string>();
    const check = (s: GameState) => {
      phases.add(s.phase);
      if (!isValidGameState(roundTrip(s))) throw new Error(`Rejected a real ${s.phase} state in round ${s.round}`);
    };
    for (const mode of ['solo', 'pass_and_play', 'online'] as const) {
      for (const variant of ['standard', 'variant', 'crystal_double', 'crystal_bonus'] as const) {
        for (const playerCount of [2, 3, 4] as const) {
          const end = playThrough(createNewGame({ mode, variant, playerCount, seed: playerCount * 31 }), check);
          expect(end.phase).toBe('game_over');
        }
      }
    }
    check(createTutorialGame());
    expect([...phases].sort()).toEqual(['drafting', 'game_over', 'round_recap', 'wall_choice']);
  });

  it('rejects states that would crash the board', () => {
    const base = () => roundTrip(createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 5 })) as any;
    const breakers: Record<string, (s: any) => void> = {
      'player without a board': (s) => (s.players[0] = { name: 'a' }),
      'null player': (s) => (s.players[1] = null),
      'missing log': (s) => delete s.log,
      'missing bag': (s) => delete s.bag,
      'active player out of range': (s) => (s.activePlayerIndex = 2),
      'unknown phase': (s) => (s.phase = 'nope'),
      'unknown tile color': (s) => (s.factories[0][0] = 'pink'),
      'negative score': (s) => (s.players[0].score = -1),
      'short wall': (s) => s.players[0].wall.pop(),
      'colored line without tiles': (s) => (s.players[0].patternLines[2].color = 'red'),
      'wall choice with no columns': (s) => {
        s.phase = 'wall_choice';
        s.pendingWallChoice = {
          playerIndex: 0,
          row: 0,
          color: 'blue',
          legalCols: [],
          remainingQueue: [],
          partialSummaries: [0, 1].map((playerIndex) => ({ playerIndex, placements: [], floorItems: [] })),
        };
      },
      'recap phase without a recap': (s) => (s.phase = 'round_recap'),
      'wall choice without a choice': (s) => (s.phase = 'wall_choice'),
      'game over without bonuses': (s) => (s.phase = 'game_over'),
    };
    expect(isValidGameState(base())).toBe(true);
    for (const [name, mutate] of Object.entries(breakers)) {
      const s = base();
      mutate(s);
      expect(isValidGameState(s), name).toBe(false);
    }
  });
});

describe('save storage', () => {
  const game = () => createNewGame({ mode: 'solo', variant: 'standard', playerCount: 2, seed: 9, playerNames: ['Inês'] });

  it('round-trips save codes and rejects malformed ones', () => {
    const s = game();
    expect(decodeSaveCode(encodeSaveCode(s))).toEqual(roundTrip(s));
    const shallow = { gameId: 'x', players: [{ name: 'a' }, { name: 'b' }], factories: [], center: [], round: 1, phase: 'drafting' };
    expect(decodeSaveCode(`AZUL1:${btoa(JSON.stringify(shallow))}`)).toBeNull();
    expect(decodeSaveCode('AZUL1:not base64!')).toBeNull();
  });

  it('restores the active game with its undo history, and keeps saved slots', () => {
    const s = game();
    persistActiveGame('id-1', { state: s, history: [s] });
    expect(loadActiveGame()).toMatchObject({ id: 'id-1', bundle: { state: { gameId: s.gameId }, history: [{ gameId: s.gameId }] } });
    upsertSaveSlot({ id: 'slot-1', name: 'Mine', kind: 'manual', savedAt: 1, bundle: { state: s, history: [] } });
    expect(listSaveSlots().map((x) => x.name)).toEqual(['Mine']);
  });
});
