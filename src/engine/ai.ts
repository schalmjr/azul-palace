import type { AIDifficulty, DraftMove, GameState, PlayerState, TileColor, WallVariant } from '../types/game';
import { getBoard, getPrintedColor } from './boards';
import { BONUS_COMPLETE_COL, BONUS_COMPLETE_COLOR, BONUS_COMPLETE_ROW, WALL_SIZE } from './constants';
import {
  countTilesInSource,
  getLegalDraftMoves,
  getLegalWallCols,
  previewDraftMove,
  scoreWallPlacement,
} from './rules';

export interface CoachAdvice {
  move: DraftMove;
  score: number;
  reasonEn: string;
  reasonPt: string;
}

const COLOR_EN: Record<TileColor, string> = {
  blue: 'Cobalt',
  yellow: 'Gold',
  red: 'Crimson',
  black: 'Obsidian',
  teal: 'Turquoise',
};

const COLOR_PT: Record<TileColor, string> = {
  blue: 'Cobalto',
  yellow: 'Ouro',
  red: 'Carmesim',
  black: 'Obsidiana',
  teal: 'Turquesa',
};

/** Printed spaces for `color` that placing it at (row, col) would leave impossible to fill. */
function printedSpacesWasted(player: PlayerState, variant: WallVariant, row: number, col: number, color: TileColor): number {
  if (getPrintedColor(variant, row, col) === color) return 0;
  let wasted = 0;
  for (let i = 0; i < WALL_SIZE; i++) {
    if (getPrintedColor(variant, row, i) === color && player.wall[row][i] === null) wasted++;
    if (getPrintedColor(variant, i, col) === color && player.wall[i][col] === null) wasted++;
  }
  return wasted;
}

/** How much progress toward the row, column, and color set bonuses a wall slot provides. */
function strategicSlotValue(player: PlayerState, variant: WallVariant, row: number, col: number, color: TileColor): number {
  const board = getBoard(variant);
  let colCount = 0;
  for (let r = 0; r < WALL_SIZE; r++) {
    if (player.wall[r][col] !== null) colCount++;
  }
  let rowCount = 0;
  for (let c = 0; c < WALL_SIZE; c++) {
    if (player.wall[row][c] !== null) rowCount++;
  }
  let colorCount = 0;
  for (let r = 0; r < WALL_SIZE; r++) {
    for (let c = 0; c < WALL_SIZE; c++) {
      if (player.wall[r][c] === color) colorCount++;
    }
  }

  // Center columns (1, 2, 3) build stronger horizontal adjacency combos early
  const centerBonus = col === 2 ? 0.9 : col === 1 || col === 3 ? 0.45 : 0;
  const colBonusProgress = (colCount >= 3 ? colCount * 1.4 : colCount * 0.45) * (board.colBonus / BONUS_COMPLETE_COL);
  const rowBonusProgress = (rowCount >= 3 ? rowCount * 0.7 : rowCount * 0.25) * (board.rowBonus / BONUS_COMPLETE_ROW);
  const colorBonusProgress =
    (colorCount >= 3 ? colorCount * 1.8 : colorCount * 0.5) * (board.colorBonus / BONUS_COMPLETE_COLOR);
  // A wasted printed space also rules out its row, its column, and any doubled score
  const wastePenalty = printedSpacesWasted(player, variant, row, col, color) * 4;

  return centerBonus + colBonusProgress + rowBonusProgress + colorBonusProgress - wastePenalty;
}

/** Estimate how badly an opponent wants this color or could be forced to eat Floor tiles. */
function opponentImpactScore(state: GameState, playerIndex: number, move: DraftMove): number {
  let bonus = 0;
  const count = countTilesInSource(state, move.source, move.color);

  // Hate-draft bonus: if an opponent already has an open pattern line of this color needing <= count tiles
  for (let i = 0; i < state.players.length; i++) {
    if (i === playerIndex) continue;
    const opp = state.players[i];
    for (const line of opp.patternLines) {
      if (line.color === move.color && line.count > 0 && line.count < line.capacity) {
        const needed = line.capacity - line.count;
        if (count >= needed) bonus += 1.6;
        else bonus += 0.7;
      }
    }
  }

  // Penalize spilling huge desirable clusters to the Center if from a factory
  if (move.source.kind === 'factory') {
    const f = state.factories[move.source.index];
    const spillCounts: Partial<Record<TileColor, number>> = {};
    for (const t of f) {
      if (t !== move.color) spillCounts[t] = (spillCounts[t] ?? 0) + 1;
    }
    for (const c of Object.values(spillCounts)) {
      if (c && c >= 3) bonus -= 0.7;
    }
  }

  return bonus;
}

