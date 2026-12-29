import {
  getActivePattern,
  SINTRA_BROKEN_PENALTIES,
  SINTRA_COLORS,
  SINTRA_ORNAMENT_PAIRS,
  SINTRA_ORNAMENT_POINTS,
  SINTRA_WINDOW_VALUES,
} from './strips';
import type {
  SintraBoardSide,
  SintraColor,
  SintraFinalBreakdown,
  SintraGameState,
  SintraMove,
  SintraPlayer,
  SintraStripState,
} from './types';

/** Index of the leftmost non-removed strip for `player`, or -1 if all 8 strips are completed & removed. */
export function getLeftmostActiveStrip(player: SintraPlayer): number {
  return player.strips.findIndex((s) => !s.removed);
}

/** Whether `player` can spend their turn to reset their Glazier back to their leftmost active strip. */
export function canResetGlazier(player: SintraPlayer): boolean {
  const leftmost = getLeftmostActiveStrip(player);
  if (leftmost === -1) return false;
  return player.glazierPos > leftmost;
}

/**
 * Count how many empty spaces on `strip` can legally hold panes of `color`
 * (matching color spaces + gray 'wild' spaces).
 */
export function countMatchingOpenSlots(strip: SintraStripState, color: SintraColor): number {
  if (strip.removed) return 0;
  const pattern = getActivePattern(strip);
  let count = 0;
  for (let i = 0; i < pattern.length; i++) {
    if (strip.slots[i] !== null) continue;
    if (pattern[i] === color || pattern[i] === 'wild') count++;
  }
  return count;
}

/**
 * Return indices of empty slots on `strip` that should be filled by `count` panes of `color`.
 * Prefers exact color-matching slots first, then 'wild' spaces (so wilds stay free when possible!).
 */
export function selectSlotsToFill(strip: SintraStripState, color: SintraColor, count: number): number[] {
  if (strip.removed || count <= 0) return [];
  const pattern = getActivePattern(strip);
  const exact: number[] = [];
  const wilds: number[] = [];
  for (let i = 0; i < pattern.length; i++) {
    if (strip.slots[i] !== null) continue;
    if (pattern[i] === color) exact.push(i);
    else if (pattern[i] === 'wild') wilds.push(i);
  }
  return [...exact, ...wilds].slice(0, count);
}

/**
 * Reachable columns (`c >= glazierPos`, not removed) that have at least 1 empty space accepting `color`.
 */
export function getReachableColumnsForColor(player: SintraPlayer, color: SintraColor): number[] {
  const cols: number[] = [];
  for (let c = player.glazierPos; c < player.strips.length; c++) {
    if (countMatchingOpenSlots(player.strips[c], color) > 0) {
      cols.push(c);
    }
  }
  return cols;
}

/** Current round's bonus color (top pane on the round indicator). */
export function getRoundBonusColor(state: SintraGameState): SintraColor | null {
  return state.roundIndicator[0] ?? null;
}

/**
 * Score earned immediately when Palace Window `colIndex` receives a pane:
 * printed value of `colIndex` PLUS printed value of every column `k > colIndex` that already holds >= 1 pane!
 */
export function computeCascadingWindowScore(player: SintraPlayer, colIndex: number): number {
  let pts = SINTRA_WINDOW_VALUES[colIndex];
  for (let k = colIndex + 1; k < player.windows.length; k++) {
    if (player.windows[k].top !== null || player.windows[k].bottom !== null) {
      pts += SINTRA_WINDOW_VALUES[k];
    }
  }
  return pts;
}

/**
 * Enumerate every legal move for the active player in `phase === 'play'`.
 * Official rules:
 * - Action A: pick all panes of one color from any Factory or Center, and place on ANY reachable column
 *   (`c >= glazierPos`) that has >= 1 matching/wild empty space.
 *   Only if NO reachable column can accept even 1 pane of that color may you target `'floor'` (all broken).
 * - Action B: `reset_glazier` if `glazierPos > leftmostActiveStrip`.
 */
