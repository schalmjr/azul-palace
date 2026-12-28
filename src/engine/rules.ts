import type {
  DraftMove,
  DraftSource,
  FinalBonusBreakdown,
  GameState,
  MovePreview,
  PlayerState,
  Tile,
  TileColor,
  WallVariant,
} from '../types/game';
import {
  ALL_TILES,
  MAX_FLOOR_SLOTS,
  STANDARD_WALL,
  TILE_COLORS,
  WALL_SIZE,
} from './constants';
import { getBoard, getPrintedColor } from './boards';

export function getStandardWallCol(row: number, color: TileColor): number {
  return STANDARD_WALL[row].indexOf(color);
}

/** Distinct tile types present in a tile list, in canonical ALL_TILES order. */
export function getDistinctTiles(tiles: readonly Tile[]): Tile[] {
  const seen = new Set<Tile>(tiles);
  return ALL_TILES.filter((t) => seen.has(t));
}

/**
 * Which Double-Score Marker color (if any) a wall placement at (row, col) from a pattern line
 * of `lineColor` may claim. Regular/mixed lines match their color; pure joker lines match the
 * space's printed color (if any).
 */
export function getDoubleMarkerColor(
  variant: WallVariant,
  row: number,
  col: number,
  lineColor: Tile
): TileColor | null {
  if (lineColor !== 'joker') return lineColor;
  return getPrintedColor(variant, row, col);
}

/**
 * Legal empty wall columns where a tile from a pattern line of `color` may be placed on `row`.
 * Pass `isJoker = true` when the line holds at least one Joker tile (so a Joker moves to the wall).
 */
