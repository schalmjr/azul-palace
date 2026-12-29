import type { AIDifficulty } from '../../types/game';
import { shuffleSeeded } from '../../engine/constants';
import { chooseByLookahead } from '../lookahead';
import { applySintraMove } from './reducer';
import {
  SINTRA_BROKEN_PENALTIES,
  SINTRA_ORNAMENT_PAIRS,
  SINTRA_ORNAMENT_POINTS,
  SINTRA_WINDOW_VALUES,
} from './strips';
import {
  computeSintraFinalBreakdown,
  getLeftmostActiveStrip,
  getLegalSintraMoves,
  getRoundBonusColor,
  previewDraftPlacement,
} from './rules';
import type { SintraColor, SintraGameState, SintraMove, SintraPlayer } from './types';

export interface SintraCoachAdvice {
  move: SintraMove;
  reasonEn: string;
  reasonPt: string;
}

const COLOR_EN: Record<SintraColor, string> = {
  blue: 'Blue',
  yellow: 'Yellow',
  pink: 'Pink',
  orange: 'Orange',
  white: 'White',
};

const COLOR_PT: Record<SintraColor, string> = {
  blue: 'Azul',
  yellow: 'Amarelo',
  pink: 'Rosa',
  orange: 'Laranja',
  white: 'Branco',
};

function incrementalBrokenCost(brokenStep: number, addedSteps: number): number {
  if (addedSteps <= 0) return 0;
  let total = 0;
  let step = brokenStep;
  for (let i = 0; i < addedSteps; i++) {
    const prevPen = SINTRA_BROKEN_PENALTIES[step];
    step++;
    if (step >= SINTRA_BROKEN_PENALTIES.length - 1) {
      total += 18 - prevPen;
      step = 0;
    } else {
      total += SINTRA_BROKEN_PENALTIES[step] - prevPen;
    }
  }
  return total;
}

function estimatePalaceBonusGain(state: SintraGameState, player: SintraPlayer, col: number): number {
  if (state.boardSide === 'A') {
    const pair = SINTRA_ORNAMENT_PAIRS.find(([a, b]) => a === col || b === col);
    if (!pair) return 0;
    const [a, b] = pair;
    let filled = 0;
    if (player.windows[a].top) filled++;
    if (player.windows[a].bottom) filled++;
    if (player.windows[b].top) filled++;
    if (player.windows[b].bottom) filled++;
    const before = SINTRA_ORNAMENT_POINTS[filled] ?? 0;
    const after = SINTRA_ORNAMENT_POINTS[Math.min(4, filled + 1)] ?? before;
    return after - before;
  }

  // Side B: completing 2nd pane of a window multiplies by max single-color count!
  const isSecond = player.windows[col].top !== null;
  return isSecond ? 5.5 : 2.2;
}

/** How far off the Apprentice's judgement of a move can be. Larger means more mistakes. */
const APPRENTICE_NOISE = 9;

function scoreSintraMove(state: SintraGameState, move: SintraMove, difficulty: AIDifficulty): number {
  const player = state.players[state.currentPlayerIndex];

  if (move.kind === 'reset_glazier') {
    const leftmost = getLeftmostActiveStrip(player);
    const skippedCols = player.glazierPos - leftmost;
    // Count how many useful panes are waiting on strips to the left
    let leftProgress = 0;
    for (let c = leftmost; c < player.glazierPos; c++) {
      if (!player.strips[c].removed) {
        const filled = player.strips[c].slots.filter((s) => s !== null).length;
        leftProgress += filled * 1.1 + SINTRA_WINDOW_VALUES[c] * 0.4;
      }
    }
    // Resetting is much better when glazier is far right or when left strips are close to completion
    return skippedCols * 0.9 + leftProgress * 0.45 - 2.2;
  }

  const sourceTiles =
    move.source === 'factory' ? (state.factories[move.factoryIndex ?? -1] ?? []) : state.center;
  const draftCount = sourceTiles.filter((t) => t === move.color).length;
  const preview = previewDraftPlacement(
    state,
    player,
    move.source,
    move.color,
    draftCount,
    move.targetColumn
  );

  const brokenLoss = incrementalBrokenCost(player.brokenStep, preview.totalBrokenSteps);
  let score = -brokenLoss * 1.35;

  if (move.targetColumn === 'floor') {
    return score - 6;
  }

  const col = move.targetColumn;
  const strip = player.strips[col];
  const filledBefore = strip.slots.filter((s) => s !== null).length;
  const filledAfter = filledBefore + preview.placedCount;

  // Value placing panes without breaking
  score += preview.placedCount * 2.6;

  // Bonus for advancing a strip toward completion
  if (preview.completesStrip) {
    score += preview.windowPoints * 2.1 + preview.roundBonusPoints * 2.0;
    score += estimatePalaceBonusGain(state, player, col) * 1.4;
  } else {
    // Reward progress on valuable columns & matching current/next round bonus color
    const curBonus = getRoundBonusColor(state);
    const nextBonus = state.roundIndicator[1] ?? null;
    if (move.color === curBonus) score += preview.placedCount * 0.45;
    if (move.color === nextBonus && filledAfter >= 3) score += preview.placedCount * 0.5;
    score += filledAfter * 0.65;
  }

  // Movement cost: jumping far right locks out left columns until you spend a turn resetting!
  const jump = col - player.glazierPos;
  if (jump > 0 && difficulty !== 'apprentice') {
    let leftWeight = 0;
    for (let c = player.glazierPos; c < col; c++) {
      if (!player.strips[c].removed) {
        leftWeight += 0.65 + player.strips[c].slots.filter((s) => s !== null).length * 0.35;
      }
    }
    score -= leftWeight;
  }

  // First player token is worth a little in Rounds 1-5
  if (preview.takesFirstPlayerToken && state.round < 6) {
    score += 1.4;
  }

  return score;
}

