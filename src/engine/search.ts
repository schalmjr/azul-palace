import type { DraftMove, GameState, TileColor } from '../types/game';
import { chooseAIWallCol } from './ai';
import { getBoard } from './boards';
import { MAX_FLOOR_SLOTS, TILE_COLORS, WALL_SIZE } from './constants';
import { calculateFloorPenalty, canCompleteAnyRow, getLegalWallCols, previewDraftMove, scoreWallPlacement } from './rules';

/**
 * Look-ahead search for the Master AI and the Coach.
 *
 * Drafting has no hidden information: once factories are dealt, the rest of the round depends only
 * on the players. So the search plays out real move sequences, and judges the boards it reaches by
 * tiling the walls and estimating what the unfinished work is worth. It never reads the bag, which
 * no player can see.
 */

export interface SearchLimits {
  /** Positions to examine. A fixed count gives the same move on every device. */
  maxNodes: number;
  /** Safety stop for slow devices. */
  maxMs?: number;
}

export interface SearchResult {
  move: DraftMove;
  /** Expected final lead over the strongest opponent, in points. */
  value: number;
  depth: number;
  nodes: number;
}

export interface RankedMove {
  move: DraftMove;
  score: number;
}

/** Estimated worth of unfinished work, tuned by playing versions of the AI against each other. */
const WEIGHTS = {
  /** Share of a column or color bonus already earned with 0 to 5 of its tiles on the wall. */
  bonusShare: [0, 0.08, 0.22, 0.44, 0.72, 1],
  /** Share of a line's wall points credited while the line is only partly filled. */
  partialLine: 0.55,
  /** Going first next round. */
  firstPlayer: 1.1,
  /** Share of the extra points neighbors would give a tile in each open wall space. */
  openSpace: 0.5,
  /** Extra worth of winning by any margin once the game is certain to end. */
  win: 12,
};

/** Enough to see how a match that ends this round will finish, in a few milliseconds. */
const ENDING_CHECK_LIMITS: SearchLimits = { maxNodes: 2_000 };

const COLORS = TILE_COLORS.length;
const FLOOR_ROW = WALL_SIZE;
const NO_COLOR = -1;
const INFINITY = 1e9;
/** Only the most promising moves are followed, so the search can look further ahead. */
const ROOT_WIDTH = 16;
const REPLY_WIDTH = 8;
/** With several opponents, assume each mostly plays for itself instead of all teaming up. */
const CROWD_REPLY_WIDTH = 2;

interface SeatEval {
  /** Final score if the game ends with this round. */
  ending: number;
  /** Estimated final score if the game goes on. */
  ongoing: number;
  completesRow: boolean;
  /** The wall can never complete a row. The match ends once this is true for everyone. */
  blocked: boolean;
}

interface Seat {
  score: number;
  wall: (TileColor | null)[][];
  lineColor: Int8Array;
  lineCount: Int8Array;
  floor: number;
  hasMarker: boolean;
  /** legal[row * COLORS + color]: whether the wall still accepts the color on that row. */
  legal: boolean[];
  evals: Map<number, SeatEval>;
}

class OutOfBudget extends Error {}

class DraftSearch {
  private readonly seats: Seat[];
  private readonly sources: Int8Array[];
  private readonly centerIndex: number;
  private markerInCenter: boolean;
  private tilesLeft = 0;
  private nodes = 0;
  private readonly deadline: number;
  private readonly me: number;

  constructor(
    private readonly state: GameState,
    private readonly limits: SearchLimits
  ) {
    this.me = state.activePlayerIndex;
    this.deadline = limits.maxMs === undefined ? Infinity : performance.now() + limits.maxMs;
    this.markerInCenter = state.centerHasFirstMarker;
    this.centerIndex = state.factories.length;
    this.sources = [...state.factories, state.center].map((tiles) => {
      const counts = new Int8Array(COLORS);
      for (const tile of tiles) counts[TILE_COLORS.indexOf(tile)]++;
      this.tilesLeft += tiles.length;
      return counts;
    });
    this.seats = state.players.map((p) => ({
      score: p.score,
      wall: p.wall,
      lineColor: Int8Array.from(p.patternLines, (l) => (l.color ? TILE_COLORS.indexOf(l.color) : NO_COLOR)),
      lineCount: Int8Array.from(p.patternLines, (l) => l.count),
      floor: p.floor.length,
      hasMarker: p.hasFirstMarker,
      legal: Array.from(
        { length: WALL_SIZE * COLORS },
        (_, i) =>
          getLegalWallCols(p.wall, state.variant, Math.floor(i / COLORS), TILE_COLORS[i % COLORS]).length > 0
      ),
      evals: new Map(),
    }));
  }

