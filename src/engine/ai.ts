import type {
  AIDifficulty,
  DoubleChoiceOption,
  DraftMove,
  GameState,
  PendingFactorySplit,
  PlayerState,
  Tile,
  WallVariant,
} from '../types/game';
import { getBoard, getPrintedColor } from './boards';
import { BONUS_COMPLETE_COL, BONUS_COMPLETE_COLOR, BONUS_COMPLETE_ROW, WALL_SIZE } from './constants';
import {
  checkPatternLineLegality,
  getDistinctTiles,
  getLegalDraftMoves,
  getLegalWallCols,
  previewDraftMove,
  scoreWallPlacement,
} from './rules';
import { endsInLoss, searchBestMove, type SearchLimits } from './search';

/** How far the Master and the Coach think. The time limit only matters on slow phones. */
const MASTER_LIMITS: SearchLimits = { maxNodes: 30_000, maxMs: 700 };

export interface CoachAdvice {
  move: DraftMove;
  score: number;
  reasonEn: string;
  reasonPt: string;
}

const COLOR_EN: Record<Tile, string> = {
  blue: 'Cobalt',
  yellow: 'Gold',
  red: 'Crimson',
  black: 'Obsidian',
  teal: 'Turquoise',
  joker: 'Joker',
};

const COLOR_PT: Record<Tile, string> = {
  blue: 'Cobalto',
  yellow: 'Ouro',
  red: 'Carmesim',
  black: 'Obsidiana',
  teal: 'Turquesa',
  joker: 'Coringa',
};

/** Printed spaces for `color` that placing it at (row, col) would leave impossible to fill. */
function printedSpacesWasted(
  player: PlayerState,
  variant: WallVariant,
  row: number,
  col: number,
  color: Tile
): number {
  if (color === 'joker') return 0;
  if (getPrintedColor(variant, row, col) === color) return 0;
  let wasted = 0;
  for (let i = 0; i < WALL_SIZE; i++) {
    if (getPrintedColor(variant, row, i) === color && player.wall[row][i] === null) wasted++;
    if (getPrintedColor(variant, i, col) === color && player.wall[i][col] === null) wasted++;
  }
  return wasted;
}

/** How much progress toward the row, column, and color set bonuses a wall slot provides. */
function strategicSlotValue(
  player: PlayerState,
  variant: WallVariant,
  row: number,
  col: number,
  color: Tile,
  isJoker = false
): number {
  const board = getBoard(variant);
  const placingJoker = isJoker || color === 'joker';
  let colCount = 0;
  for (let r = 0; r < WALL_SIZE; r++) {
    if (player.wall[r][col] !== null) colCount++;
  }
  let rowCount = 0;
  for (let c = 0; c < WALL_SIZE; c++) {
    if (player.wall[row][c] !== null) rowCount++;
  }
  let colorCount = 0;
  if (!placingJoker) {
    for (let r = 0; r < WALL_SIZE; r++) {
      for (let c = 0; c < WALL_SIZE; c++) {
        if (player.wall[r][c] === color) colorCount++;
      }
    }
  }

  // Center columns (1, 2, 3) build stronger horizontal adjacency combos early
  const centerBonus = col === 2 ? 0.9 : col === 1 || col === 3 ? 0.45 : 0;
  const colBonusProgress = (colCount >= 3 ? colCount * 1.4 : colCount * 0.45) * (board.colBonus / BONUS_COMPLETE_COL);
  const rowBonusProgress = (rowCount >= 3 ? rowCount * 0.7 : rowCount * 0.25) * (board.rowBonus / BONUS_COMPLETE_ROW);
  const colorBonusProgress = placingJoker
    ? 0
    : (colorCount >= 3 ? colorCount * 1.8 : colorCount * 0.5) * (board.colorBonus / BONUS_COMPLETE_COLOR);
  // A wasted printed space also rules out its row, its column, and any doubled score
  const wastePenalty = placingJoker ? 0 : printedSpacesWasted(player, variant, row, col, color) * 4;

  return centerBonus + colBonusProgress + rowBonusProgress + colorBonusProgress - wastePenalty;
}

