import type { DraftMove, GameState, SpecialFactory, Tile, TileColor } from '../types/game';
import { chooseAIWallCol } from './ai';
import { getBoard } from './boards';
import { ALL_TILES, MAX_FLOOR_SLOTS, TILE_COLORS, WALL_SIZE } from './constants';
import {
  calculateFloorPenalty,
  canCompleteAnyRow,
  getDoubleMarkerColor,
  getLegalWallCols,
  getStandardWallCol,
  previewDraftMove,
  scoreWallPlacement,
} from './rules';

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
const TILE_KINDS = ALL_TILES.length;
const JOKER_IDX = COLORS; // 5
const FLOOR_ROW = WALL_SIZE;
const NO_COLOR = -1;
const INFINITY = 1e9;
/** Only the most promising moves are followed, so the search can look further ahead. */
const ROOT_WIDTH = 16;
const REPLY_WIDTH = 8;
/** With several opponents, assume each mostly plays for itself instead of all teaming up. */
const CROWD_REPLY_WIDTH = 2;

type FactoryDraftKind = 'normal' | 'keep' | 'split' | 'floor_shield';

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
  wall: (Tile | null)[][];
  lineColor: Int8Array;
  lineCount: Int8Array;
  lineJoker: Int8Array;
  floor: number;
  hasMarker: boolean;
  shieldReady: boolean;
  usedDouble: boolean;
  /** wallBlocked[row * COLORS + color]: true if the wall row already holds `color` (or a Joker on its Standard space). */
  wallBlocked: boolean[];
  /** legalReg[row * COLORS + color]: whether a regular tile of `color` has a legal wall col on `row`. */
  legalReg: boolean[];
  /** legalJoker[row * TILE_KINDS + tileIdx]: whether a Joker-bearing line of `tileIdx` has a legal wall col on `row`. */
  legalJoker: boolean[];
  evals: Map<number | string, SeatEval>;
}

class OutOfBudget extends Error {}

function tileToIdx(tile: Tile): number {
  return tile === 'joker' ? JOKER_IDX : TILE_COLORS.indexOf(tile);
}

function specialToDraftKind(spec: SpecialFactory | null | undefined): FactoryDraftKind {
  if (!spec) return 'normal';
  if (spec.kind === 'keep' || spec.kind === 'split' || spec.kind === 'floor_shield') {
    return spec.kind;
  }
  return 'normal';
}

class DraftSearch {
  private readonly seats: Seat[];
  private readonly sources: Int8Array[];
  private readonly factoryKinds: FactoryDraftKind[];
  private readonly shieldAvail: boolean[];
  private readonly centerIndex: number;
  private readonly hasJokers: boolean;
  private readonly hasSpecials: boolean;
  private readonly doubleMarkers: readonly TileColor[] | null;
  private readonly activeKinds: number;
  private readonly jokerBudget: number;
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

    const anyJokerOnTable =
      Boolean(state.expansions?.jokerTiles) ||
      state.factories.some((f) => f.includes('joker')) ||
      state.center.includes('joker') ||
      state.players.some(
        (p) =>
          p.patternLines.some((l) => l.color === 'joker' || (l.jokerCount ?? 0) > 0) ||
          p.wall.some((r) => r.includes('joker'))
      );
    this.hasJokers = anyJokerOnTable;
    this.activeKinds = anyJokerOnTable ? TILE_KINDS : COLORS;
    let jokersOnWalls = 0;
    if (anyJokerOnTable) {
      for (const p of state.players) {
        for (const r of p.wall) {
          for (const t of r) if (t === 'joker') jokersOnWalls++;
        }
      }
    }
    const totalJokers = state.expansions?.jokerTiles ? (state.players.length === 2 ? 5 : 10) : anyJokerOnTable ? 5 : 0;
    this.jokerBudget = anyJokerOnTable ? Math.max(0, totalJokers - jokersOnWalls) : 0;

    this.factoryKinds = state.factories.map((_, i) => specialToDraftKind(state.factorySpecials?.[i]));
    this.shieldAvail = this.factoryKinds.map((k) => k === 'floor_shield');
    this.hasSpecials =
      Boolean(state.expansions?.specialFactories) ||
      this.factoryKinds.some((k) => k !== 'normal') ||
      state.factories.some((f) => f.length > 4) ||
      state.players.some((p) => p.floorShield === 'ready');
    this.doubleMarkers =
      state.doubleMarkers && state.doubleMarkers.length > 0 ? state.doubleMarkers : null;