  /** Find the best move, among those that `allowed` accepts if given. */
  run(allowed?: (move: number) => boolean): SearchResult | null {
    let ranked = this.rankedMoves(this.me, allowed ? Infinity : ROOT_WIDTH);
    if (allowed) ranked = ranked.filter(allowed).slice(0, ROOT_WIDTH);
    if (ranked.length === 0) return null;
    let best = { move: ranked[0], value: 0, depth: 0 };

    try {
      for (let depth = 1; depth <= this.tilesLeft; depth++) {
        // The last best move goes first, so even an unfinished pass can only improve on it
        let alpha = -INFINITY;
        for (const move of ranked) {
          const value = this.after(this.me, move, depth - 1, alpha, INFINITY);
          if (value > alpha) {
            alpha = value;
            best = { move, value, depth };
          }
        }
        ranked = [best.move, ...ranked.filter((m) => m !== best.move)];
        if (ranked.length === 1) break;
      }
    } catch (err) {
      if (!(err instanceof OutOfBudget)) throw err;
    }
    return { move: this.toDraftMove(best.move), value: best.value, depth: best.depth, nodes: this.nodes };
  }

  /** Score every legal move to the same depth. Slower than `run`, which skips moves that cannot win. */
  rankAll(): RankedMove[] {
    const moves = this.rankedMoves(this.me, Infinity, true);
    let scores = moves.map(() => 0);
    try {
      for (let depth = 1; depth <= this.tilesLeft; depth++) {
        scores = moves.map((move) => this.after(this.me, move, depth - 1, -INFINITY, INFINITY));
      }
    } catch (err) {
      if (!(err instanceof OutOfBudget)) throw err;
    }
    return moves.map((move, i) => ({ move: this.toDraftMove(move), score: scores[i] })).sort((a, b) => b.score - a.score);
  }

  /** Expected final lead after one move, looking as far ahead as the limits allow. */
  valueOf(move: number): number {
    let value = 0;
    try {
      for (let depth = 0; depth < this.tilesLeft; depth++) value = this.after(this.me, move, depth, -INFINITY, INFINITY);
    } catch (err) {
      if (!(err instanceof OutOfBudget)) throw err;
    }
    return value;
  }

  /** Whether this move is the one that ends the match: by completing the first row, or by blocking the last one. */
  endsMatch(move: number): boolean {
    const row = move % 10;
    if (row === FLOOR_ROW || this.isEnding()) return false;
    const seat = this.seats[this.me];
    const sourceIndex = Math.floor(move / 100);
    const color = Math.floor(move / 10) % 10;
    const { floor, hasMarker } = seat;
    const lineColor = seat.lineColor[row];
    const lineCount = seat.lineCount[row];
    this.place(seat, color, row, this.sources[sourceIndex][color], sourceIndex === this.centerIndex && this.markerInCenter);
    const ends = this.isEnding();
    seat.floor = floor;
    seat.hasMarker = hasMarker;
    seat.lineColor[row] = lineColor;
    seat.lineCount[row] = lineCount;
    return ends;
  }

  packMove({ source, color, target }: DraftMove): number {
    const sourceIndex = source.kind === 'center' ? this.centerIndex : source.index;
    return sourceIndex * 100 + TILE_COLORS.indexOf(color) * 10 + (target.kind === 'floor' ? FLOOR_ROW : target.row);
  }