/** Rough worth of a player's position between rounds: points if the match ended now, plus strips in progress. */
function valueSintraPlayer(state: SintraGameState, player: SintraPlayer): number {
  if (state.phase === 'game_over') return player.score;
  const now = computeSintraFinalBreakdown(state.boardSide, player);
  let value = player.score + now.palaceBonus - now.brokenGlassPenalty;
  player.strips.forEach((strip, col) => {
    if (strip.removed) return;
    const filled = strip.slots.filter((s) => s !== null).length;
    value += filled * filled * 0.22 * (1 + SINTRA_WINDOW_VALUES[col] * 0.15);
    if (col < player.glazierPos) value -= 0.35;
  });
  return value;
}

function chooseSintraMasterMove(state: SintraGameState, moves: SintraMove[]): SintraMove {
  const me = state.currentPlayerIndex;
  const others = state.players.length - 1;
  // The bag only matters after the round ends, so one copy is enough
  const bag = shuffleSeeded(state.bag, state.rngState + state.turnNumber);
  const world: SintraGameState = {
    ...state,
    privacyHandoff: false,
    players: state.players.map((p) => ({ ...p, isAI: true })),
    bag: bag.items,
    rngState: bag.rngState,
  };
  return chooseByLookahead(
    moves.map((move) => ({ move, score: scoreSintraMove(state, move, 'master') })),
    14,
    {
      worlds: [world],
      apply: applySintraMove,
      step: (s) => {
        const move = bestHeuristicSintraMove(s);
        return move ? applySintraMove(s, move) : s;
      },
      done: (s) => s.phase !== 'play' || s.round !== state.round,
      value: (s) =>
        s.players.reduce(
          (sum, p, i) => sum + (i === me ? 1 : -1 / others) * valueSintraPlayer(s, p),
          s.phase !== 'game_over' && s.firstPlayerIndex === me ? 0.8 : 0
        ),
    }
  );
}

function bestHeuristicSintraMove(state: SintraGameState): SintraMove | undefined {
  const moves = getLegalSintraMoves(state);
  if (moves.length === 0) return undefined;
  let best = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const s = scoreSintraMove(state, move, 'master');
    if (s > bestScore) {
      bestScore = s;
      best = move;
    }
  }
  return best;
}

export function chooseSintraAIMove(state: SintraGameState, difficulty: AIDifficulty): SintraMove {
  const moves = getLegalSintraMoves(state);
  if (moves.length <= 1) return moves[0];
  if (difficulty === 'master') return chooseSintraMasterMove(state, moves);

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (let i = 0; i < moves.length; i++) {
    let s = scoreSintraMove(state, moves[i], difficulty);
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 2654435761)) >>> 0) % 100) / 100;
      s += jitter * APPRENTICE_NOISE;
    } else {
      const jitter = (((state.rngState ^ ((i + 1) * 1597334677)) >>> 0) % 100) / 100;
      s += jitter * 1.4;
    }
    if (s > bestScore) {
      bestScore = s;
      bestMove = moves[i];
    }
  }

  return bestMove;
}

export function getSintraCoachAdvice(state: SintraGameState): SintraCoachAdvice | null {
  if (state.phase !== 'play') return null;
  const move = chooseSintraAIMove(state, 'master');
  if (!move) return null;

  if (move.kind === 'reset_glazier') {
    const leftmost = getLeftmostActiveStrip(state.players[state.currentPlayerIndex]);
    return {
      move,
      reasonEn: `Reset your Glazier back to column ${leftmost + 1} to unlock your left strips and avoid broken glass.`,
      reasonPt: `Recue seu Vidraceiro para a coluna ${leftmost + 1} para liberar as faixas à esquerda e evitar vidro quebrado.`,
    };
  }

  const player = state.players[state.currentPlayerIndex];
  const srcTiles =
    move.source === 'factory' ? (state.factories[move.factoryIndex ?? -1] ?? []) : state.center;
  const count = srcTiles.filter((t) => t === move.color).length;
  const preview = previewDraftPlacement(
    state,
    player,
    move.source,
    move.color,
    count,
    move.targetColumn
  );

  const srcEn = move.source === 'factory' ? `Factory ${(move.factoryIndex ?? 0) + 1}` : 'the Center';
  const srcPt = move.source === 'factory' ? `a Fábrica ${(move.factoryIndex ?? 0) + 1}` : 'o Centro';

  if (move.targetColumn === 'floor') {
    return {
      move,
      reasonEn: `No reachable space fits — take ${count} ${COLOR_EN[move.color]} from ${srcEn} to minimize broken glass.`,
      reasonPt: `Sem espaço alcançável — pegue ${count} ${COLOR_PT[move.color]} de ${srcPt} para minimizar quebras.`,
    };
  }

  const colNum = move.targetColumn + 1;
  const compEn = preview.completesStrip
    ? ` to complete col ${colNum} (+${preview.windowPoints + preview.roundBonusPoints} pts!)`
    : ` onto col ${colNum}`;
  const compPt = preview.completesStrip
    ? ` para completar a col ${colNum} (+${preview.windowPoints + preview.roundBonusPoints} pts!)`
    : ` na col ${colNum}`;

  return {
    move,
    reasonEn: `Draft ${count} ${COLOR_EN[move.color]} from ${srcEn}${compEn}.`,
    reasonPt: `Pegue ${count} ${COLOR_PT[move.color]} de ${srcPt}${compPt}.`,
  };
}
