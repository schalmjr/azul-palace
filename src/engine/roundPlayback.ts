import type { GameState, PlayerState, WallTileScoring } from '../types/game';

/** One moment of the wall-tiling phase, for showing on the table. */
export interface PlaybackFrame {
  state: GameState;
  kind: 'before' | 'tiles' | 'floor';
  /** Tiles that reach a wall in this frame, at most one per player. */
  placements: WallTileScoring[];
}

/**
 * The reducer resolves a whole wall-tiling phase in one step. This rebuilds the moments in between
 * from the round recap, so the table can show each tile being scored. Every player's first tile
 * lands in the same frame, then every second tile, and Floor penalties come last.
 *
 * `prev` is the state shown before the recap: tiles already on its walls (columns the players
 * chose on the Gray Wall) are not played again.
 */
export function buildRoundFrames(recapState: GameState, prev: GameState): PlaybackFrame[] {
  const recap = recapState.lastRoundRecap;
  if (!recap) return [];

  const isShown = (pl: WallTileScoring) =>
    prev.players[pl.playerIndex]?.wall[pl.row][pl.col] === pl.color;
  const pending = recap.summaries.map((s) => s.placements.filter((pl) => !isShown(pl)));

  const playersAfter = (tilesDone: number): PlayerState[] =>
    recapState.players.map((player, idx) => {
      const summary = recap.summaries[idx];
      const waiting = pending[idx].slice(tilesDone);
      const wall = player.wall.map((row) => [...row]);
      const patternLines = player.patternLines.map((line) => ({ ...line }));
      let score = summary.startScore + summary.tilePoints;
      for (const pl of waiting) {
        wall[pl.row][pl.col] = null;
        patternLines[pl.row] = { ...patternLines[pl.row], color: pl.color, count: patternLines[pl.row].capacity };
        score -= pl.points;
      }
      return {
        ...player,
        wall,
        patternLines,
        floor: [...summary.floorItems],
        hasFirstMarker: summary.tookFirstMarker,
        score,
      };
    });

  const frameState = (players: PlayerState[]): GameState => ({ ...recapState, players });
  const frames: PlaybackFrame[] = [{ kind: 'before', state: frameState(playersAfter(0)), placements: [] }];

  const steps = Math.max(0, ...pending.map((list) => list.length));
  for (let step = 0; step < steps; step++) {
    frames.push({
      kind: 'tiles',
      state: frameState(playersAfter(step + 1)),
      placements: pending.flatMap((list) => list.slice(step, step + 1)),
    });
  }

  if (recap.summaries.some((s) => s.floorPenalty > 0)) {
    frames.push({
      kind: 'floor',
      state: frameState(
        playersAfter(steps).map((p, idx) => ({ ...p, score: recap.summaries[idx].endScore }))
      ),
      placements: [],
    });
  }
  return frames;
}