  /** Moves are packed as source * 100 + color * 10 + row, with FLOOR_ROW for the floor. */
  private toDraftMove(move: number): DraftMove {
    const source = Math.floor(move / 100);
    const row = move % 10;
    return {
      source: source === this.centerIndex ? { kind: 'center' } : { kind: 'factory', index: source },
      color: TILE_COLORS[Math.floor(move / 10) % 10],
      target: row === FLOOR_ROW ? { kind: 'floor' } : { kind: 'line', row },
    };
  }

  /** The active player maximizes the lead of `me`; every opponent minimizes it. */
  private search(seatIndex: number, depth: number, alpha: number, beta: number): number {
    if (++this.nodes > this.limits.maxNodes) throw new OutOfBudget();
    if ((this.nodes & 255) === 0 && performance.now() > this.deadline) throw new OutOfBudget();
    if (depth === 0 || this.tilesLeft === 0) return this.lead();

    const crowded = this.seats.length > 2 && seatIndex !== this.me;
    const moves = this.rankedMoves(seatIndex, crowded ? CROWD_REPLY_WIDTH : REPLY_WIDTH);
    if (seatIndex === this.me) {
      let best = -INFINITY;
      for (const move of moves) {
        best = Math.max(best, this.after(seatIndex, move, depth - 1, Math.max(alpha, best), beta));
        if (best >= beta) break;
      }
      return best;
    }
    let best = INFINITY;
    for (const move of moves) {
      best = Math.min(best, this.after(seatIndex, move, depth - 1, alpha, Math.min(beta, best)));
      if (best <= alpha) break;
    }
    return best;
  }

  /** Make a move, search the position it leads to, and take the move back. */
  private after(seatIndex: number, move: number, depth: number, alpha: number, beta: number): number {
    const seat = this.seats[seatIndex];
    const sourceIndex = Math.floor(move / 100);
    const color = Math.floor(move / 10) % 10;
    const row = move % 10;
    const source = this.sources[sourceIndex];
    const center = this.sources[this.centerIndex];
    const isCenter = sourceIndex === this.centerIndex;
    const taken = source[color];

    const { floor, hasMarker } = seat;
    const markerInCenter = this.markerInCenter;
    const lineColor = row === FLOOR_ROW ? NO_COLOR : seat.lineColor[row];
    const lineCount = row === FLOOR_ROW ? 0 : seat.lineCount[row];
    const spill = isCenter ? null : source.slice();

    this.place(seat, color, row, taken, isCenter && markerInCenter);
    source[color] = 0;
    if (isCenter) {
      this.markerInCenter = false;
    } else {
      for (let c = 0; c < COLORS; c++) {
        center[c] += source[c];
        source[c] = 0;
      }
    }
    this.tilesLeft -= taken;

    // Running out of budget throws from here, and the half-searched position is simply abandoned
    const value = this.search((seatIndex + 1) % this.seats.length, depth, alpha, beta);

    this.tilesLeft += taken;
    if (spill) {
      source.set(spill);
      for (let c = 0; c < COLORS; c++) if (c !== color) center[c] -= spill[c];
    } else {
      source[color] = taken;
    }
    this.markerInCenter = markerInCenter;
    seat.floor = floor;
    seat.hasMarker = hasMarker;
    if (row !== FLOOR_ROW) {
      seat.lineColor[row] = lineColor;
      seat.lineCount[row] = lineCount;
    }
    return value;
  }

  private place(seat: Seat, color: number, row: number, taken: number, takesMarker: boolean): void {
    let toFloor = taken;
    if (row !== FLOOR_ROW) {
      const placed = Math.min(taken, row + 1 - seat.lineCount[row]);
      seat.lineColor[row] = color;
      seat.lineCount[row] += placed;
      toFloor -= placed;
    }
    if (takesMarker) {
      seat.hasMarker = true;
      toFloor++;
    }
    seat.floor = Math.min(MAX_FLOOR_SLOTS, seat.floor + toFloor);
  }

