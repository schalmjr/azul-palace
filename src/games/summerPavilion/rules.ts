import {
  getSpaceCost,
  getWildColorForRound,
  SP_ALL_STARS,
  SP_BONUS_SPACES,
  SP_BONUSES_BY_SLOT,
  SP_NUMBER_COMPLETE_BONUS,
  SP_STAR_COMPLETE_BONUS,
  SP_TILE_COLORS,
} from './board';
import type {
  SpBoardSide,
  SpBonusSpaceDef,
  SpCompletedStarBonus,
  SpDraftMove,
  SpFinalBreakdown,
  SpGameState,
  SpPlaceMove,
  SpPlayer,
  SpStarId,
  SpTileColor,
} from './types';

/** Count tiles of each color in a list. */
export function countTileColors(tiles: readonly SpTileColor[]): Record<SpTileColor, number> {
  const counts: Record<SpTileColor, number> = {
    purple: 0,
    green: 0,
    orange: 0,
    yellow: 0,
    blue: 0,
    red: 0,
  };
  for (const t of tiles) counts[t]++;
  return counts;
}

/**
 * Compute all legal Phase 1 draft moves in the current state.
 * Official rules:
 * - Pick all tiles of ONE non-wild color from any non-empty Factory or the Center.
 *   (If 1+ wild tiles are also present on that same Factory/Center, you MUST also take exactly 1 wild tile.)
 * - Only if a Factory or the Center contains EXCLUSIVELY wild tiles may you pick the wild color,
 *   taking exactly 1 wild tile.
 */
export function getLegalDraftMoves(state: SpGameState): SpDraftMove[] {
  if (state.phase !== 'draft') return [];
  const wild = getWildColorForRound(state.round);
  const moves: SpDraftMove[] = [];

  state.factories.forEach((tiles, factoryIndex) => {
    if (tiles.length === 0) return;
    const nonWildColors = new Set<SpTileColor>();
    let hasWild = false;
    for (const t of tiles) {
      if (t === wild) hasWild = true;
      else nonWildColors.add(t);
    }
    if (nonWildColors.size > 0) {
      for (const color of nonWildColors) {
        moves.push({ source: 'factory', factoryIndex, color });
      }
    } else if (hasWild) {
      moves.push({ source: 'factory', factoryIndex, color: wild });
    }
  });

  if (state.center.length > 0) {
    const nonWildColors = new Set<SpTileColor>();
    let hasWild = false;
    for (const t of state.center) {
      if (t === wild) hasWild = true;
      else nonWildColors.add(t);
    }
    if (nonWildColors.size > 0) {
      for (const color of nonWildColors) {
        moves.push({ source: 'center', color });
      }
    } else if (hasWild) {
      moves.push({ source: 'center', color: wild });
    }
  }

  return moves;
}

/** Preview exact tiles acquired & first-player penalty for a Phase 1 draft move. */
export function previewDraftOutcome(
  state: SpGameState,
  move: SpDraftMove
): {
  taken: SpTileColor[];
  extraWildTaken: boolean;
  takesFirstPlayerToken: boolean;
  firstPlayerPenalty: number;
} {
  const wild = getWildColorForRound(state.round);
  const sourceTiles =
    move.source === 'factory' ? (state.factories[move.factoryIndex ?? -1] ?? []) : state.center;

  const taken: SpTileColor[] = [];
  let extraWildTaken = false;

  if (move.color === wild) {
    // Only legal when source contains exclusively wild tiles -> take exactly 1 wild
    if (sourceTiles.includes(wild)) {
      taken.push(wild);
    }
  } else {
    for (const t of sourceTiles) {
      if (t === move.color) taken.push(t);
    }
    if (sourceTiles.includes(wild)) {
      taken.push(wild);
      extraWildTaken = true;
    }
  }

  const takesFirstPlayerToken = move.source === 'center' && state.centerHasFirstPlayerToken;
  const firstPlayerPenalty = takesFirstPlayerToken ? taken.length : 0;

  return { taken, extraWildTaken, takesFirstPlayerToken, firstPlayerPenalty };
}