    this.sources = [...state.factories, state.center].map((tiles) => {
      const counts = new Int8Array(TILE_KINDS);
      for (const tile of tiles) counts[tileToIdx(tile)]++;
      this.tilesLeft += tiles.length;
      return counts;
    });

    this.seats = state.players.map((p) => ({
      score: p.score,
      wall: p.wall,
      lineColor: Int8Array.from(p.patternLines, (l) => (l.color ? tileToIdx(l.color) : NO_COLOR)),
      lineCount: Int8Array.from(p.patternLines, (l) => l.count),
      lineJoker: Int8Array.from(p.patternLines, (l) => l.jokerCount ?? (l.color === 'joker' ? l.count : 0)),
      floor: p.floor.length,
      hasMarker: p.hasFirstMarker,
      shieldReady: p.floorShield === 'ready',
      usedDouble: Boolean(p.usedDoubleMarker),
      wallBlocked: Array.from({ length: WALL_SIZE * COLORS }, (_, i) => {
        const r = Math.floor(i / COLORS);
        const c = TILE_COLORS[i % COLORS];
        if (state.variant === 'standard') {
          const col = getStandardWallCol(r, c);
          return col >= 0 && p.wall[r][col] !== null;
        }
        return p.wall[r].includes(c);
      }),
      legalReg: Array.from(
        { length: WALL_SIZE * COLORS },
        (_, i) =>
          getLegalWallCols(p.wall, state.variant, Math.floor(i / COLORS), TILE_COLORS[i % COLORS], false).length > 0
      ),
      legalJoker: Array.from(
        { length: WALL_SIZE * TILE_KINDS },
        (_, i) =>
          getLegalWallCols(p.wall, state.variant, Math.floor(i / TILE_KINDS), ALL_TILES[i % TILE_KINDS], true).length > 0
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
    const sourceIndex = Math.floor(move / 1000);
    const withJokers = Math.floor(move / 100) % 10 === 1;
    const color = Math.floor(move / 10) % 10;
    const { floor, hasMarker, shieldReady } = seat;
    const lineColor = seat.lineColor[row];
    const lineCount = seat.lineCount[row];
    const lineJoker = seat.lineJoker[row];
    const source = this.sources[sourceIndex];
    const regTaken = color === JOKER_IDX ? 0 : source[color];
    const jokerTaken = color === JOKER_IDX || withJokers ? source[JOKER_IDX] : 0;
    if (sourceIndex < this.centerIndex && this.shieldAvail[sourceIndex]) {
      seat.shieldReady = true;
    }
    this.place(seat, color, row, regTaken, jokerTaken, sourceIndex === this.centerIndex && this.markerInCenter);
    const ends = this.isEnding();
    seat.floor = floor;
    seat.hasMarker = hasMarker;
    seat.shieldReady = shieldReady;
    seat.lineColor[row] = lineColor;
    seat.lineCount[row] = lineCount;
    seat.lineJoker[row] = lineJoker;
    return ends;
  }

  packMove({ source, color, withJokers, target }: DraftMove): number {
    const sourceIndex = source.kind === 'center' ? this.centerIndex : source.index;
    const combo = withJokers && color !== 'joker' ? 100 : 0;
    return sourceIndex * 1000 + combo + tileToIdx(color) * 10 + (target.kind === 'floor' ? FLOOR_ROW : target.row);
  }

  /** Moves are packed as source * 1000 + (withJokers ? 100 : 0) + tileIdx * 10 + row, with FLOOR_ROW for the floor. */
  private toDraftMove(move: number): DraftMove {
    const source = Math.floor(move / 1000);
    const withJokers = Math.floor(move / 100) % 10 === 1;
    const color = ALL_TILES[Math.floor(move / 10) % 10];
    const row = move % 10;
    return {
      source: source === this.centerIndex ? { kind: 'center' } : { kind: 'factory', index: source },
      color,
      ...(withJokers && color !== 'joker' && { withJokers: true }),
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
    const sourceIndex = Math.floor(move / 1000);
    const withJokers = Math.floor(move / 100) % 10 === 1;
    const color = Math.floor(move / 10) % 10;
    const row = move % 10;
    const source = this.sources[sourceIndex];
    const center = this.sources[this.centerIndex];
    const isCenter = sourceIndex === this.centerIndex;

    const regTaken = color === JOKER_IDX ? 0 : source[color];
    const jokerTaken = color === JOKER_IDX || withJokers ? source[JOKER_IDX] : 0;
    const totalTaken = regTaken + jokerTaken;

    const { floor, hasMarker, shieldReady } = seat;
    const markerInCenter = this.markerInCenter;
    const lineColor = row === FLOOR_ROW ? NO_COLOR : seat.lineColor[row];
    const lineCount = row === FLOOR_ROW ? 0 : seat.lineCount[row];
    const lineJoker = row === FLOOR_ROW ? 0 : seat.lineJoker[row];

    const factoryKind = isCenter ? 'normal' : this.factoryKinds[sourceIndex];
    const consumedShield = !isCenter && this.shieldAvail[sourceIndex];
    if (consumedShield) {
      this.shieldAvail[sourceIndex] = false;
      seat.shieldReady = true;
    }

    const spill = !isCenter && factoryKind !== 'keep' ? source.slice() : null;
    const splitDestIdx =
      factoryKind === 'split' ? (sourceIndex - 1 + this.centerIndex) % this.centerIndex : -1;

    this.place(seat, color, row, regTaken, jokerTaken, isCenter && markerInCenter);

    if (color !== JOKER_IDX) source[color] = 0;
    if (color === JOKER_IDX || withJokers) source[JOKER_IDX] = 0;

    if (isCenter) {
      this.markerInCenter = false;
    } else if (factoryKind === 'keep') {
      // Leftovers stay on the factory coaster
    } else if (factoryKind === 'split') {
      const dest = this.sources[splitDestIdx];
      for (let c = 0; c < this.activeKinds; c++) {
        dest[c] += source[c];
        source[c] = 0;
      }
    } else {
      for (let c = 0; c < this.activeKinds; c++) {
        center[c] += source[c];
        source[c] = 0;
      }
    }
    this.tilesLeft -= totalTaken;

    // Running out of budget throws from here, and the half-searched position is simply abandoned
    const value = this.search((seatIndex + 1) % this.seats.length, depth, alpha, beta);

    this.tilesLeft += totalTaken;
    if (isCenter || factoryKind === 'keep') {
      if (color !== JOKER_IDX) source[color] = regTaken;
      if (color === JOKER_IDX || withJokers) source[JOKER_IDX] = jokerTaken;
    } else if (spill) {
      const targetPool = factoryKind === 'split' ? this.sources[splitDestIdx] : center;
      source.set(spill);
      for (let c = 0; c < this.activeKinds; c++) {
        const wasTaken = c === color || (withJokers && c === JOKER_IDX);
        if (!wasTaken) targetPool[c] -= spill[c];
      }
    }
    if (consumedShield) {
      this.shieldAvail[sourceIndex] = true;
    }
    this.markerInCenter = markerInCenter;
    seat.floor = floor;
    seat.hasMarker = hasMarker;
    seat.shieldReady = shieldReady;
    if (row !== FLOOR_ROW) {
      seat.lineColor[row] = lineColor;
      seat.lineCount[row] = lineCount;
      seat.lineJoker[row] = lineJoker;
    }
    return value;
  }

  private place(
    seat: Seat,
    color: number,
    row: number,
    regTaken: number,
    jokerTaken: number,
    takesMarker: boolean
  ): void {
    let toFloor = regTaken + jokerTaken;
    if (row !== FLOOR_ROW) {
      const spaceLeft = row + 1 - seat.lineCount[row];
      const placedJokers = Math.min(jokerTaken, spaceLeft);
      const placedReg = Math.min(regTaken, spaceLeft - placedJokers);
      if (placedReg > 0) {
        seat.lineColor[row] = color;
      } else if (seat.lineColor[row] === NO_COLOR) {
        seat.lineColor[row] = JOKER_IDX;
      }
      seat.lineCount[row] += placedJokers + placedReg;
      seat.lineJoker[row] += placedJokers;
      toFloor -= placedJokers + placedReg;
    }
    if (takesMarker) {
      seat.hasMarker = true;
      toFloor++;
    }
    if (seat.shieldReady && toFloor > 0) {
      seat.shieldReady = false;
      toFloor--;
    }
    seat.floor = Math.min(MAX_FLOOR_SLOTS, seat.floor + toFloor);
  }

  /** Legal moves for a seat, those that help its own board most first, cut to `width`. */
  private rankedMoves(seatIndex: number, width: number, keepTwins = false): number[] {
    const seat = this.seats[seatIndex];
    const scored: { move: number; score: number }[] = [];
    const seen = new Set<number | string>();

    for (let s = 0; s < this.sources.length; s++) {
      const source = this.sources[s];
      const isCenter = s === this.centerIndex;
      const factoryKind = isCenter ? 'normal' : this.factoryKinds[s];
      const grantsShield = !isCenter && this.shieldAvail[s];

      // Factories holding the same tiles (and same non-split special power) are the same choice
      if (!isCenter && !keepTwins && factoryKind !== 'split') {
        const tag = factoryKind === 'keep' ? 1 : grantsShield ? 2 : 0;
        let key: number | string;
        if (this.hasSpecials) {
          key = `${tag}:${source.subarray(0, this.activeKinds).join(',')}`;
        } else {
          let numKey = tag;
          for (let c = 0; c < this.activeKinds; c++) numKey = numKey * 7 + source[c];
          key = numKey;
        }
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const takesMarker = isCenter && this.markerInCenter;
      const jokersHere = this.hasJokers ? source[JOKER_IDX] : 0;

      for (let color = 0; color < this.activeKinds; color++) {
        const countHere = source[color];
        if (countHere === 0) continue;

        const maxCombo = color !== JOKER_IDX && jokersHere > 0 ? 1 : 0;
        for (let combo = 0; combo <= maxCombo; combo++) {
          const withJokers = combo === 1;
          const regTaken = color === JOKER_IDX ? 0 : countHere;
          const jokerTaken = color === JOKER_IDX || withJokers ? jokersHere : 0;

          for (let row = 0; row <= FLOOR_ROW; row++) {
            if (row !== FLOOR_ROW && !this.accepts(seat, row, color, withJokers)) continue;
            const { floor, hasMarker, shieldReady } = seat;
            const lineColor = row === FLOOR_ROW ? NO_COLOR : seat.lineColor[row];
            const lineCount = row === FLOOR_ROW ? 0 : seat.lineCount[row];
            const lineJoker = row === FLOOR_ROW ? 0 : seat.lineJoker[row];
            if (grantsShield) seat.shieldReady = true;
            this.place(seat, color, row, regTaken, jokerTaken, takesMarker);
            scored.push({
              move: s * 1000 + combo * 100 + color * 10 + row,
              score: this.evaluate(seat).ongoing,
            });
            seat.floor = floor;
            seat.hasMarker = hasMarker;
            seat.shieldReady = shieldReady;
            if (row !== FLOOR_ROW) {
              seat.lineColor[row] = lineColor;
              seat.lineCount[row] = lineCount;
              seat.lineJoker[row] = lineJoker;
            }
          }
        }
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, width).map((s) => s.move);
  }

  private accepts(seat: Seat, row: number, color: number, withJokers: boolean): boolean {
    if (seat.lineCount[row] > row) return false;
    const current = seat.lineColor[row];
    if (color === JOKER_IDX) {
      const effectiveColor = current === NO_COLOR ? JOKER_IDX : current;
      return seat.legalJoker[row * TILE_KINDS + effectiveColor];
    }
    if (seat.wallBlocked[row * COLORS + color]) return false;
    if (current !== NO_COLOR && current !== JOKER_IDX && current !== color) return false;
    const willHaveJoker = withJokers || seat.lineJoker[row] > 0;
    return willHaveJoker ? seat.legalJoker[row * TILE_KINDS + color] : seat.legalReg[row * COLORS + color];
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
    // The walls stay fixed while drafting, so the lines, floor, marker, and shield identify the position
    let key: number | string;
    if (!this.hasJokers && !this.hasSpecials) {
      let numKey = seat.floor * 2 + (seat.hasMarker ? 1 : 0);
      for (let row = 0; row < WALL_SIZE; row++) {
        numKey =
          numKey * ((row + 1) * COLORS + 1) +
          (seat.lineCount[row] ? seat.lineColor[row] * (row + 1) + seat.lineCount[row] : 0);
      }
      key = numKey;
    } else {
      let str = `${seat.floor},${seat.hasMarker ? 1 : 0},${seat.shieldReady ? 1 : 0}`;
      for (let row = 0; row < WALL_SIZE; row++) {
        str += `|${seat.lineColor[row]}:${seat.lineCount[row]}:${seat.lineJoker[row]}`;
      }
      key = str;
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
    let shieldReady = seat.shieldReady;
    let bestDoubleBonus = 0;
    let newlyTiledJokers = 0;

    // Tile the finished lines from top to bottom, as the round's end will
    for (let row = 0; row < WALL_SIZE; row++) {
      if (seat.lineCount[row] !== row + 1) continue;
      const lineColor = ALL_TILES[seat.lineColor[row]];
      const isJoker = seat.lineJoker[row] > 0 || lineColor === 'joker';
      const spot = this.bestSpot(wall, row, lineColor, isJoker);
      if (!spot) {
        let fallen = row + 1;
        if (shieldReady && fallen > 0) {
          shieldReady = false;
          fallen--;
        }
        floor = Math.min(MAX_FLOOR_SLOTS, floor + fallen);
        continue;
      }
      wall[row][spot.col] = isJoker ? 'joker' : lineColor;
      if (isJoker) newlyTiledJokers++;
      score += spot.points;
      if (this.doubleMarkers && !seat.usedDouble) {
        const mc = getDoubleMarkerColor(variant, row, spot.col, lineColor);
        if (mc && this.doubleMarkers.includes(mc) && spot.points > bestDoubleBonus) {
          bestDoubleBonus = spot.points;
        }
      }
    }
    const floorPen = calculateFloorPenalty(floor, variant);
    const rawScore = score;
    score = Math.max(0, rawScore - floorPen);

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
        if (tile !== 'joker') {
          colorCount[TILE_COLORS.indexOf(tile)]++;
        }
      }
    }

    let ending = Math.max(0, rawScore + bestDoubleBonus - floorPen);
    let ongoing =
      score +
      openSpace * w.openSpace +
      (seat.hasMarker ? w.firstPlayer : 0) +
      (bestDoubleBonus > 0 ? bestDoubleBonus * (bestDoubleBonus >= 5 ? 0.85 : 0.35) : 0);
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
      const colorIdx = seat.lineColor[row];
      const lineColor = ALL_TILES[colorIdx];
      const isJoker = seat.lineJoker[row] > 0 || lineColor === 'joker';
      const spot = this.bestSpot(wall, row, lineColor, isJoker);
      if (!spot) continue;
      const colorStep =
        isJoker || colorIdx >= COLORS
          ? 0
          : colorBonus * (w.bonusShare[colorCount[colorIdx] + 1] - w.bonusShare[colorCount[colorIdx]]);
      const bonusStep =
        colBonus * (w.bonusShare[colCount[spot.col] + 1] - w.bonusShare[colCount[spot.col]]) + colorStep;
      ongoing += (count / (row + 1)) * w.partialLine * (spot.points + bonusStep);
    }
    const remainingJokers = Math.max(0, this.jokerBudget - newlyTiledJokers);
    return { ending, ongoing, completesRow, blocked: !canCompleteAnyRow(wall, variant, remainingJokers) };
  }

  /** The space this seat's tile would go to, chosen the way the game places it. */
  private bestSpot(
    wall: (Tile | null)[][],
    row: number,
    color: Tile,
    isJoker = false
  ): { col: number; points: number } | null {
    const { variant } = this.state;
    const cols = getLegalWallCols(wall, variant, row, color, isJoker);
    if (cols.length === 0) return null;
    let col = cols[0];
    if (cols.length > 1) {
      const state = { ...this.state, players: [{ ...this.state.players[0], wall }] };
      col = chooseAIWallCol(state, 0, row, color, cols, 'master', isJoker);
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