export function getLegalSintraMoves(state: SintraGameState): SintraMove[] {
  if (state.phase !== 'play') return [];
  const player = state.players[state.currentPlayerIndex];
  const moves: SintraMove[] = [];

  if (canResetGlazier(player)) {
    moves.push({ kind: 'reset_glazier' });
  }

  // Factory sources
  state.factories.forEach((tiles, factoryIndex) => {
    if (tiles.length === 0) return;
    const colors = new Set<SintraColor>(tiles);
    for (const color of colors) {
      const reachable = getReachableColumnsForColor(player, color);
      if (reachable.length > 0) {
        for (const col of reachable) {
          moves.push({ kind: 'draft', source: 'factory', factoryIndex, color, targetColumn: col });
        }
      } else {
        moves.push({ kind: 'draft', source: 'factory', factoryIndex, color, targetColumn: 'floor' });
      }
    }
  });

  // Center source
  if (state.center.length > 0) {
    const colors = new Set<SintraColor>(state.center);
    for (const color of colors) {
      const reachable = getReachableColumnsForColor(player, color);
      if (reachable.length > 0) {
        for (const col of reachable) {
          moves.push({ kind: 'draft', source: 'center', color, targetColumn: col });
        }
      } else {
        moves.push({ kind: 'draft', source: 'center', color, targetColumn: 'floor' });
      }
    }
  }

  return moves;
}

/** Preview exact outcome of placing `draftCount` panes of `color` onto `targetColumn` (for UI & AI). */
export function previewDraftPlacement(
  state: SintraGameState,
  player: SintraPlayer,
  source: 'factory' | 'center',
  color: SintraColor,
  draftCount: number,
  targetColumn: number | 'floor'
): {
  placedCount: number;
  brokenCount: number;
  takesFirstPlayerToken: boolean;
  totalBrokenSteps: number;
  completesStrip: boolean;
  roundBonusPoints: number;
  windowPoints: number;
} {
  const takesFirstPlayerToken = source === 'center' && state.centerHasFirstPlayerToken;
  const tokenStep = takesFirstPlayerToken ? 1 : 0;

  if (targetColumn === 'floor') {
    return {
      placedCount: 0,
      brokenCount: draftCount,
      takesFirstPlayerToken,
      totalBrokenSteps: draftCount + tokenStep,
      completesStrip: false,
      roundBonusPoints: 0,
      windowPoints: 0,
    };
  }

  const strip = player.strips[targetColumn];
  const slotsToFill = selectSlotsToFill(strip, color, draftCount);
  const placedCount = slotsToFill.length;
  const brokenCount = draftCount - placedCount;
  const currentFilled = strip.slots.filter((s) => s !== null).length;
  const completesStrip = currentFilled + placedCount === 5;

  let roundBonusPoints = 0;
  let windowPoints = 0;
  if (completesStrip) {
    const bonusColor = getRoundBonusColor(state);
    if (bonusColor) {
      const existingMatching = strip.slots.filter((s) => s === bonusColor).length;
      roundBonusPoints = existingMatching + (color === bonusColor ? placedCount : 0);
    }
    windowPoints = computeCascadingWindowScore(player, targetColumn);
  }

  return {
    placedCount,
    brokenCount,
    takesFirstPlayerToken,
    totalBrokenSteps: brokenCount + tokenStep,
    completesStrip,
    roundBonusPoints,
    windowPoints,
  };
}

/**
 * Advance a player's broken glass marker by `steps`, applying immediate -18 wrap deductions
 * whenever stepping past index 8 (-18).
 */
export function advanceBrokenGlassTrack(
  score: number,
  brokenStep: number,
  wrappedBrokenPenalty: number,
  steps: number
): { score: number; brokenStep: number; wrappedBrokenPenalty: number; immediatePenalty: number } {
  let nextScore = score;
  let nextStep = brokenStep;
  let nextWrapped = wrappedBrokenPenalty;
  let immediatePenalty = 0;

  for (let i = 0; i < steps; i++) {
    nextStep++;
    if (nextStep >= SINTRA_BROKEN_PENALTIES.length) {
      // Stepping past -18 -> immediately deduct 18 and wrap marker back to step 1 (0 + 1 step)!
      // Wait: rulebook says "If marker reaches -18 and further penalties are incurred, deduct 18 and reset to top (0)"
      // So step 8 is -18; the 9th step deducts 18, resets to 0, then moves 1 step to index 1 (-1)!
      nextScore = Math.max(0, nextScore - 18);
      nextWrapped += 18;
      immediatePenalty += 18;
      nextStep = 1;
    }
  }

  return { score: nextScore, brokenStep: nextStep, wrappedBrokenPenalty: nextWrapped, immediatePenalty };
}