/**
 * Determine which tile colors are legally allowed to be placed onto a star on A-side or B-side.
 *
 * A-side (Colored):
 * - Colored stars accept ONLY their own color.
 * - Center star accepts any color not already placed in the center star (6 distinct colors).
 *
 * B-side (Monochrome):
 * - Empty star (0 tiles): accepts ANY of the 6 colors.
 * - 1 tile placed (color C): accepts C (committing to single-color C star) OR any color != C (committing to multicolor star).
 * - 2+ tiles placed of the SAME color C: single-color star -> accepts ONLY C.
 * - 2+ tiles placed of DIFFERENT colors: multicolor star -> accepts any color not yet present in this star.
 */
type SpStarType = SpTileColor | 'multicolor';
const SP_STAR_TYPES: readonly SpStarType[] = [...SP_TILE_COLORS, 'multicolor'];

/** Which of the 7 star types (6 single colors + 1 multicolor) a monochrome star can still become. */
function possibleMonochromeTypes(slots: readonly (SpTileColor | null)[]): SpStarType[] {
  const placed = slots.filter((t): t is SpTileColor => t !== null);
  if (placed.length === 0) return [...SP_STAR_TYPES];
  const distinct = new Set(placed);
  if (placed.length === 1) return [placed[0], 'multicolor'];
  if (distinct.size === 1) return [placed[0]];
  return ['multicolor'];
}

/** Whether all 7 monochrome stars still admit a 1-to-1 assignment to the 6 single colors + 1 multicolor star. */
function canAssignMonochromeStars(
  allStars: Record<SpStarId, readonly (SpTileColor | null)[]>,
  override?: { starId: SpStarId; extraColor: SpTileColor }
): boolean {
  const options = SP_ALL_STARS.map((id) => {
    const slots = allStars[id];
    const effective = override && override.starId === id ? [...slots, override.extraColor] : slots;
    return possibleMonochromeTypes(effective);
  });
  // Order most-constrained stars first so DFS finishes in a handful of steps
  options.sort((a, b) => a.length - b.length);
  const used = new Set<SpStarType>();
  const dfs = (idx: number): boolean => {
    if (idx === options.length) return true;
    for (const t of options[idx]) {
      if (used.has(t)) continue;
      used.add(t);
      if (dfs(idx + 1)) return true;
      used.delete(t);
    }
    return false;
  };
  return dfs(0);
}

export function getAllowedColorsForStar(
  boardSide: SpBoardSide,
  starId: SpStarId,
  slots: readonly (SpTileColor | null)[],
  allStars?: Record<SpStarId, readonly (SpTileColor | null)[]>
): SpTileColor[] {
  const placed = slots.filter((t): t is SpTileColor => t !== null);
  if (placed.length >= 6) return [];

  if (boardSide === 'colored') {
    if (starId === 'center') {
      const used = new Set(placed);
      return SP_TILE_COLORS.filter((c) => !used.has(c));
    }
    return [starId];
  }

  // Monochrome B-side: local star constraints first
  let localAllowed: SpTileColor[];
  if (placed.length <= 1) {
    localAllowed = [...SP_TILE_COLORS];
  } else {
    const distinct = new Set(placed);
    localAllowed = distinct.size === 1 ? [placed[0]] : SP_TILE_COLORS.filter((c) => !distinct.has(c));
  }

  if (!allStars) return localAllowed;
  return localAllowed.filter((color) => canAssignMonochromeStars(allStars, { starId, extraColor: color }));
}

/** Identify what kind of star a monochrome/colored star currently is (for UI badges & final scoring). */
export function getStarMode(
  boardSide: SpBoardSide,
  starId: SpStarId,
  slots: readonly (SpTileColor | null)[]
): 'open' | 'multicolor' | SpTileColor {
  if (boardSide === 'colored') {
    return starId === 'center' ? 'multicolor' : starId;
  }
  const placed = slots.filter((t): t is SpTileColor => t !== null);
  if (placed.length === 0) return 'open';
  const distinct = new Set(placed);
  if (placed.length === 1) return 'open'; // Could still become single-color OR multicolor!
  return distinct.size === 1 ? placed[0] : 'multicolor';
}

