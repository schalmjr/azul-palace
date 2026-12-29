import {
  DUEL_BONUS_CHIPS_PER_ROUND,
  DUEL_BROKEN_SLOT_PENALTIES,
  DUEL_COLORS,
  DUEL_FIRST_PLAYER_PENALTY,
  DUEL_GRID_SIZE,
  DUEL_MAX_BROKEN_SLOTS,
  evaluateScoringTablet,
  getCeilingSpace,
  getCeilingTile,
} from './plates';
import type {
  DuelAction,
  DuelColor,
  DuelFactory,
  DuelFinalBreakdown,
  DuelGameState,
  DuelPlayer,
} from './types';

/**
 * Count how many tiles of `color` are immediately collectible from the Moon (Night) side
 * across all 5 factories:
 * - Large Factory (index 0): ALL tiles of `color` on its unstacked Moon side.
 * - Small Factories (indices 1..4): ALL contiguous matching tiles at the TOP of each LIFO stack.
 */
export function getMoonAccessibleCount(factories: readonly DuelFactory[], color: DuelColor): number {
  let total = 0;
  for (const f of factories) {
    if (f.isLarge) {
      for (const t of f.moon) {
        if (t === color) total++;
      }
    } else {
      for (let i = f.moon.length - 1; i >= 0; i--) {
        if (f.moon[i] === color) total++;
        else break;
      }
    }
  }
  return total;
}

/** Distinct colors currently collectible from the Moon side across all 5 factories. */
export function getMoonAvailableColors(factories: readonly DuelFactory[]): DuelColor[] {
  return DUEL_COLORS.filter((c) => getMoonAccessibleCount(factories, c) > 0);
}

/**
 * Columns (0..5) in `rowIndex` where `color` can legally be placed onto an existing Dome-Plate
 * (empty matching-color space OR empty 'joker' space).
 */
export function getValidTilingColumns(player: DuelPlayer, rowIndex: number, color: DuelColor): number[] {
  const cols: number[] = [];
  for (let c = 0; c < DUEL_GRID_SIZE; c++) {
    if (getCeilingTile(player, rowIndex, c) !== null) continue;
    const space = getCeilingSpace(player, rowIndex, c);
    if (space === color || space === 'joker') {
      cols.push(c);
    }
  }
  return cols;
}

/** True when all 3 Dome-Plates covering `rowIndex` have already been placed on the player's ceiling. */
export function isDomeRowComplete(player: DuelPlayer, rowIndex: number): boolean {
  const domeRow = Math.floor(rowIndex / 2);
  return (
    player.domes[domeRow * 3] !== null &&
    player.domes[domeRow * 3 + 1] !== null &&
    player.domes[domeRow * 3 + 2] !== null
  );
}

/**
 * Check if `player` can place drafted tiles of `color` onto pattern line `lineIndex` (0..5).
 * Official Azul Duel rule:
 * - Line must not be full (`count < capacity`).
 * - Line must either be empty OR already hold `color`.
 * - Note: unlike Classic Azul, duplicate colors ARE allowed in a ceiling row!
 *   If all 3 Dome-Plates for that row are already placed AND no empty matching/joker space exists in that row,
 *   placing into that line is disallowed so you don't trap tiles permanently.
 */
export function canPlaceOnDuelLine(player: DuelPlayer, lineIndex: number, color: DuelColor): boolean {
  const line = player.lines[lineIndex];
  if (!line || line.count >= line.capacity) return false;
  if (line.color !== null && line.color !== color) return false;
  if (isDomeRowComplete(player, lineIndex) && getValidTilingColumns(player, lineIndex, color).length === 0) {
    return false;
  }
  return true;
}

/** Compute orthogonal placement points (classic Azul adjacency) when placing at `(row, col)`. */
export function computeDuelPlacementScore(player: DuelPlayer, row: number, col: number): number {
  let horiz = 1;
  for (let c = col - 1; c >= 0 && getCeilingTile(player, row, c) !== null; c--) horiz++;
  for (let c = col + 1; c < DUEL_GRID_SIZE && getCeilingTile(player, row, c) !== null; c++) horiz++;

  let vert = 1;
  for (let r = row - 1; r >= 0 && getCeilingTile(player, r, col) !== null; r--) vert++;
  for (let r = row + 1; r < DUEL_GRID_SIZE && getCeilingTile(player, r, col) !== null; r++) vert++;

  if (horiz === 1 && vert === 1) return 1;
  return (horiz > 1 ? horiz : 0) + (vert > 1 ? vert : 0);
}

/**
 * Determine whether `player`'s collected Bonus Chips can supply `missingCount` missing tiles
 * for a started pattern line of `color` (2 matching chips = 1 tile, or any 3 chips = 1 tile).
 * Returns the exact indices of chips to spend if possible, else `null`.
 */
export function findBonusChipsToComplete(
  bonusChips: readonly DuelColor[],
  lineColor: DuelColor,
  missingCount: number
): number[] | null {
  if (missingCount <= 0) return [];
  const matchingIdx: number[] = [];
  const otherIdx: number[] = [];
  bonusChips.forEach((c, idx) => {
    if (c === lineColor) matchingIdx.push(idx);
    else otherIdx.push(idx);
  });

  const used: number[] = [];
  let remaining = missingCount;

  // Prefer spending 2 matching chips per missing tile first (cheaper than 3 any)
  while (remaining > 0 && matchingIdx.length >= 2) {
    used.push(matchingIdx.pop()!, matchingIdx.pop()!);
    remaining--;
  }

  // Remaining pool of all unused chips for 3-for-1 wild substitution
  const pool = [...otherIdx, ...matchingIdx];
  while (remaining > 0 && pool.length >= 3) {
    used.push(pool.pop()!, pool.pop()!, pool.pop()!);
    remaining--;
  }

  return remaining === 0 ? used : null;
}

