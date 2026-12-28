import type {
  DraftMove,
  DraftSource,
  FinalBonusBreakdown,
  GameState,
  MovePreview,
  PlayerState,
  TileColor,
  WallVariant,
} from '../types/game';
import {
  MAX_FLOOR_SLOTS,
  STANDARD_WALL,
  TILE_COLORS,
  WALL_SIZE,
} from './constants';
import { getBoard, getPrintedColor } from './boards';

export function getStandardWallCol(row: number, color: TileColor): number {
  return STANDARD_WALL[row].indexOf(color);
}

/** Legal empty wall columns where `color` may be placed on `row` for the active board variant. */
export function getLegalWallCols(
  wall: (TileColor | null)[][],
  variant: WallVariant,
  row: number,
  color: TileColor
): number[] {
  if (variant === 'standard') {
    const col = getStandardWallCol(row, color);
    return col >= 0 && wall[row][col] === null ? [col] : [];
  }
  // Free placement: no color repeats in a row or column, and printed spaces only take their own color
  if (wall[row].includes(color)) return [];
  const cols: number[] = [];
  for (let c = 0; c < WALL_SIZE; c++) {
    if (wall[row][c] !== null) continue;
    const printed = getPrintedColor(variant, row, c);
    if (printed !== null && printed !== color) continue;
    let colHasColor = false;
    for (let r = 0; r < WALL_SIZE; r++) {
      if (wall[r][c] === color) {
        colHasColor = true;
        break;
      }
    }
    if (!colHasColor) cols.push(c);
  }
  return cols;
}

/** Check whether a player can place `color` on pattern line `row`, returning an exact reason if not. */
export function checkPatternLineLegality(
  player: PlayerState,
  variant: WallVariant,
  row: number,
  color: TileColor
): { legal: true } | { legal: false; reason: 'wall_has_color' | 'different_color' | 'line_full' | 'no_wall_col' } {
  const line = player.patternLines[row];
  if (!line) return { legal: false, reason: 'line_full' };

  if (player.wall[row].includes(color)) {
    return { legal: false, reason: 'wall_has_color' };
  }
  if (line.count >= line.capacity) {
    return { legal: false, reason: 'line_full' };
  }
  if (line.color !== null && line.color !== color) {
    return { legal: false, reason: 'different_color' };
  }
  if (getLegalWallCols(player.wall, variant, row, color).length === 0) {
    return { legal: false, reason: 'no_wall_col' };
  }
  return { legal: true };
}

/**
 * Exact official Azul adjacency scoring when placing a tile at (row, col) on `wall`,
 * doubled on the printed spaces of the Crystal Mosaic x2 board.
 * Assumes `wall[row][col]` is now occupied (or counts it as placed).
 */
export function scoreWallPlacement(
  wall: (TileColor | null)[][],
  row: number,
  col: number,
  variant: WallVariant
): { horizontalRun: number; verticalRun: number; points: number; doubled: boolean } {
  let left = 0;
  for (let c = col - 1; c >= 0 && wall[row][c] !== null; c--) left++;
  let right = 0;
  for (let c = col + 1; c < WALL_SIZE && wall[row][c] !== null; c++) right++;
  const horizontalRun = 1 + left + right;

  let up = 0;
  for (let r = row - 1; r >= 0 && wall[r][col] !== null; r--) up++;
  let down = 0;
  for (let r = row + 1; r < WALL_SIZE && wall[r][col] !== null; r++) down++;
  const verticalRun = 1 + up + down;

  let points = 1;
  if (horizontalRun > 1 && verticalRun > 1) {
    points = horizontalRun + verticalRun;
  } else if (horizontalRun > 1) {
    points = horizontalRun;
  } else if (verticalRun > 1) {
    points = verticalRun;
  }

  const { printedMultiplier } = getBoard(variant);
  const doubled = printedMultiplier === 2 && getPrintedColor(variant, row, col) !== null;

  return { horizontalRun, verticalRun, points: doubled ? points * 2 : points, doubled };
}

/** Total floor penalty (returned as a positive integer to subtract from score). */
export function calculateFloorPenalty(floorLength: number, variant: WallVariant): number {
  const count = Math.min(Math.max(0, floorLength), MAX_FLOOR_SLOTS);
  const { floorPenalties } = getBoard(variant);
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.abs(floorPenalties[i]);
  }
  return total;
}

/** Count how many tiles of `color` exist in the specified draft source. */
export function countTilesInSource(state: GameState, source: DraftSource, color: TileColor): number {
  const pool = source.kind === 'factory' ? state.factories[source.index] ?? [] : state.center;
  let count = 0;
  for (const t of pool) {
    if (t === color) count++;
  }
  return count;
}