/**
 * Valid wild counts for paying `cost` tiles to place 1 tile of `tileColor`.
 * Official rules:
 * - If `tileColor === wildColor`, you simply need `counts[wildColor] >= cost` (wildCount = cost).
 * - Otherwise, you need at least 1 tile of `tileColor` (`baseCount >= 1`), and `baseCount + wildCount = cost`,
 *   where `1 <= baseCount <= counts[tileColor]` and `0 <= wildCount <= counts[wildColor]`.
 *   Therefore: `minWild = Math.max(0, cost - counts[tileColor])`, `maxWild = Math.min(cost - 1, counts[wildColor])`.
 */
export function getValidWildCounts(
  poolCounts: Record<SpTileColor, number>,
  tileColor: SpTileColor,
  wildColor: SpTileColor,
  cost: number
): number[] {
  if (tileColor === wildColor) {
    return poolCounts[wildColor] >= cost ? [cost] : [];
  }
  if (poolCounts[tileColor] < 1) return [];
  const minWild = Math.max(0, cost - poolCounts[tileColor]);
  const maxWild = Math.min(cost - 1, poolCounts[wildColor]);
  if (minWild > maxWild) return [];
  const options: number[] = [];
  for (let w = minWild; w <= maxWild; w++) {
    options.push(w);
  }
  return options;
}

/**
 * Immediate points scored when placing a tile into `slotIndex` of a 6-slot star ring.
 * Official rule: 1 point for the placed tile + 1 point for each tile connected to it
 * along adjacent spaces on the same star (contiguous connected component on C_6 -> 1..6 pts).
 */
export function scoreStarPlacement(slots: readonly (SpTileColor | null)[], slotIndex: number): number {
  let count = 1;
  // Walk clockwise
  for (let step = 1; step < 6; step++) {
    const idx = (slotIndex + step) % 6;
    if (slots[idx] !== null) count++;
    else break;
  }
  if (count === 6) return 6;
  // Walk counter-clockwise
  for (let step = 1; step < 6; step++) {
    const idx = (slotIndex - step + 6) % 6;
    if (slots[idx] !== null) count++;
    else break;
  }
  return Math.min(6, count);
}

/**
 * Return all bonus spaces (Pillars, Statues, Windows) that become completely surrounded
 * by placing a tile at `(starId, slotIndex)` (excluding any already claimed).
 */
export function findNewlySurroundedBonuses(
  player: SpPlayer,
  starId: SpStarId,
  slotIndex: number
): SpBonusSpaceDef[] {
  const touching = SP_BONUSES_BY_SLOT[`${starId}:${slotIndex}`] ?? [];
  const claimed = new Set(player.claimedBonuses);
  const triggered: SpBonusSpaceDef[] = [];

  for (const bonus of touching) {
    if (claimed.has(bonus.id)) continue;
    const allCovered = bonus.adjacent.every((ref) => {
      if (ref.starId === starId && ref.slotIndex === slotIndex) return true;
      return player.stars[ref.starId][ref.slotIndex] !== null;
    });
    if (allCovered) triggered.push(bonus);
  }

  return triggered;
}

/**
 * Check if a specific placement move is legal for `player` in `state`.
 */
export function isLegalPlacement(state: SpGameState, player: SpPlayer, move: SpPlaceMove): boolean {
  if (state.phase !== 'place' || player.passed) return false;
  const slots = player.stars[move.starId];
  if (!slots || move.slotIndex < 0 || move.slotIndex > 5) return false;
  if (slots[move.slotIndex] !== null) return false;

  const allowedColors = getAllowedColorsForStar(state.boardSide, move.starId, slots, player.stars);
  if (!allowedColors.includes(move.tileColor)) return false;

  const cost = getSpaceCost(state.boardSide, move.starId, move.slotIndex);
  const wild = getWildColorForRound(state.round);
  const counts = countTileColors(player.pool);
  const validWilds = getValidWildCounts(counts, move.tileColor, wild, cost);
  return validWilds.includes(move.wildCount);
}

/**
 * Enumerate all legal placements for `player`.
 * By default returns one entry per `(starId, slotIndex, tileColor, wildCount)` combination;
 * pass `minWildOnly = true` to get only the minimum-wild payment option per `(starId, slotIndex, tileColor)`
 * (ideal for UI slot highlighting and fast AI search!).
 */