/** Score a legal move from `playerIndex`'s perspective. */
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

  // 4. Strategic wall position (columns, sets, center adjacency) for Artisan & Master
  if (difficulty !== 'apprentice') {
    const cols = getLegalWallCols(player.wall, state.variant, row, move.color);
    if (cols.length > 0) {
      const bestPos = Math.max(...cols.map((c) => strategicSlotValue(player, state.variant, row, c, move.color)));
      score += bestPos * (difficulty === 'master' ? 1.15 : 0.65);
    }
  }

  // 5. Opponent awareness / hate-drafting for Master
  if (difficulty === 'master') {
    score += opponentImpactScore(state, playerIndex, move);
  }

  return score;
}

/** Choose a move for an AI opponent based on difficulty. */
export function chooseAIMove(state: GameState, difficulty: AIDifficulty): DraftMove | null {
  const moves = getLegalDraftMoves(state, state.activePlayerIndex);
  if (moves.length === 0) return null;

  const scored = moves
    .map((move) => ({ move, score: evaluateMove(state, state.activePlayerIndex, move, difficulty) }))
    .sort((a, b) => b.score - a.score);

  if (difficulty === 'master') {
    return scored[0].move;
  }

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
  color: TileColor,
  legalCols: number[],
  difficulty: AIDifficulty
): number {
  const player = state.players[playerIndex];
  let bestCol = legalCols[0];
  let bestScore = -Infinity;
  for (const col of legalCols) {
    const pts = scoreWallPlacement(player.wall, row, col, state.variant).points;
    const strat = difficulty === 'apprentice' ? 0 : strategicSlotValue(player, state.variant, row, col, color);
    const total = pts * 2 + strat;
    if (total > bestScore) {
      bestScore = total;
      bestCol = col;
    }
  }
  return bestCol;
}

/** Generate an actionable, plain-language bilingual Coach suggestion for the active human player. */
export function getCoachSuggestion(state: GameState): CoachAdvice | null {
  if (state.phase !== 'drafting') return null;
  const moves = getLegalDraftMoves(state, state.activePlayerIndex);
  if (moves.length === 0) return null;

  let bestMove = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const s = evaluateMove(state, state.activePlayerIndex, move, 'master');
    if (s > bestScore) {
      bestScore = s;
      bestMove = move;
    }
  }

  const preview = previewDraftMove(state, state.activePlayerIndex, bestMove);
  const cEn = COLOR_EN[bestMove.color];
  const cPt = COLOR_PT[bestMove.color];
  const srcEn = bestMove.source.kind === 'factory' ? `Factory ${bestMove.source.index + 1}` : 'the Center';
  const srcPt = bestMove.source.kind === 'factory' ? `Fábrica ${bestMove.source.index + 1}` : 'o Centro';

  if (bestMove.target.kind === 'floor') {
    return {
      move: bestMove,
      score: bestScore,
      reasonEn: `All matching lines are blocked — take ${preview.tileCount} ${cEn} from ${srcEn} to the Floor to minimize penalty (-${preview.floorPenaltyDelta} pts).`,
      reasonPt: `As linhas compatíveis estão bloqueadas — leve ${preview.tileCount} ${cPt} de ${srcPt} ao Chão para minimizar a penalidade (-${preview.floorPenaltyDelta} pts).`,
    };
  }

  const rowNum = bestMove.target.row + 1;
  if (preview.completesLine) {
    const penEn = preview.floorPenaltyDelta > 0 ? ` (only -${preview.floorPenaltyDelta} floor penalty)` : ' with zero waste';
    const penPt = preview.floorPenaltyDelta > 0 ? ` (apenas -${preview.floorPenaltyDelta} no chão)` : ' sem desperdício';
    return {
      move: bestMove,
      score: bestScore,
      reasonEn: `Take ${preview.tileCount} ${cEn} from ${srcEn} → Row ${rowNum}: completes the row for +${preview.estimatedWallPoints} wall pts${penEn}!`,
      reasonPt: `Pegue ${preview.tileCount} ${cPt} de ${srcPt} → Linha ${rowNum}: completa a linha e rende +${preview.estimatedWallPoints} pts na parede${penPt}!`,
    };
  }

  const firstEn = preview.takesFirstMarker ? ' and secures the First Player marker for next round' : '';
  const firstPt = preview.takesFirstMarker ? ' e garante o Marcador de 1º Jogador na próxima rodada' : '';
  return {
    move: bestMove,
    score: bestScore,
    reasonEn: `Take ${preview.tileCount} ${cEn} from ${srcEn} → Row ${rowNum}: builds cleanly toward your wall${firstEn}.`,
    reasonPt: `Pegue ${preview.tileCount} ${cPt} de ${srcPt} → Linha ${rowNum}: avança de forma limpa para sua parede${firstPt}.`,
  };
}