/** Distinct colors available in a draft source. */
export function getAvailableColorsInSource(state: GameState, source: DraftSource): TileColor[] {
  const pool = source.kind === 'factory' ? state.factories[source.index] ?? [] : state.center;
  const seen = new Set<TileColor>();
  for (const t of pool) seen.add(t);
  return TILE_COLORS.filter((c) => seen.has(c));
}

/** Preview exact consequences of a draft move for UI ghost hints, coach explanations, and AI evaluation. */
export function previewDraftMove(state: GameState, playerIndex: number, move: DraftMove): MovePreview {
  const player = state.players[playerIndex];
  const tileCount = countTilesInSource(state, move.source, move.color);
  const takesFirstMarker = move.source.kind === 'center' && state.centerHasFirstMarker;
  const currentFloorLen = player.floor.length;
  const currentPenalty = calculateFloorPenalty(currentFloorLen, state.variant);

  if (tileCount === 0) {
    return {
      tileCount: 0,
      placedOnLine: 0,
      overflowToFloor: 0,
      discardedOverflow: 0,
      takesFirstMarker,
      completesLine: false,
      estimatedWallPoints: 0,
      floorPenaltyDelta: 0,
      legal: false,
    };
  }

  if (move.target.kind === 'floor') {
    const incomingFloor = tileCount + (takesFirstMarker ? 1 : 0);
    const addedFloor = Math.min(incomingFloor, MAX_FLOOR_SLOTS - currentFloorLen);
    const discardedOverflow = Math.max(0, incomingFloor - addedFloor);
    const nextPenalty = calculateFloorPenalty(currentFloorLen + addedFloor, state.variant);
    return {
      tileCount,
      placedOnLine: 0,
      overflowToFloor: tileCount,
      discardedOverflow,
      takesFirstMarker,
      completesLine: false,
      estimatedWallPoints: 0,
      floorPenaltyDelta: nextPenalty - currentPenalty,
      legal: true,
    };
  }

  const row = move.target.row;
  const leg = checkPatternLineLegality(player, state.variant, row, move.color);
  if (!leg.legal) {
    return {
      tileCount,
      placedOnLine: 0,
      overflowToFloor: 0,
      discardedOverflow: 0,
      takesFirstMarker,
      completesLine: false,
      estimatedWallPoints: 0,
      floorPenaltyDelta: 0,
      legal: false,
      illegalReason: leg.reason,
    };
  }

  const line = player.patternLines[row];
  const spaceLeft = line.capacity - line.count;
  const placedOnLine = Math.min(tileCount, spaceLeft);
  const overflowTiles = Math.max(0, tileCount - placedOnLine);
  const incomingFloor = overflowTiles + (takesFirstMarker ? 1 : 0);
  const addedFloor = Math.min(incomingFloor, MAX_FLOOR_SLOTS - currentFloorLen);
  const discardedOverflow = Math.max(0, incomingFloor - addedFloor);
  const nextPenalty = calculateFloorPenalty(currentFloorLen + addedFloor, state.variant);
  const completesLine = line.count + placedOnLine === line.capacity;

  let estimatedWallPoints = 0;
  if (completesLine) {
    // Project wall points accounting for any ALREADY-completed rows above this row!
    const simWall = player.wall.map((r) => [...r]);
    for (let r = 0; r < row; r++) {
      const upper = player.patternLines[r];
      if (upper.color && upper.count === upper.capacity) {
        const cols = getLegalWallCols(simWall, state.variant, r, upper.color);
        if (cols.length > 0) {
          // Which space the player will choose is unknown, so assume the one worth most now
          const points = cols.map((c) => scoreWallPlacement(simWall, r, c, state.variant).points);
          simWall[r][cols[points.indexOf(Math.max(...points))]] = upper.color;
        }
      }
    }
    const cols = getLegalWallCols(simWall, state.variant, row, move.color);
    if (cols.length > 0) {
      estimatedWallPoints = Math.max(...cols.map((c) => scoreWallPlacement(simWall, row, c, state.variant).points));
    }
  }

  return {
    tileCount,
    placedOnLine,
    overflowToFloor: overflowTiles,
    discardedOverflow,
    takesFirstMarker,
    completesLine,
    estimatedWallPoints,
    floorPenaltyDelta: nextPenalty - currentPenalty,
    legal: true,
  };
}