/** Score a legal move from `playerIndex`'s perspective, looking only at this turn. The Master searches ahead instead. */
export function evaluateMove(
  state: GameState,
  playerIndex: number,
  move: DraftMove,
  difficulty: AIDifficulty
): number {
  const player = state.players[playerIndex];
  const preview = previewDraftMove(state, playerIndex, move);
  if (!preview.legal) return -999;

  // Floor-only move: strongly penalized, prefer fewest tiles so we minimize floor penalty
  if (move.target.kind === 'floor') {
    const base = -4 - preview.floorPenaltyDelta * 2.8 - preview.tileCount * 0.4;
    // Taking the 1-marker on a forced floor dump is actually decent if floor is empty!
    return base + (preview.takesFirstMarker ? 0.6 : 0);
  }

  const row = move.target.row;
  const line = player.patternLines[row];
  let score = 0;

  // 1. Completing a row yields immediate wall points!
  if (preview.completesLine) {
    score += 4.5 + preview.estimatedWallPoints * 2.4;
  } else {
    // Partial progress on a pattern line: reward filling larger chunks cleanly
    const fillRatio = (line.count + preview.placedOnLine) / line.capacity;
    score += preview.placedOnLine * 1.45 + fillRatio * 2.1;
    // Slightly penalize starting a big row (4 or 5) with just 1 tile late in the round
    const remainingPool =
      state.center.length + state.factories.reduce((sum, f) => sum + f.length, 0);
    if (line.count === 0 && line.capacity >= 4 && preview.placedOnLine === 1 && remainingPool < 10) {
      score -= 1.8;
    }
  }

  // 2. Floor penalties hurt!
  score -= preview.floorPenaltyDelta * 2.5;
  score -= preview.overflowToFloor * 0.7;

  // 3. First player marker trade-off: worth ~1.2 pts early/mid game despite -1 floor penalty
  if (preview.takesFirstMarker) {
    score += player.floor.length <= 1 ? 1.5 : 0.4;
  }

  // 4. Special Factory 5 (Floor Shield) is a nice tactical bonus when it saves future penalties
  if (
    move.source.kind === 'factory' &&
    state.factorySpecials?.[move.source.index]?.kind === 'floor_shield' &&
    preview.overflowToFloor === 0
  ) {
    score += 1.2;
  }

  // 5. Strategic wall position (columns, sets, center adjacency) for Artisan
  if (difficulty !== 'apprentice') {
    const willHaveJoker = (line.jokerCount ?? 0) + preview.jokerCount > 0;
    const effectiveColor: Tile =
      move.color === 'joker' ? (line.color ?? 'joker') : move.color;
    const cols = getLegalWallCols(player.wall, state.variant, row, effectiveColor, willHaveJoker);
    if (cols.length > 0) {
      const bestPos = Math.max(
        ...cols.map((c) => strategicSlotValue(player, state.variant, row, c, effectiveColor, willHaveJoker))
      );
      score += bestPos * 0.65;
    }
  }

  return score;
}

/**
 * Daily Challenges up to this day began with an opponent that ended lost matches. They keep it,
 * so everyone on a day's leaderboard faces the same opponent.
 */
const LAST_DAILY_ENDING_LOST_MATCHES = '2026-12-28';

function playsOnWhenBehind(state: GameState): boolean {
  return !state.dailyKey || state.dailyKey > LAST_DAILY_ENDING_LOST_MATCHES;
}

/** Choose a move for an AI opponent based on difficulty. */
export function chooseAIMove(state: GameState, difficulty: AIDifficulty): DraftMove | null {
  if (difficulty === 'master') return searchBestMove(state, MASTER_LIMITS)?.move ?? null;

  let moves = getLegalDraftMoves(state, state.activePlayerIndex);
  if (moves.length === 0) return null;

  const favorite = pickMove(state, moves, difficulty);
  if (!playsOnWhenBehind(state)) return favorite;
  let choice = favorite;
  while (endsInLoss(state, choice)) {
    const rejected = choice;
    moves = moves.filter((move) => move !== rejected);
    if (moves.length === 0) return favorite;
    choice = pickMove(state, moves, difficulty);
  }
  return choice;
}

function pickMove(state: GameState, moves: DraftMove[], difficulty: 'apprentice' | 'artisan'): DraftMove {
  const scored = moves
    .map((move) => ({ move, score: evaluateMove(state, state.activePlayerIndex, move, difficulty) }))
    .sort((a, b) => b.score - a.score);

  if (difficulty === 'artisan') {
    // Pick among top 2 moves if very close in value
    const top = scored.filter((s) => s.score >= scored[0].score - 0.9).slice(0, 2);
    const idx = Math.abs(state.rngState + state.actionCounter) % top.length;
    return top[idx].move;
  }

  // Apprentice: picks a reasonable move from the top 4 (avoids terrible floor dumps unless forced)
  const nonFloor = scored.filter((s) => s.move.target.kind === 'line');
  const pool = (nonFloor.length > 0 ? nonFloor : scored).slice(0, 4);
  const idx = Math.abs(state.rngState + state.actionCounter * 7) % pool.length;
  return pool[idx].move;
}

