import type { AIDifficulty, DraftMove, GameState } from '../types/game';
import { chooseAIMove, getCoachSuggestion, type CoachAdvice } from './ai';

/** Runs AI decisions in a background worker, so the screen stays smooth while the Master thinks. */

type Question = { kind: 'move'; state: GameState; difficulty: AIDifficulty } | { kind: 'coach'; state: GameState };
export type ThoughtRequest = Question & { id: number };
type Answer = DraftMove | CoachAdvice | null;

export function answerThought(question: Question): Answer {
  return question.kind === 'move' ? chooseAIMove(question.state, question.difficulty) : getCoachSuggestion(question.state);
}

let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;
const waiting = new Map<number, { question: Question; resolve: (answer: Answer) => void }>();

/** Without a working worker, decide on the main thread: a brief pause beats an AI that never moves. */
function giveUpOnWorker(): void {
  workerFailed = true;
  worker?.terminate();
  worker = null;
  const unanswered = [...waiting.values()];
  waiting.clear();
  for (const { question, resolve } of unanswered) resolve(answerThought(question));
}

function getWorker(): Worker | null {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ id: number; answer: Answer }>) => {
      waiting.get(event.data.id)?.resolve(event.data.answer);
      waiting.delete(event.data.id);
    };
    worker.onerror = giveUpOnWorker;
  } catch {
    workerFailed = true;
  }
  return worker;
}

function think(question: Question): Promise<Answer> {
  const target = getWorker();
  if (!target) return Promise.resolve(answerThought(question));
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, { question, resolve });
    target.postMessage({ ...question, id } satisfies ThoughtRequest);
  });
}

export function thinkOfMove(state: GameState, difficulty: AIDifficulty): Promise<DraftMove | null> {
  return think({ kind: 'move', state, difficulty }) as Promise<DraftMove | null>;
}

export function thinkOfAdvice(state: GameState): Promise<CoachAdvice | null> {
  return think({ kind: 'coach', state }) as Promise<CoachAdvice | null>;
}