/** Enumerate all legal draft moves for `playerIndex` during the drafting phase. */
export function getLegalDraftMoves(state: GameState, playerIndex = state.activePlayerIndex): DraftMove[] {
  if (state.phase !== 'drafting') return [];
  const player = state.players[playerIndex];
  const moves: DraftMove[] = [];

  const sources: DraftSource[] = [];
  for (let i = 0; i < state.factories.length; i++) {
    if (state.factories[i].length > 0) sources.push({ kind: 'factory', index: i });
  }
  if (state.center.length > 0) {
    sources.push({ kind: 'center' });
  }

  for (const source of sources) {
    const colors = getAvailableColorsInSource(state, source);
    for (const color of colors) {
      for (let row = 0; row < WALL_SIZE; row++) {
        if (checkPatternLineLegality(player, state.variant, row, color).legal) {
          moves.push({ source, color, target: { kind: 'line', row } });
        }
      }
      // Floor is ALWAYS a legal destination
      moves.push({ source, color, target: { kind: 'floor' } });
    }
  }

  return moves;
}

export function isDraftingPhaseComplete(state: GameState): boolean {
  return state.center.length === 0 && state.factories.every((f) => f.length === 0);
}

export function countCompletedRows(wall: (TileColor | null)[][]): number {
  let count = 0;
  for (let r = 0; r < WALL_SIZE; r++) {
    if (wall[r].every((cell) => cell !== null)) count++;
  }
  return count;
}

export function countCompletedCols(wall: (TileColor | null)[][]): number {
  let count = 0;
  for (let c = 0; c < WALL_SIZE; c++) {
    let full = true;
    for (let r = 0; r < WALL_SIZE; r++) {
      if (wall[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) count++;
  }
  return count;
}

export function getCompletedColors(wall: (TileColor | null)[][]): TileColor[] {
  const counts: Record<TileColor, number> = { blue: 0, yellow: 0, red: 0, black: 0, teal: 0 };
  for (let r = 0; r < WALL_SIZE; r++) {
    for (let c = 0; c < WALL_SIZE; c++) {
      const tile = wall[r][c];
      if (tile) counts[tile]++;
    }
  }
  return TILE_COLORS.filter((color) => counts[color] >= WALL_SIZE);
}

export function hasCompletedAnyRow(wall: (TileColor | null)[][]): boolean {
  return countCompletedRows(wall) > 0;
}

/**
 * Whether the row's empty spaces can still take the colors it lacks, one each. Walls only fill up, so a no is final.
 * That includes a pattern line stuck with a color that has no space left: its row lacks that color for good.
 */
export function canCompleteRow(wall: (TileColor | null)[][], variant: WallVariant, row: number): boolean {
  const options = TILE_COLORS.filter((color) => !wall[row].includes(color)).map((color) =>
    getLegalWallCols(wall, variant, row, color)
  );
  const fits = (next: number, taken: number[]): boolean =>
    next === options.length || options[next].some((col) => !taken.includes(col) && fits(next + 1, [...taken, col]));
  return fits(0, []);
}

export function canCompleteAnyRow(wall: (TileColor | null)[][], variant: WallVariant): boolean {
  return wall.some((_, row) => canCompleteRow(wall, variant, row));
}

/** Whether the match ends after the round in the recap, counting the rare case of no tiles left to deal. */
export function isFinalRecap(state: GameState): boolean {
  if (!state.lastRoundRecap) return false;
  return state.lastRoundRecap.triggersGameEnd || (state.bag.length === 0 && state.lid.length === 0);
}

export function calculateFinalBonuses(
  player: PlayerState,
  playerIndex: number,
  variant: WallVariant
): FinalBonusBreakdown {
  const board = getBoard(variant);
  const completedRows = countCompletedRows(player.wall);
  const completedCols = countCompletedCols(player.wall);
  const completedColors = getCompletedColors(player.wall);
  const rowBonus = completedRows * board.rowBonus;
  const colBonus = completedCols * board.colBonus;
  const colorBonus = completedColors.length * board.colorBonus;
  return {
    playerIndex,
    wallScore: player.score,
    completedRows,
    rowBonus,
    completedCols,
    colBonus,
    completedColors,
    colorBonus,
    totalScore: player.score + rowBonus + colBonus + colorBonus,
  };
}

/** Final standings: highest score first, ties broken by completed rows. */
export function rankFinalScores(bonuses: FinalBonusBreakdown[]): FinalBonusBreakdown[] {
  return [...bonuses].sort((a, b) => b.totalScore - a.totalScore || b.completedRows - a.completedRows);
}

/** Official Azul winner resolution: highest score, tiebreaker = most completed horizontal rows. */
export function determineWinners(players: PlayerState[]): number[] {
  let bestScore = -1;
  let bestRows = -1;
  let winners: number[] = [];

  for (let i = 0; i < players.length; i++) {
    const score = players[i].score;
    const rows = countCompletedRows(players[i].wall);
    if (score > bestScore || (score === bestScore && rows > bestRows)) {
      bestScore = score;
      bestRows = rows;
      winners = [i];
    } else if (score === bestScore && rows === bestRows) {
      winners.push(i);
    }
  }

  return winners;
}