/** Compute end-of-game scoring breakdown for one player on Side A or Side B. */
export function computeSintraFinalBreakdown(
  boardSide: SintraBoardSide,
  player: SintraPlayer
): SintraFinalBreakdown {
  let leftoverPaneCount = 0;
  for (const strip of player.strips) {
    if (strip.removed) continue;
    for (const s of strip.slots) {
      if (s !== null) leftoverPaneCount++;
    }
  }
  const leftoverBonus = Math.floor(leftoverPaneCount / 3);
  const brokenGlassPenalty = SINTRA_BROKEN_PENALTIES[player.brokenStep] ?? 0;
  const totalBrokenLoss = player.wrappedBrokenPenalty + brokenGlassPenalty;

  let palaceBonus = 0;
  let palaceDetail = '';

  if (boardSide === 'A') {
    const ornamentScores: number[] = [];
    for (const [colA, colB] of SINTRA_ORNAMENT_PAIRS) {
      let filledFrames = 0;
      if (player.windows[colA].top !== null) filledFrames++;
      if (player.windows[colA].bottom !== null) filledFrames++;
      if (player.windows[colB].top !== null) filledFrames++;
      if (player.windows[colB].bottom !== null) filledFrames++;
      const pts = SINTRA_ORNAMENT_POINTS[filledFrames] ?? 0;
      palaceBonus += pts;
      ornamentScores.push(pts);
    }
    palaceDetail = ornamentScores.map((p, i) => `O${i + 1}:+${p}`).join(' · ');
  } else {
    // Side B: completed windows (both top & bottom filled) × best single-color count across ALL windows
    const completedWindows = player.windows.filter((w) => w.top !== null && w.bottom !== null).length;
    const colorCounts: Record<SintraColor, number> = {
      blue: 0,
      yellow: 0,
      pink: 0,
      orange: 0,
      white: 0,
    };
    for (const w of player.windows) {
      if (w.top) colorCounts[w.top]++;
      if (w.bottom) colorCounts[w.bottom]++;
    }
    let bestColor: SintraColor = SINTRA_COLORS[0];
    let bestCount = 0;
    for (const c of SINTRA_COLORS) {
      if (colorCounts[c] > bestCount) {
        bestCount = colorCounts[c];
        bestColor = c;
      }
    }
    palaceBonus = completedWindows * bestCount;
    palaceDetail = `${completedWindows} × ${bestCount} (${bestColor})`;
  }

  const total = Math.max(0, player.score + leftoverBonus - brokenGlassPenalty + palaceBonus);

  return {
    playerId: player.id,
    inGameScore: player.score,
    leftoverPaneCount,
    leftoverBonus,
    brokenGlassPenalty,
    totalBrokenLoss,
    palaceBonus,
    palaceDetail,
    total,
  };
}

/** Count all panes across the entire Sintra state (invariant: always 100 panes!). */
export function countTotalSintraPanes(state: SintraGameState): number {
  let total =
    state.bag.length +
    state.tower.length +
    state.center.length +
    state.roundIndicator.length;

  for (const f of state.factories) total += f.length;

  if (state.pendingWindowChoice) {
    total += state.pendingWindowChoice.completedPanes.length;
  }

  for (const p of state.players) {
    for (const s of p.strips) {
      if (s.removed) continue;
      for (const pane of s.slots) {
        if (pane !== null) total++;
      }
    }
    for (const w of p.windows) {
      if (w.top !== null) total++;
      if (w.bottom !== null) total++;
    }
  }

  return total;
}
