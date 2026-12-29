/**
 * Bounded lookahead shared by the Master computer players of the newer editions.
 *
 * Each promising move is tried, the rest of the round is played out with the edition's quick
 * heuristic for everybody, and the resulting position is valued. It runs in the UI thread, so the
 * work is limited by counts (never by a clock, which would make moves depend on the device).
 */
export interface LookaheadGame<S, M> {
  /** Copies of the position with everything the player cannot see reshuffled. */
  worlds: readonly S[];
  apply: (state: S, move: M) => S;
  /** One quick heuristic step for whoever has to act. */
  step: (state: S) => S;
  /** True once the round being played has ended. */
  done: (state: S) => boolean;
  /**
   * Points added per point of heuristic score. Playouts are noisy, most of all with four players,
   * and leaning on the heuristic as well keeps a lucky playout from deciding the move.
   */
  heuristicWeight?: number;
  /** Worth of a position for the player who is choosing. */
  value: (state: S) => number;
}

const MAX_STEPS = 200;

/** Move with the best average result among the `limit` moves that the heuristic likes most. */
export function chooseByLookahead<S, M>(
  scored: readonly { move: M; score: number }[],
  limit: number,
  game: LookaheadGame<S, M>
): M {
  const candidates = [...scored].sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
  if (candidates.length === 0) {
    throw new Error('chooseByLookahead requires at least one candidate move');
  }
  if (candidates.length === 1) return candidates[0].move;

  let best = candidates[0].move;
  let bestValue = -Infinity;
  for (const { move, score } of candidates) {
    let total = score * (game.heuristicWeight ?? 0) * game.worlds.length;
    for (const world of game.worlds) {
      let state = game.apply(world, move);
      for (let i = 0; i < MAX_STEPS && !game.done(state); i++) {
        const next = game.step(state);
        if (next === state) break;
        state = next;
      }
      total += game.value(state);
    }
    if (total > bestValue) {
      bestValue = total;
      best = move;
    }
  }
  return best;
}