export function getLegalPlacements(
  state: SpGameState,
  player: SpPlayer,
  minWildOnly = false
): SpPlaceMove[] {
  if (state.phase !== 'place' || player.passed) return [];
  const wild = getWildColorForRound(state.round);
  const counts = countTileColors(player.pool);
  const moves: SpPlaceMove[] = [];

  for (const starId of SP_ALL_STARS) {
    const slots = player.stars[starId];
    const allowedColors = getAllowedColorsForStar(state.boardSide, starId, slots, player.stars);
    if (allowedColors.length === 0) continue;

    for (let slotIndex = 0; slotIndex < 6; slotIndex++) {
      if (slots[slotIndex] !== null) continue;
      const cost = getSpaceCost(state.boardSide, starId, slotIndex);
      for (const tileColor of allowedColors) {
        const validWilds = getValidWildCounts(counts, tileColor, wild, cost);
        if (validWilds.length === 0) continue;
        if (minWildOnly) {
          moves.push({ starId, slotIndex, tileColor, wildCount: validWilds[0] });
        } else {
          for (const wildCount of validWilds) {
            moves.push({ starId, slotIndex, tileColor, wildCount });
          }
        }
      }
    }
  }

  return moves;
}

/** Check if a player has at least one legal placement in Phase 2. */
export function hasAnyLegalPlacement(state: SpGameState, player: SpPlayer): boolean {
  return getLegalPlacements(state, player, true).length > 0;
}

/** Compute end-of-game scoring breakdown for one player. */
export function computeFinalBreakdown(boardSide: SpBoardSide, player: SpPlayer): SpFinalBreakdown {
  const completedStars: SpCompletedStarBonus[] = [];

  for (const starId of SP_ALL_STARS) {
    const slots = player.stars[starId];
    if (slots.every((t) => t !== null)) {
      const placed = slots as SpTileColor[];
      const distinct = new Set(placed);
      const kind: 'multicolor' | SpTileColor = distinct.size === 1 ? placed[0] : 'multicolor';
      completedStars.push({
        starId,
        kind,
        points: SP_STAR_COMPLETE_BONUS[kind],
      });
    }
  }

  const completedNumbers: { value: 1 | 2 | 3 | 4; points: number }[] = [];
  for (const val of [1, 2, 3, 4] as const) {
    const allSevenCovered = SP_ALL_STARS.every((starId) => {
      const slots = player.stars[starId];
      for (let idx = 0; idx < 6; idx++) {
        if (getSpaceCost(boardSide, starId, idx) === val) {
          return slots[idx] !== null;
        }
      }
      return false;
    });
    if (allSevenCovered) {
      completedNumbers.push({ value: val, points: SP_NUMBER_COMPLETE_BONUS[val] });
    }
  }

  const starBonusTotal = completedStars.reduce((sum, s) => sum + s.points, 0);
  const numberBonusTotal = completedNumbers.reduce((sum, n) => sum + n.points, 0);
  const unusedCornerPenalty = player.cornerStorage.length + player.pool.length;

  const total = Math.max(1, player.score + starBonusTotal + numberBonusTotal - unusedCornerPenalty);

  return {
    playerId: player.id,
    inGameScore: player.score,
    completedStars,
    completedNumbers,
    unusedCornerPenalty,
    total,
  };
}

/** Total tiles accounted for across the entire Summer Pavilion state (invariant: always 132). */
export function countTotalSpTiles(state: SpGameState): number {
  let total = state.bag.length + state.tower.length + state.center.length;
  for (const f of state.factories) total += f.length;
  for (const s of state.supply) {
    if (s !== null) total++;
  }
  for (const p of state.players) {
    total += p.pool.length + p.cornerStorage.length;
    for (const starId of SP_ALL_STARS) {
      for (const t of p.stars[starId]) {
        if (t !== null) total++;
      }
    }
  }
  return total;
}

/** Helper to check how many spaces of a bonus are currently filled (for UI progress rings). */
export function getBonusProgress(player: SpPlayer, bonusId: string): { filled: number; total: number; claimed: boolean } {
  const def = SP_BONUS_SPACES.find((b) => b.id === bonusId);
  if (!def) return { filled: 0, total: 0, claimed: false };
  const filled = def.adjacent.filter((ref) => player.stars[ref.starId][ref.slotIndex] !== null).length;
  return {
    filled,
    total: def.adjacent.length,
    claimed: player.claimedBonuses.includes(bonusId),
  };
}
