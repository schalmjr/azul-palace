import type { FloorItem, GameState, PlayerState, TileColor, WallTileScoring } from '../types/game';
import { MAX_FLOOR_SLOTS } from './constants';
import { placeDraft } from './gameReducer';
import { isFinalRecap } from './rules';

/** One moment of the wall-tiling phase, for showing on the table. */
export interface PlaybackFrame {
  state: GameState;
  kind: 'before' | 'tiles' | 'floor';
  /** Tiles that reach a wall in this frame, at most one per player. A line that breaks onto the Floor adds none. */
  placements: WallTileScoring[];
}

/** What happens to a full line: a tile is placed, or the whole line falls because no wall space takes its color. */
type LineResult = { row: number; color: TileColor; placement: WallTileScoring | null };

/**
 * The reducer resolves a whole wall-tiling phase in one step. This rebuilds the moments in between
 * from the round recap, so the table can show each tile being scored. Every player's first line
 * resolves in the same frame, then every second line, and Floor penalties come last.
 *
 * `prev` is the state shown before the recap: tiles already on its walls (columns the players
 * chose on the Gray Wall) are not played again.
 */
export function buildRoundFrames(recapState: GameState, prev: GameState): PlaybackFrame[] {
  const recap = recapState.lastRoundRecap;
  if (!recap) return [];

  const hasNextRound = !isFinalRecap(recapState);
  const isShown = (pl: WallTileScoring) =>
    prev.players[pl.playerIndex]?.wall[pl.row][pl.col] === pl.color;
  const drafted = beforeTiling(recapState, prev);
  const results = recap.summaries.map((s, idx): LineResult[] => {
    const pending = s.placements.filter((pl) => !isShown(pl));
    if (!drafted) return pending.map((placement) => ({ row: placement.row, color: placement.color, placement }));
    return drafted[idx].patternLines.flatMap((line, row) =>
      line.color && line.count === line.capacity
        ? [{ row, color: line.color, placement: pending.find((pl) => pl.row === row) ?? null }]
        : []
    );
  });

  const playersAfter = (linesDone: number): PlayerState[] =>
    recapState.players.map((player, idx) => {
      const summary = recap.summaries[idx];
      const wall = player.wall.map((row) => [...row]);
      const patternLines = player.patternLines.map((line) => ({ ...line }));
      let score = summary.startScore + summary.tilePoints;
      for (const { row, color, placement } of results[idx].slice(linesDone)) {
        patternLines[row] = { ...patternLines[row], color, count: patternLines[row].capacity };
        if (!placement) continue;
        wall[row][placement.col] = null;
        score -= placement.points;
      }
      let floor: FloorItem[] = [...summary.floorItems];
      if (drafted) {
        const fallen = results[idx]
          .slice(0, linesDone)
          .flatMap(({ row, color, placement }) => (placement ? [] : Array<TileColor>(row + 1).fill(color)));
        floor = [...drafted[idx].floor, ...fallen].slice(0, MAX_FLOOR_SLOTS);
      }
      return { ...player, wall, patternLines, floor, hasFirstMarker: hasNextRound && summary.tookFirstMarker, score };
    });

  const frameState = (players: PlayerState[]): GameState => ({ ...recapState, players });
  const frames: PlaybackFrame[] = [{ kind: 'before', state: frameState(playersAfter(0)), placements: [] }];

  const steps = Math.max(0, ...results.map((list) => list.length));
  for (let step = 0; step < steps; step++) {
    frames.push({
      kind: 'tiles',
      state: frameState(playersAfter(step + 1)),
      placements: results.flatMap((list) => list[step]?.placement ?? []),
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

/** The boards with every tile drafted and none scored yet, or null when an online update skipped past `prev`. */
function beforeTiling(recapState: GameState, prev: GameState): PlayerState[] | null {
  if (prev.actionCounter + 1 !== recapState.actionCounter) return null;
  if (prev.phase === 'wall_choice') return prev.players;
  return recapState.lastAction && (placeDraft(prev, recapState.lastAction)?.players ?? null);
}