  /** Legal moves for a seat, those that help its own board most first, cut to `width`. */
  private rankedMoves(seatIndex: number, width: number, keepTwins = false): number[] {
    const seat = this.seats[seatIndex];
    const scored: { move: number; score: number }[] = [];
    const seen = new Set<number>();

    for (let s = 0; s < this.sources.length; s++) {
      const source = this.sources[s];
      const isCenter = s === this.centerIndex;
      // Factories holding the same tiles are the same choice
      if (!isCenter && !keepTwins) {
        let key = 0;
        for (let c = 0; c < COLORS; c++) key = key * 5 + source[c];
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const takesMarker = isCenter && this.markerInCenter;
      for (let color = 0; color < COLORS; color++) {
        const taken = source[color];
        if (taken === 0) continue;
        for (let row = 0; row <= FLOOR_ROW; row++) {
          if (row !== FLOOR_ROW && !this.accepts(seat, row, color)) continue;
          const { floor, hasMarker } = seat;
          const lineColor = seat.lineColor[row];
          const lineCount = seat.lineCount[row];
          this.place(seat, color, row, taken, takesMarker);
          scored.push({ move: s * 100 + color * 10 + row, score: this.evaluate(seat).ongoing });
          seat.floor = floor;
          seat.hasMarker = hasMarker;
          if (row !== FLOOR_ROW) {
            seat.lineColor[row] = lineColor;
            seat.lineCount[row] = lineCount;
          }
        }
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, width).map((s) => s.move);
  }

  private accepts(seat: Seat, row: number, color: number): boolean {
    const current = seat.lineColor[row];
    return (
      seat.lineCount[row] <= row && (current === NO_COLOR || current === color) && seat.legal[row * COLORS + color]
    );
  }

  /** Whether the lines filled so far already make this the last round. */
  private isEnding(): boolean {
    const evals = this.seats.map((seat) => this.evaluate(seat));
    return evals.some((e) => e.completesRow) || evals.every((e) => e.blocked);
  }

  /** How far `me` is ahead of the strongest opponent if the round stopped here. */
  private lead(): number {
    const evals = this.seats.map((seat) => this.evaluate(seat));
    const ends = this.isEnding();
    let rival = -INFINITY;
    evals.forEach((e, i) => {
      if (i !== this.me) rival = Math.max(rival, ends ? e.ending : e.ongoing);
    });
    const mine = ends ? evals[this.me].ending : evals[this.me].ongoing;
    return mine - rival + (ends ? Math.sign(mine - rival) * WEIGHTS.win : 0);
  }

  private evaluate(seat: Seat): SeatEval {
    // The walls stay fixed while drafting, so the lines, floor and marker identify the position
    let key = seat.floor * 2 + (seat.hasMarker ? 1 : 0);
    for (let row = 0; row < WALL_SIZE; row++) {
      key = key * ((row + 1) * COLORS + 1) + (seat.lineCount[row] ? seat.lineColor[row] * (row + 1) + seat.lineCount[row] : 0);
    }
    let result = seat.evals.get(key);
    if (!result) {
      result = this.computeEval(seat);
      seat.evals.set(key, result);
    }
    return result;
  }

  private computeEval(seat: Seat): SeatEval {
    const w = WEIGHTS;
    const { variant } = this.state;
    const { rowBonus, colBonus, colorBonus } = getBoard(variant);
    const wall = seat.wall.map((r) => [...r]);
    let score = seat.score;
    let floor = seat.floor;

    // Tile the finished lines from top to bottom, as the round's end will
    for (let row = 0; row < WALL_SIZE; row++) {
      if (seat.lineCount[row] !== row + 1) continue;
      const color = TILE_COLORS[seat.lineColor[row]];
      const spot = this.bestSpot(wall, row, color);
      if (!spot) {
        floor = Math.min(MAX_FLOOR_SLOTS, floor + row + 1);
        continue;
      }
      wall[row][spot.col] = color;
      score += spot.points;
    }
    score = Math.max(0, score - calculateFloorPenalty(floor, variant));

    const colCount = new Int8Array(WALL_SIZE);
    const rowCount = new Int8Array(WALL_SIZE);
    const colorCount = new Int8Array(COLORS);
    let openSpace = 0;
    for (let row = 0; row < WALL_SIZE; row++) {
      for (let col = 0; col < WALL_SIZE; col++) {
        const tile = wall[row][col];
        if (tile === null) {
          openSpace += scoreWallPlacement(wall, row, col, variant).points - 1;
          continue;
        }
        colCount[col]++;
        rowCount[row]++;
        colorCount[TILE_COLORS.indexOf(tile)]++;
      }
    }

    let ending = score;
    let ongoing = score + openSpace * w.openSpace + (seat.hasMarker ? w.firstPlayer : 0);
    let completesRow = false;
    for (let i = 0; i < WALL_SIZE; i++) {
      if (rowCount[i] === WALL_SIZE) {
        completesRow = true;
        ending += rowBonus;
        ongoing += rowBonus;
      }
      if (colCount[i] === WALL_SIZE) ending += colBonus;
      if (colorCount[i] === WALL_SIZE) ending += colorBonus;
      ongoing += colBonus * w.bonusShare[colCount[i]];
      ongoing += colorBonus * w.bonusShare[colorCount[i]];
    }

    for (let row = 0; row < WALL_SIZE; row++) {
      const count = seat.lineCount[row];
      if (count === 0 || count === row + 1) continue;
      const color = seat.lineColor[row];
      const spot = this.bestSpot(wall, row, TILE_COLORS[color]);
      if (!spot) continue;
      const bonusStep =
        colBonus * (w.bonusShare[colCount[spot.col] + 1] - w.bonusShare[colCount[spot.col]]) +
        colorBonus * (w.bonusShare[colorCount[color] + 1] - w.bonusShare[colorCount[color]]);
      ongoing += (count / (row + 1)) * w.partialLine * (spot.points + bonusStep);
    }
    return { ending, ongoing, completesRow, blocked: !canCompleteAnyRow(wall, variant) };
  }

  /** The space this seat's tile would go to, chosen the way the game places it. */
  private bestSpot(
    wall: (TileColor | null)[][],
    row: number,
    color: TileColor
  ): { col: number; points: number } | null {
    const { variant } = this.state;
    const cols = getLegalWallCols(wall, variant, row, color);
    if (cols.length === 0) return null;
    let col = cols[0];
    if (cols.length > 1) {
      const state = { ...this.state, players: [{ ...this.state.players[0], wall }] };
      col = chooseAIWallCol(state, 0, row, color, cols, 'master');
    }
    return { col, points: scoreWallPlacement(wall, row, col, variant).points };
  }
}

/**
 * Find the active player's strongest draft move by looking several turns ahead. A player who is
 * losing leaves it to the others to end the match, since they may not see it or may slip up.
 */
export function searchBestMove(state: GameState, limits: SearchLimits): SearchResult | null {
  if (state.phase !== 'drafting') return null;
  const best = new DraftSearch(state, limits).run();
  if (!best || best.value >= 0) return best;
  // A search that ran out of budget cannot be used again, so look again with a fresh one
  const search = new DraftSearch(state, { ...limits, maxMs: limits.maxMs && limits.maxMs / 2 });
  if (!search.endsMatch(search.packMove(best.move))) return best;
  return search.run((move) => !search.endsMatch(move)) ?? best;
}

/** Whether a move is the one that ends the match, in a loss once the rest of the round is played. */
export function endsInLoss(state: GameState, move: DraftMove): boolean {
  if (state.phase !== 'drafting' || move.target.kind === 'floor') return false;
  // Only a finished line changes the wall
  if (!previewDraftMove(state, state.activePlayerIndex, move).completesLine) return false;
  const search = new DraftSearch(state, ENDING_CHECK_LIMITS);
  const packed = search.packMove(move);
  return search.endsMatch(packed) && search.valueOf(packed) < 0;
}

/**
 * Every legal draft move for the active player with its score, best first. A score is the expected
 * final lead over the strongest opponent in points, so two scores differ by what a move costs.
 */
export function rankMoves(state: GameState, limits: SearchLimits = { maxNodes: 12_000 }): RankedMove[] {
  return state.phase === 'drafting' ? new DraftSearch(state, limits).rankAll() : [];
}