export function chooseAIWallCol(
  state: GameState,
  playerIndex: number,
  row: number,
  color: Tile,
  legalCols: number[],
  difficulty: AIDifficulty,
  isJoker = false
): number {
  const player = state.players[playerIndex];
  let bestCol = legalCols[0];
  let bestScore = -Infinity;
  for (const col of legalCols) {
    const pts = scoreWallPlacement(player.wall, row, col, state.variant).points;
    const strat =
      difficulty === 'apprentice' ? 0 : strategicSlotValue(player, state.variant, row, col, color, isJoker);
    const total = pts * 2 + strat;
    if (total > bestScore) {
      bestScore = total;
      bestCol = col;
    }
  }
  return bestCol;
}

/** Deterministically split Special Factory 4 leftovers between left and right neighbors to deny the next opponent. */
export function chooseAIFactorySplit(
  state: GameState,
  pending: PendingFactorySplit
): Partial<Record<Tile, 'left' | 'right'>> {
  const distinct = getDistinctTiles(pending.remaining);
  const nextIdx = (pending.playerIndex + 1) % state.players.length;
  const nextPlayer = state.players[nextIdx];
  const leftBase = state.factories[pending.leftIndex];
  const rightBase = state.factories[pending.rightIndex];
  const leftSpecial = state.factorySpecials?.[pending.leftIndex] ?? null;
  const rightSpecial = state.factorySpecials?.[pending.rightIndex] ?? null;

  let bestMask = 0;
  let bestScore = -Infinity;
  const totalMasks = 1 << distinct.length;

  for (let mask = 0; mask < totalMasks; mask++) {
    const leftPool = [...leftBase];
    const rightPool = [...rightBase];
    for (let i = 0; i < distinct.length; i++) {
      const tile = distinct[i];
      const goRight = (mask & (1 << i)) !== 0;
      for (const t of pending.remaining) {
        if (t === tile) {
          if (goRight) rightPool.push(t);
          else leftPool.push(t);
        }
      }
    }

    // Penalize giving the next player clean completions, big same-color stacks, or juicy special coasters
    let score = 0;
    for (const [pool, spec] of [
      [leftPool, leftSpecial],
      [rightPool, rightSpecial],
    ] as const) {
      if (pool.length === 0) continue;
      const counts = new Map<Tile, number>();
      for (const t of pool) counts.set(t, (counts.get(t) ?? 0) + 1);
      for (const [tile, count] of counts) {
        if (tile === 'joker') score -= count * 1.4;
        // Big single-color stacks are more valuable to opponents
        score -= count * count * 0.4;
        for (let r = 0; r < WALL_SIZE; r++) {
          const line = nextPlayer.patternLines[r];
          if (line.count < line.capacity && checkPatternLineLegality(nextPlayer, state.variant, r, tile).legal) {
            const need = line.capacity - line.count;
            if (count === need) score -= 2.2;
            else if (count < need) score -= 0.5;
          }
        }
      }
      if (spec?.kind === 'floor_shield' || spec?.kind === 'keep') {
        score -= pool.length * 0.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMask = mask;
    }
  }

  const assignment: Partial<Record<Tile, 'left' | 'right'>> = {};
  for (let i = 0; i < distinct.length; i++) {
    assignment[distinct[i]] = (bestMask & (1 << i)) !== 0 ? 'right' : 'left';
  }
  return assignment;
}

/** Decide which (if any) eligible wall-tiling row an AI player claims a Double-Score Marker on. */
export function chooseAIDoubleChoice(
  state: GameState,
  playerIndex: number,
  options: readonly DoubleChoiceOption[],
  isEndingRound: boolean
): number | null {
  if (options.length === 0) return null;
  const player = state.players[playerIndex];
  const best = [...options].sort((a, b) => b.basePoints - a.basePoints || a.row - b.row)[0];

  if (isEndingRound) return best.row;

  const difficulty = player.aiDifficulty ?? 'artisan';
  if (difficulty === 'apprentice') {
    return best.basePoints >= 3 ? best.row : null;
  }

  // Check if another player is likely about to claim this color's marker soon
  const contested = state.players.some(
    (other, idx) =>
      idx !== playerIndex &&
      !other.usedDoubleMarker &&
      other.patternLines.some((l) => l.color === best.markerColor && l.count >= Math.max(1, l.capacity - 1))
  );

  const threshold = state.round <= 1 ? 5 : state.round <= 3 ? (contested ? 3 : 4) : 3;
  return best.basePoints >= threshold ? best.row : null;
}

/** Generate an actionable, plain-language bilingual Coach suggestion for the active human player. */
export function getCoachSuggestion(state: GameState): CoachAdvice | null {
  const best = searchBestMove(state, MASTER_LIMITS);
  if (!best) return null;
  const { move: bestMove, value: bestScore } = best;

  const preview = previewDraftMove(state, state.activePlayerIndex, bestMove);
  const cEn = COLOR_EN[bestMove.color];
  const cPt = COLOR_PT[bestMove.color];
  const regCount = preview.tileCount - preview.jokerCount;
  const pickEn =
    bestMove.withJokers && preview.jokerCount > 0
      ? `${regCount} ${cEn} + ${preview.jokerCount} Joker`
      : `${preview.tileCount} ${cEn}`;
  const pickPt =
    bestMove.withJokers && preview.jokerCount > 0
      ? `${regCount} ${cPt} + ${preview.jokerCount} Coringa`
      : `${preview.tileCount} ${cPt}`;
  const srcEn = bestMove.source.kind === 'factory' ? `Factory ${bestMove.source.index + 1}` : 'the Center';
  const srcPt = bestMove.source.kind === 'factory' ? `Fábrica ${bestMove.source.index + 1}` : 'o Centro';

  if (bestMove.target.kind === 'floor') {
    const floorCostEn = preview.floorPenaltyDelta > 0 ? `-${preview.floorPenaltyDelta} pts` : '0 pts';
    const floorCostPt = preview.floorPenaltyDelta > 0 ? `-${preview.floorPenaltyDelta} pts` : '0 pts';
    const hasOpenLine = getLegalDraftMoves(state).some((m) => m.target.kind === 'line');
    if (hasOpenLine) {
      return {
        move: bestMove,
        score: bestScore,
        reasonEn: `Take ${pickEn} from ${srcEn} straight to the Floor (${floorCostEn}): looking ahead, filling a row now would cost you more.`,
        reasonPt: `Leve ${pickPt} de ${srcPt} direto ao Chão (${floorCostPt}): olhando adiante, preencher uma linha agora custaria mais.`,
      };
    }
    return {
      move: bestMove,
      score: bestScore,
      reasonEn: `All matching lines are blocked — take ${pickEn} from ${srcEn} to the Floor to minimize penalty (${floorCostEn}).`,
      reasonPt: `As linhas compatíveis estão bloqueadas — leve ${pickPt} de ${srcPt} ao Chão para minimizar a penalidade (${floorCostPt}).`,
    };
  }

  const rowNum = bestMove.target.row + 1;
  if (preview.completesLine) {
    const penEn = preview.floorPenaltyDelta > 0 ? ` (only -${preview.floorPenaltyDelta} floor penalty)` : ' with zero waste';
    const penPt = preview.floorPenaltyDelta > 0 ? ` (apenas -${preview.floorPenaltyDelta} no chão)` : ' sem desperdício';
    return {
      move: bestMove,
      score: bestScore,
      reasonEn: `Take ${pickEn} from ${srcEn} → Row ${rowNum}: completes the row for +${preview.estimatedWallPoints} wall pts${penEn}!`,
      reasonPt: `Pegue ${pickPt} de ${srcPt} → Linha ${rowNum}: completa a linha e rende +${preview.estimatedWallPoints} pts na parede${penPt}!`,
    };
  }

  const firstEn = preview.takesFirstMarker ? ' and secures the First Player marker for next round' : '';
  const firstPt = preview.takesFirstMarker ? ' e garante o Marcador de 1º Jogador na próxima rodada' : '';
  // The First Player marker always costs a Floor space, so only spilled tiles count as untidy
  const buildEn = preview.overflowToFloor > 0 ? `builds toward your wall for -${preview.floorPenaltyDelta} on the Floor` : 'builds cleanly toward your wall';
  const buildPt = preview.overflowToFloor > 0 ? `avança para sua parede por -${preview.floorPenaltyDelta} no Chão` : 'avança de forma limpa para sua parede';
  return {
    move: bestMove,
    score: bestScore,
    reasonEn: `Take ${pickEn} from ${srcEn} → Row ${rowNum}: ${buildEn}${firstEn}.`,
    reasonPt: `Pegue ${pickPt} de ${srcPt} → Linha ${rowNum}: ${buildPt}${firstPt}.`,
  };
}