export function getLegalWallCols(
  wall: (Tile | null)[][],
  variant: WallVariant,
  row: number,
  color: Tile,
  isJoker = false
): number[] {
  const placingJoker = isJoker || color === 'joker';

  if (variant === 'standard') {
    if (color === 'joker') {
      const cols: number[] = [];
      for (let c = 0; c < WALL_SIZE; c++) {
        if (wall[row][c] === null) cols.push(c);
      }
      return cols;
    }
    const col = getStandardWallCol(row, color);
    return col >= 0 && wall[row][col] === null ? [col] : [];
  }

  // Free placement (Gray & Crystal boards):
  // A Joker tile placed on the wall may share rows/columns with other Jokers.
  if (placingJoker) {
    const cols: number[] = [];
    for (let c = 0; c < WALL_SIZE; c++) {
      if (wall[row][c] !== null) continue;
      if (color !== 'joker') {
        const printed = getPrintedColor(variant, row, c);
        if (printed !== null && printed !== color) continue;
      }
      cols.push(c);
    }
    return cols;
  }

  // Regular colored tile on Gray/Crystal: no color repeats in a row or column,
  // and printed spaces only take their own color.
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

/** Check whether a player can place `color` (optionally with Jokers) on pattern line `row`. */
export function checkPatternLineLegality(
  player: PlayerState,
  variant: WallVariant,
  row: number,
  color: Tile,
  withJokers = false
): { legal: true } | { legal: false; reason: 'wall_has_color' | 'different_color' | 'line_full' | 'no_wall_col' } {
  const line = player.patternLines[row];
  if (!line) return { legal: false, reason: 'line_full' };

  if (line.count >= line.capacity) {
    return { legal: false, reason: 'line_full' };
  }

  if (color === 'joker') {
    // Jokers may be added to any non-full pattern line as long as the row can still place a Joker.
    const effectiveColor: Tile = line.color ?? 'joker';
    if (getLegalWallCols(player.wall, variant, row, effectiveColor, true).length === 0) {
      return { legal: false, reason: 'no_wall_col' };
    }
    return { legal: true };
  }

  // Regular color (alone or combined with Jokers):
  // Official Joker rule on Standard Wall: if a Joker occupies a color's printed space on this row,
  // you MAY NOT place tiles of that color in the corresponding pattern line anymore.
  if (variant === 'standard') {
    const stdCol = getStandardWallCol(row, color);
    if (stdCol >= 0 && player.wall[row][stdCol] !== null) {
      return { legal: false, reason: 'wall_has_color' };
    }
  } else if (player.wall[row].includes(color)) {
    return { legal: false, reason: 'wall_has_color' };
  }

  // Pattern line can hold at most one regular color (plus any number of Jokers).
  if (line.color !== null && line.color !== 'joker' && line.color !== color) {
    return { legal: false, reason: 'different_color' };
  }

  const willHaveJoker = withJokers || (line.jokerCount ?? 0) > 0;
  if (getLegalWallCols(player.wall, variant, row, color, willHaveJoker).length === 0) {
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
  wall: (Tile | null)[][],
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
export function countTilesInSource(state: GameState, source: DraftSource, color: Tile): number {
  const pool = source.kind === 'factory' ? state.factories[source.index] ?? [] : state.center;
  let count = 0;
  for (const t of pool) {
    if (t === color) count++;
  }
  return count;
}

/** Distinct tile types available in a draft source (base colors + joker if present). */
export function getAvailableColorsInSource(state: GameState, source: DraftSource): Tile[] {
  const pool = source.kind === 'factory' ? state.factories[source.index] ?? [] : state.center;
  return getDistinctTiles(pool);
}

/** Preview exact consequences of a draft move for UI ghost hints, coach explanations, and AI evaluation. */
export function previewDraftMove(state: GameState, playerIndex: number, move: DraftMove): MovePreview {
  const player = state.players[playerIndex];
  const isJokerOnly = move.color === 'joker';
  const useCombo = !isJokerOnly && Boolean(move.withJokers);
  const baseCount = countTilesInSource(state, move.source, move.color);
  const jokersInSource = countTilesInSource(state, move.source, 'joker');
  const regCount = isJokerOnly ? 0 : baseCount;
  const jokerCount = isJokerOnly ? jokersInSource : useCombo ? jokersInSource : 0;
  const tileCount = regCount + jokerCount;

  const takesFirstMarker = move.source.kind === 'center' && state.centerHasFirstMarker;
  const currentFloorLen = player.floor.length;
  const currentPenalty = calculateFloorPenalty(currentFloorLen, state.variant);
  const grantsShield =
    move.source.kind === 'factory' &&
    state.factorySpecials?.[move.source.index]?.kind === 'floor_shield';
  const hasReadyShield = player.floorShield === 'ready' || grantsShield;

  if (tileCount === 0 || (useCombo && (regCount === 0 || jokerCount === 0))) {
    return {
      tileCount: 0,
      jokerCount: 0,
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
    const shielded = hasReadyShield && incomingFloor > 0 ? 1 : 0;
    const effectiveFloor = incomingFloor - shielded;
    const addedFloor = Math.min(effectiveFloor, MAX_FLOOR_SLOTS - currentFloorLen);
    const discardedOverflow = Math.max(0, effectiveFloor - addedFloor);
    const nextPenalty = calculateFloorPenalty(currentFloorLen + addedFloor, state.variant);
    return {
      tileCount,
      jokerCount,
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
  const leg = checkPatternLineLegality(player, state.variant, row, move.color, useCombo);
  if (!leg.legal) {
    return {
      tileCount,
      jokerCount,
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
  const placedJokers = Math.min(jokerCount, spaceLeft);
  const placedRegular = Math.min(regCount, spaceLeft - placedJokers);
  const placedOnLine = placedJokers + placedRegular;
  const overflowTiles = Math.max(0, tileCount - placedOnLine);
  const incomingFloor = overflowTiles + (takesFirstMarker ? 1 : 0);
  const shielded = hasReadyShield && incomingFloor > 0 ? 1 : 0;
  const effectiveFloor = incomingFloor - shielded;
  const addedFloor = Math.min(effectiveFloor, MAX_FLOOR_SLOTS - currentFloorLen);
  const discardedOverflow = Math.max(0, effectiveFloor - addedFloor);
  const nextPenalty = calculateFloorPenalty(currentFloorLen + addedFloor, state.variant);
  const completesLine = line.count + placedOnLine === line.capacity;

  let estimatedWallPoints = 0;
  if (completesLine) {
    // Project wall points accounting for any ALREADY-completed rows above this row!
    const simWall = player.wall.map((r) => [...r]);
    for (let r = 0; r < row; r++) {
      const upper = player.patternLines[r];
      if (upper.color && upper.count === upper.capacity) {
        const upperIsJoker = (upper.jokerCount ?? 0) > 0 || upper.color === 'joker';
        const cols = getLegalWallCols(simWall, state.variant, r, upper.color, upperIsJoker);
        if (cols.length > 0) {
          const points = cols.map((c) => scoreWallPlacement(simWall, r, c, state.variant).points);
          simWall[r][cols[points.indexOf(Math.max(...points))]] = upperIsJoker ? 'joker' : upper.color;
        }
      }
    }
    const willHaveJoker = (line.jokerCount ?? 0) + placedJokers > 0;
    const effectiveColor: Tile =
      placedRegular > 0
        ? move.color
        : line.color && line.color !== 'joker'
          ? line.color
          : 'joker';
    const cols = getLegalWallCols(simWall, state.variant, row, effectiveColor, willHaveJoker);
    if (cols.length > 0) {
      estimatedWallPoints = Math.max(...cols.map((c) => scoreWallPlacement(simWall, row, c, state.variant).points));
    }
  }

  return {
    tileCount,
    jokerCount,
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
    const hasJoker = colors.includes('joker');
    for (const color of colors) {
      for (let row = 0; row < WALL_SIZE; row++) {
        if (checkPatternLineLegality(player, state.variant, row, color, false).legal) {
          moves.push({ source, color, target: { kind: 'line', row } });
        }
      }
      // Floor is ALWAYS a legal destination
      moves.push({ source, color, target: { kind: 'floor' } });

      // Joker combo: take all tiles of this base color + all Jokers from the same source
      if (hasJoker && color !== 'joker') {
        for (let row = 0; row < WALL_SIZE; row++) {
          if (checkPatternLineLegality(player, state.variant, row, color, true).legal) {
            moves.push({ source, color, withJokers: true, target: { kind: 'line', row } });
          }
        }
        moves.push({ source, color, withJokers: true, target: { kind: 'floor' } });
      }
    }
  }

  return moves;
}

export function isDraftingPhaseComplete(state: GameState): boolean {
  return state.center.length === 0 && state.factories.every((f) => f.length === 0);
}

export function countCompletedRows(wall: (Tile | null)[][]): number {
  let count = 0;
  for (let r = 0; r < WALL_SIZE; r++) {
    if (wall[r].every((cell) => cell !== null)) count++;
  }
  return count;
}

export function countCompletedCols(wall: (Tile | null)[][]): number {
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

/** Base colors with all 5 tiles placed on the wall. Jokers never count toward any color set. */
export function getCompletedColors(wall: (Tile | null)[][]): TileColor[] {
  const counts: Record<TileColor, number> = { blue: 0, yellow: 0, red: 0, black: 0, teal: 0 };
  for (let r = 0; r < WALL_SIZE; r++) {
    for (let c = 0; c < WALL_SIZE; c++) {
      const tile = wall[r][c];
      if (tile && tile !== 'joker') counts[tile]++;
    }
  }
  return TILE_COLORS.filter((color) => counts[color] >= WALL_SIZE);
}

export function hasCompletedAnyRow(wall: (Tile | null)[][]): boolean {
  return countCompletedRows(wall) > 0;
}

/**
 * Whether the row's empty spaces can still be filled cleanly (distinct colors + up to `jokerBudget` jokers).
 * Walls only fill up, so a no is final when no Jokers remain outside walls.
 */
export function canCompleteRow(
  wall: (Tile | null)[][],
  variant: WallVariant,
  row: number,
  jokerBudget = 0
): boolean {
  const emptyCols: number[] = [];
  for (let c = 0; c < WALL_SIZE; c++) {
    if (wall[row][c] === null) emptyCols.push(c);
  }
  if (emptyCols.length === 0) return true;
  if (jokerBudget >= emptyCols.length) return true;

  const missingColors = TILE_COLORS.filter((color) => !wall[row].includes(color));
  const legalByColor = new Map<TileColor, number[]>();
  for (const color of missingColors) {
    legalByColor.set(color, getLegalWallCols(wall, variant, row, color));
  }

  const fits = (idx: number, usedColors: TileColor[], jokersLeft: number): boolean => {
    if (idx === emptyCols.length) return true;
    const col = emptyCols[idx];
    for (const color of missingColors) {
      if (!usedColors.includes(color) && legalByColor.get(color)!.includes(col)) {
        if (fits(idx + 1, [...usedColors, color], jokersLeft)) return true;
      }
    }
    if (jokersLeft > 0) {
      return fits(idx + 1, usedColors, jokersLeft - 1);
    }
    return false;
  };
  return fits(0, [], jokerBudget);
}

export function canCompleteAnyRow(
  wall: (Tile | null)[][],
  variant: WallVariant,
  jokerBudget = 0
): boolean {
  return wall.some((_, row) => canCompleteRow(wall, variant, row, jokerBudget));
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