/** Cumulative penalty for `brokenCount` broken tiles (slots 0..3 -> -1, -2, -3, -4 -> max -10). */
export function computeBrokenTilePenalty(brokenCount: number): number {
  let pen = 0;
  const capped = Math.min(brokenCount, DUEL_MAX_BROKEN_SLOTS);
  for (let i = 0; i < capped; i++) {
    pen += DUEL_BROKEN_SLOT_PENALTIES[i];
  }
  return pen;
}

/** Total round-end penalty for a player (broken tiles + separate -2 for First Player token). */
export function computeRoundPenalty(player: DuelPlayer): number {
  return (
    computeBrokenTilePenalty(player.brokenTiles.length) +
    (player.hasFirstPlayerToken ? DUEL_FIRST_PLAYER_PENALTY : 0)
  );
}

/** Enumerate all legal Phase 1 actions for the active player. */
export function getLegalDuelActions(state: DuelGameState): DuelAction[] {
  if (state.phase !== 'play') return [];
  const player = state.players[state.currentPlayerIndex];
  if (player.passed) return [];

  const actions: DuelAction[] = [];

  // 1. Draft from Sun side of any Factory
  state.factories.forEach((f, factoryIndex) => {
    if (f.sun.length === 0) return;
    const colors = Array.from(new Set(f.sun));
    for (const color of colors) {
      for (let line = 0; line < player.lines.length; line++) {
        if (canPlaceOnDuelLine(player, line, color)) {
          actions.push({ kind: 'draft_sun', factoryIndex, color, targetLine: line });
        }
      }
      actions.push({ kind: 'draft_sun', factoryIndex, color, targetLine: 'broken' });
    }
  });

  // 2. Draft from Moon side across all Factories
  for (const color of getMoonAvailableColors(state.factories)) {
    for (let line = 0; line < player.lines.length; line++) {
      if (canPlaceOnDuelLine(player, line, color)) {
        actions.push({ kind: 'draft_moon', color, targetLine: line });
      }
    }
    actions.push({ kind: 'draft_moon', color, targetLine: 'broken' });
  }

  // 3. Take a revealed Bonus Chip (up to 2 per round)
  if (player.bonusTakenThisRound < DUEL_BONUS_CHIPS_PER_ROUND) {
    state.factories.forEach((f, factoryIndex) => {
      if (!f.isLarge && f.bonusRevealed && f.bonusChip !== null) {
        actions.push({ kind: 'take_bonus_chip', factoryIndex });
      }
    });
  }

  // 4. Draft a Dome-Plate (2 per round in Rounds 1..4)
  const hasOpenDomeSlot = player.domes.some((d) => d === null);
  if (player.domeTokensLeft > 0 && hasOpenDomeSlot) {
    state.domeMarket.forEach((plate, marketIndex) => {
      if (plate !== null) {
        actions.push({ kind: 'claim_dome_market', marketIndex });
      }
    });
    if (state.domeDeck.length > 0 && player.score >= 1) {
      actions.push({ kind: 'claim_dome_deck' });
    }
  }

  // 5. Official rule: you may only pass if you have spent your Dome-Plate tokens (or no domes available)
  //    AND no mandatory tiles remain OR you choose to pass after domes are placed!
  //    Specifically in Azul Duel, players must draft their 2 dome plates during Rounds 1-4 before passing.
  const canStillDraftDome =
    player.domeTokensLeft > 0 &&
    hasOpenDomeSlot &&
    (state.domeMarket.some((d) => d !== null) || (state.domeDeck.length > 0 && player.score >= 1));

  if (!canStillDraftDome) {
    actions.push({ kind: 'pass' });
  }

  return actions;
}

/** Final score breakdown for a player after Round 5. */
export function computeDuelFinalBreakdown(
  state: DuelGameState,
  player: DuelPlayer
): DuelFinalBreakdown {
  const tablets = state.scoringTablets.map((tabletId) => ({
    tabletId,
    points: evaluateScoringTablet(player, tabletId),
  }));
  const tabletTotal = tablets.reduce((sum, t) => sum + t.points, 0);
  const total = Math.max(0, player.score + tabletTotal);

  return {
    playerId: player.id,
    inGameScore: player.score,
    tablets,
    tabletTotal,
    total,
    hasFirstPlayerToken: player.hasFirstPlayerToken,
  };
}

/**
 * Conservation invariant for all 65 colored tiles!
 * (Special tiles are separate from the 65 colored tiles and are excluded from this count.)
 */
export function countTotalDuelColoredTiles(state: DuelGameState): number {
  let total = state.bag.length + state.tower.length;
  for (const f of state.factories) {
    total += f.sun.length + f.moon.length;
  }
  if (state.pendingStack) {
    total += state.pendingStack.leftovers.length;
  }
  for (const p of state.players) {
    total += p.brokenTiles.length;
    for (const line of p.lines) {
      total += line.count;
    }
    for (const dome of p.domes) {
      if (!dome) continue;
      for (const tile of dome.tiles) {
        if (tile !== null && tile !== 'special') total++;
      }
    }
  }
  return total;
}
