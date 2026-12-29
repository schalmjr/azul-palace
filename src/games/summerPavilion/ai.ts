import type { AIDifficulty } from '../../types/game';
import { shuffleSeeded } from '../../engine/constants';
import { chooseByLookahead } from '../lookahead';
import { applySpDraft, applySpPass, applySpPickBonus, applySpPlace } from './reducer';
import {
  getNextRoundWildColor,
  getSpaceCost,
  getWildColorForRound,
  SP_ALL_STARS,
  SP_MAX_CORNER_KEEP,
  SP_MAX_ROUNDS,
  SP_STAR_COMPLETE_BONUS,
  SP_TILE_COLORS,
} from './board';
import {
  computeFinalBreakdown,
  countTileColors,
  findNewlySurroundedBonuses,
  getAllowedColorsForStar,
  getLegalDraftMoves,
  getLegalPlacements,
  getStarMode,
  previewDraftOutcome,
  scoreStarPlacement,
} from './rules';
import type {
  SpDraftMove,
  SpGameState,
  SpPassMove,
  SpPlaceMove,
  SpPlayer,
  SpStarId,
  SpTileColor,
} from './types';

export interface SpCoachAdvice {
  kind: 'draft' | 'place' | 'bonus_pick' | 'pass';
  draftMove?: SpDraftMove;
  placeMove?: SpPlaceMove;
  supplyIndex?: number;
  keepTiles?: SpTileColor[];
  reasonEn: string;
  reasonPt: string;
}

/** Estimate how useful a single tile of `color` is for `player` right now (and next round). */
function colorValueForPlayer(state: SpGameState, player: SpPlayer, color: SpTileColor): number {
  const wild = getWildColorForRound(state.round);
  const nextWild = getNextRoundWildColor(state.round);
  let val = 1.6;

  if (color === wild) {
    val += state.round < SP_MAX_ROUNDS ? 4.2 : 3.8;
  } else if (color === nextWild && state.round < SP_MAX_ROUNDS) {
    val += 2.7; // Huge strategic value: carry into next round as wild!
  }

  // Value stars where this color can be placed (especially partially-filled high-value stars)
  for (const starId of SP_ALL_STARS) {
    const slots = player.stars[starId];
    const allowed = getAllowedColorsForStar(state.boardSide, starId, slots);
    if (!allowed.includes(color)) continue;
    const filled = slots.filter((t) => t !== null).length;
    if (filled === 6) continue;
    const mode = getStarMode(state.boardSide, starId, slots);
    const starBonus = mode === 'open' ? 15 : SP_STAR_COMPLETE_BONUS[mode];
    if (filled >= 3) {
      val += (starBonus / 10) * 1.4;
    } else if (filled >= 1) {
      val += (starBonus / 16) * 0.7;
    } else if (starId !== 'center') {
      val += starBonus / 40;
    }
  }

  return val;
}

/** Count how many stars already have `value` (1..4) covered. */
function countNumberCovered(state: SpGameState, player: SpPlayer, value: 1 | 2 | 3 | 4): number {
  let count = 0;
  for (const starId of SP_ALL_STARS) {
    const slots = player.stars[starId];
    for (let i = 0; i < 6; i++) {
      if (getSpaceCost(state.boardSide, starId, i) === value && slots[i] !== null) {
        count++;
        break;
      }
    }
  }
  return count;
}

/** How far off the Apprentice's judgement can be. Larger means more mistakes. */
const APPRENTICE_NOISE = 16;

/**
 * Thinking styles: the three levels, plus the quick heuristic without noise that Master uses to
 * play out the rest of a round.
 */
type SpThinking = AIDifficulty | 'rollout';

/** Rough worth of a player's position between rounds: points if the match ended now, plus work in progress. */
function valueSpPlayer(state: SpGameState, player: SpPlayer): number {
  if (state.phase === 'game_over') return player.score;
  const now = computeFinalBreakdown(state.boardSide, player);
  let value = now.total + now.unusedCornerPenalty;
  const wild = getWildColorForRound(state.round);
  for (const tile of player.pool) value += tile === wild ? 3 : 1.5;

  const roundsLeft = SP_MAX_ROUNDS + 1 - state.round;
  for (const starId of SP_ALL_STARS) {
    const slots = player.stars[starId];
    const filled = slots.filter((t) => t !== null).length;
    if (filled === 0 || filled === 6) continue;
    const mode = getStarMode(state.boardSide, starId, slots);
    const bonus = mode === 'open' ? 15 : SP_STAR_COMPLETE_BONUS[mode];
    // Steep on purpose: a barely started star is easily abandoned. One that can no longer be finished in time is worth little
    const chance = Math.min(1, (roundsLeft * 2) / (6 - filled));
    value += (bonus + 6) * (filled / 6) ** 4 * chance;
  }
  for (const number of [1, 2, 3, 4] as const) {
    const covered = countNumberCovered(state, player, number);
    if (covered < 7) value += number * 4 * (covered / 7) ** 2 * 0.6;
  }
  return value;
}

type SpAnyMove =
  | { kind: 'draft'; move: SpDraftMove }
  | { kind: 'place'; move: SpPlaceMove }
  | { kind: 'pass'; move: SpPassMove }
  | { kind: 'pick'; index: number };

function applySpAny(state: SpGameState, any: SpAnyMove): SpGameState {
  switch (any.kind) {
    case 'draft':
      return applySpDraft(state, any.move);
    case 'place':
      return applySpPlace(state, any.move);
    case 'pass':
      return applySpPass(state, any.move);
    case 'pick':
      return applySpPickBonus(state, any.index);
  }
}

function quickSpMove(state: SpGameState): SpAnyMove {
  if (state.phase === 'draft') return { kind: 'draft', move: chooseSpAIDraft(state, 'rollout') };
  if (state.phase === 'bonus_pick') return { kind: 'pick', index: chooseSpAIBonusPick(state, 'rollout') };
  return chooseSpAIPlaceOrPass(state, 'rollout');
}

/** Master's choice: play the rest of the round out for each promising move. */
function chooseSpMasterMove<M extends SpAnyMove>(
  state: SpGameState,
  scored: { move: M; score: number }[],
  limit: number
): M {
  const me = state.currentPlayerIndex;
  const others = state.players.length - 1;
  // The bag refills the Supply during the round, so its order must not be peeked at
  const bag = shuffleSeeded(state.bag, state.rngState + state.turnNumber);
  const world: SpGameState = {
    ...state,
    privacyHandoff: false,
    players: state.players.map((p) => ({ ...p, isAI: true })),
    bag: bag.items,
    rngState: bag.rngState,
  };
  return chooseByLookahead<SpGameState, M>(scored, limit, {
    worlds: [world],
    heuristicWeight: 0.6,
    apply: applySpAny,
    step: (s) => applySpAny(s, quickSpMove(s)),
    done: (s) => s.phase === 'game_over' || s.round !== state.round,
    value: (s) =>
      s.players.reduce(
        (sum, p, i) => sum + (i === me ? 1 : -1 / others) * valueSpPlayer(s, p),
        s.phase !== 'game_over' && s.firstPlayerIndex === me ? 2 : 0
      ),
  });
}

/** Choose optimal Phase 1 draft move. */
export function chooseSpAIDraft(state: SpGameState, difficulty: SpThinking): SpDraftMove {
  const moves = getLegalDraftMoves(state);
  if (moves.length <= 1) return moves[0];

  const player = state.players[state.currentPlayerIndex];
  const wild = getWildColorForRound(state.round);
  const nextWild = getNextRoundWildColor(state.round);
  const poolCounts = countTileColors(player.pool);

  let bestMove = moves[0];
  let bestScore = -Infinity;
  const scored: { move: { kind: 'draft'; move: SpDraftMove }; score: number }[] = [];

  for (let idx = 0; idx < moves.length; idx++) {
    const move = moves[idx];
    const outcome = previewDraftOutcome(state, move);
    const tileCount = outcome.taken.length;

    // 1. Quantity is king in Summer Pavilion!
    let score = tileCount * 4.5;

    // 2. Per-tile strategic quality
    for (const tile of outcome.taken) {
      score += colorValueForPlayer(state, player, tile);
      // Synergy with tiles already in pool (helping afford 4/5/6 spaces)
      if (poolCounts[tile] > 0 && tile !== wild) {
        score += Math.min(3, poolCounts[tile]) * 0.85;
      }
    }

    // 3. First player token trade-off (huge advantage in Rounds 1-5, negligible in Round 6)
    if (outcome.takesFirstPlayerToken) {
      const tokenAdvantage = state.round < SP_MAX_ROUNDS ? 5.2 : 0.6;
      score += tokenAdvantage - outcome.firstPlayerPenalty * 1.15;
    }

    // 4. Avoid spilling lots of current/next wilds to Center for opponents
    if ((difficulty === 'master' || difficulty === 'rollout') && move.source === 'factory' && move.factoryIndex !== undefined) {
      const factory = state.factories[move.factoryIndex];
      let spilledWilds = 0;
      let spilledNextWilds = 0;
      let wildCountOnFactory = 0;
      for (const t of factory) {
        if (t === wild) wildCountOnFactory++;
        else if (t === nextWild && t !== move.color) spilledNextWilds++;
      }
      if (wildCountOnFactory > 1) spilledWilds = wildCountOnFactory - 1;
      score -= spilledWilds * 1.8 + spilledNextWilds * 0.7;
    }

    // 5. Apprentice adds mild deterministic fuzz so beginners have fun wins
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((idx + 1) * 2654435761)) >>> 0) % 100) / 100;
      score += jitter * APPRENTICE_NOISE;
    } else if (difficulty === 'artisan') {
      const jitter = (((state.rngState ^ ((idx + 1) * 1597334677)) >>> 0) % 100) / 100;
      score += jitter * 1.2;
    }
    scored.push({ move: { kind: 'draft', move }, score });

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  if (difficulty === 'master') return chooseSpMasterMove(state, scored, 8).move;
  return bestMove;
}

/** Score a candidate Phase 2 placement move. */
function evaluatePlacement(state: SpGameState, player: SpPlayer, move: SpPlaceMove, difficulty: SpThinking): number {
  const cost = getSpaceCost(state.boardSide, move.starId, move.slotIndex);
  const wild = getWildColorForRound(state.round);
  const nextWild = getNextRoundWildColor(state.round);
  const slots = player.stars[move.starId];
  const immediatePts = scoreStarPlacement(slots, move.slotIndex);
  const triggered = findNewlySurroundedBonuses(player, move.starId, move.slotIndex);
  const bonusTiles = triggered.reduce((sum, b) => sum + b.rewardCount, 0);

  let score = immediatePts * 2.4;

  // Bonus tiles are massive (especially earlier in Phase 2 when chain reactions happen!)
  const tileBonusValue = state.round === SP_MAX_ROUNDS ? 4.8 : 5.6;
  score += bonusTiles * tileBonusValue;

  // Star completion & progress
  const filledBefore = slots.filter((t) => t !== null).length;
  const filledAfter = filledBefore + 1;
  const mode = getStarMode(state.boardSide, move.starId, slots);
  const firstColor = slots.find((t) => t !== null);
  const effectiveStarBonus =
    mode === 'open'
      ? firstColor && firstColor !== move.tileColor
        ? SP_STAR_COMPLETE_BONUS.multicolor
        : SP_STAR_COMPLETE_BONUS[move.tileColor]
      : SP_STAR_COMPLETE_BONUS[mode];

  if (filledAfter === 6) {
    score += effectiveStarBonus * 2.2;
  } else if (filledAfter === 5) {
    score += effectiveStarBonus * 0.95;
  } else if (filledAfter === 4) {
    score += effectiveStarBonus * 0.45;
  } else if (filledAfter >= 2) {
    score += effectiveStarBonus * 0.16;
  }

  // Prefer placing on 5 & 6 of stars you're building while you have enough tiles!
  if (cost >= 5 && filledBefore >= 1) {
    score += 3.2;
  }

  // Number set completion (all seven 1s / 2s / 3s / 4s)
  if (cost <= 4) {
    const val = cost as 1 | 2 | 3 | 4;
    const alreadyHave = countNumberCovered(state, player, val);
    if (alreadyHave === 6) {
      score += val * 4 * 2.1; // Completes all 7!
    } else if (alreadyHave >= 4) {
      score += val * 1.4;
    } else if (cost <= 2) {
      score += 2.2; // 1s and 2s are super tile-efficient
    }
  }

  // Efficiency: penalize spending extra wilds unnecessarily
  if (move.tileColor !== wild) {
    score -= move.wildCount * 1.3;
  }

  // Strategic carry check: don't burn next round's wild color on low-value plays in Rounds 1-5
  if (difficulty !== 'apprentice' && state.round < SP_MAX_ROUNDS && move.tileColor === nextWild) {
    const baseSpent = move.tileColor === wild ? 0 : cost - move.wildCount;
    if (bonusTiles === 0 && filledAfter < 5 && immediatePts <= 2) {
      score -= baseSpent * 2.2;
    }
  }

  // Penalize high tile cost slightly if it yields no bonus & doesn't advance a serious star
  if (cost >= 4 && bonusTiles === 0 && filledAfter < 4 && state.round < SP_MAX_ROUNDS) {
    score -= (cost - 2) * 1.4;
  }

  // In Round 6, every spent tile ALSO avoids a -1 unused penalty!
  if (state.round === SP_MAX_ROUNDS) {
    score += cost * 2.0;
  }

  return score;
}

/** Choose the best up-to-4 tiles to keep in corner storage when passing. */
export function chooseBestKeepTiles(state: SpGameState, player: SpPlayer): SpTileColor[] {
  if (state.round >= SP_MAX_ROUNDS) return [];
  if (player.pool.length <= SP_MAX_CORNER_KEEP) return [...player.pool];

  const nextWild = getNextRoundWildColor(state.round);
  const scored = player.pool.map((color, index) => {
    let v = colorValueForPlayer(state, player, color);
    if (color === nextWild) v += 10; // Always prioritize carrying next round's wilds!
    return { color, index, v };
  });
  scored.sort((a, b) => b.v - a.v);
  return scored.slice(0, SP_MAX_CORNER_KEEP).map((x) => x.color);
}

/** Choose Phase 2 action: either a placement or passing (with keepTiles). */
export function chooseSpAIPlaceOrPass(
  state: SpGameState,
  difficulty: SpThinking
): { kind: 'place'; move: SpPlaceMove } | { kind: 'pass'; move: SpPassMove } {
  const player = state.players[state.currentPlayerIndex];
  const legal = getLegalPlacements(state, player, false);

  if (legal.length === 0) {
    return { kind: 'pass', move: { keepTiles: chooseBestKeepTiles(state, player) } };
  }

  let bestMove = legal[0];
  let bestScore = -Infinity;
  const scored: { move: Exclude<SpAnyMove, { kind: 'draft' | 'pick' }>; score: number }[] = [];

  for (let i = 0; i < legal.length; i++) {
    let s = evaluatePlacement(state, player, legal[i], difficulty);
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 2246822519)) >>> 0) % 100) / 100;
      s += jitter * APPRENTICE_NOISE;
    }
    scored.push({ move: { kind: 'place', move: legal[i] }, score: s });
    if (s > bestScore) {
      bestScore = s;
      bestMove = legal[i];
    }
  }

  if (difficulty === 'master') {
    // Passing early is weighed on a comparable scale to placements so Master can save next-round wilds
    const keepTiles = chooseBestKeepTiles(state, player);
    const nextWild = getNextRoundWildColor(state.round);
    const passHeuristic =
      state.round < SP_MAX_ROUNDS
        ? keepTiles.reduce((sum, c) => sum + (c === nextWild ? 3.5 : 1.5), 0) -
          Math.max(0, player.pool.length - keepTiles.length) * 3.0
        : -player.pool.length * 3.0;
    const candidates = scored.sort((a, b) => b.score - a.score).slice(0, 8);
    candidates.push({ move: { kind: 'pass', move: { keepTiles } }, score: passHeuristic });
    return chooseSpMasterMove(state, candidates, candidates.length);
  }

  // Strategic early pass: in Rounds 1-5, if pool has <= 4 tiles and all are next-round wilds (or best play is weak),
  // saving them for next round beats wasting them for 1-2 pts!
  if (difficulty !== 'apprentice' && state.round < SP_MAX_ROUNDS && player.pool.length <= SP_MAX_CORNER_KEEP) {
    const nextWild = getNextRoundWildColor(state.round);
    const nextWildCount = player.pool.filter((t) => t === nextWild).length;
    if (nextWildCount > 0 && bestMove.tileColor === nextWild && bestScore < 4.5) {
      return { kind: 'pass', move: { keepTiles: chooseBestKeepTiles(state, player) } };
    }
  }

  return { kind: 'place', move: bestMove };
}

/** Choose the best tile index from the 10-space central Supply during a bonus pick. */
export function chooseSpAIBonusPick(state: SpGameState, difficulty: SpThinking): number {
  const player = state.players[state.currentPlayerIndex];
  const wild = getWildColorForRound(state.round);
  const nextWild = getNextRoundWildColor(state.round);
  const poolCounts = countTileColors(player.pool);

  let bestIdx = -1;
  let bestScore = -Infinity;
  const scored: { move: { kind: 'pick'; index: number }; score: number }[] = [];
  const colorsSeen = new Set<SpTileColor>();

  for (let i = 0; i < state.supply.length; i++) {
    const tile = state.supply[i];
    if (tile === null) continue;
    let score = colorValueForPlayer(state, player, tile);

    if (tile === wild) score += 6.5;
    if (tile === nextWild && state.round < SP_MAX_ROUNDS) score += 3.0;
    if (poolCounts[tile] > 0) score += Math.min(3, poolCounts[tile]) * 1.1;

    // Bonus if this tile immediately unlocks a new placement on the board!
    const testCounts = { ...poolCounts, [tile]: poolCounts[tile] + 1 };
    for (const starId of SP_ALL_STARS) {
      const slots = player.stars[starId];
      const allowed = getAllowedColorsForStar(state.boardSide, starId, slots, player.stars);
      if (!allowed.includes(tile) && tile !== wild) continue;
      for (let s = 0; s < 6; s++) {
        if (slots[s] !== null) continue;
        const cost = getSpaceCost(state.boardSide, starId, s);
        const unlocks =
          tile === wild
            ? allowed.some((c) => (c === wild ? testCounts[wild] === cost : poolCounts[c] >= 1 && testCounts[c] + testCounts[wild] === cost))
            : testCounts[tile] + testCounts[wild] === cost;
        if (unlocks) {
          score += 2.8;
          break;
        }
      }
    }

    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 3266489917)) >>> 0) % 100) / 100;
      score += jitter * APPRENTICE_NOISE;
    }

    // Equal colors lead to the same position, so one of each is enough
    if (!colorsSeen.has(tile)) {
      colorsSeen.add(tile);
      scored.push({ move: { kind: 'pick', index: i }, score });
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (difficulty === 'master' && scored.length > 0) return chooseSpMasterMove(state, scored, 6).index;

  return bestIdx !== -1 ? bestIdx : state.supply.findIndex((t) => t !== null);
}

const COLOR_EN: Record<SpTileColor, string> = {
  purple: 'Purple',
  green: 'Green',
  orange: 'Orange',
  yellow: 'Yellow',
  blue: 'Blue',
  red: 'Red',
};

const COLOR_PT: Record<SpTileColor, string> = {
  purple: 'Roxo',
  green: 'Verde',
  orange: 'Laranja',
  yellow: 'Amarelo',
  blue: 'Azul',
  red: 'Vermelho',
};

const STAR_EN: Record<SpStarId, string> = {
  center: 'Center Star',
  purple: 'Purple Star',
  green: 'Green Star',
  orange: 'Orange Star',
  red: 'Red Star',
  blue: 'Blue Star',
  yellow: 'Yellow Star',
};

const STAR_PT: Record<SpStarId, string> = {
  center: 'Estrela Central',
  purple: 'Estrela Roxa',
  green: 'Estrela Verde',
  orange: 'Estrela Laranja',
  red: 'Estrela Vermelha',
  blue: 'Estrela Azul',
  yellow: 'Estrela Amarela',
};

/** Generate live tactical Coach advice for the active human player. */
export function getSpCoachAdvice(state: SpGameState): SpCoachAdvice | null {
  if (state.phase === 'draft') {
    const move = chooseSpAIDraft(state, 'master');
    if (!move) return null;
    const preview = previewDraftOutcome(state, move);
    const srcEn = move.source === 'factory' ? `Factory ${(move.factoryIndex ?? 0) + 1}` : 'the Center';
    const srcPt = move.source === 'factory' ? `a Fábrica ${(move.factoryIndex ?? 0) + 1}` : 'o Centro';
    const wildNoteEn = preview.extraWildTaken ? ' (+1 wild!)' : '';
    const wildNotePt = preview.extraWildTaken ? ' (+1 curinga!)' : '';
    return {
      kind: 'draft',
      draftMove: move,
      reasonEn: `Draft ${COLOR_EN[move.color]} from ${srcEn} for ${preview.taken.length} tile${preview.taken.length === 1 ? '' : 's'}${wildNoteEn}.`,
      reasonPt: `Pegue ${COLOR_PT[move.color]} de ${srcPt} (${preview.taken.length} peça${preview.taken.length === 1 ? '' : 's'}${wildNotePt}).`,
    };
  }

  if (state.phase === 'bonus_pick') {
    const idx = chooseSpAIBonusPick(state, 'master');
    if (idx < 0 || !state.supply[idx]) return null;
    const c = state.supply[idx]!;
    return {
      kind: 'bonus_pick',
      supplyIndex: idx,
      reasonEn: `Take ${COLOR_EN[c]} from the Supply to fuel your next star placement or next round's wilds.`,
      reasonPt: `Pegue ${COLOR_PT[c]} do Suprimento para impulsionar sua estrela ou os curingas da próxima rodada.`,
    };
  }

  if (state.phase === 'place') {
    const player = state.players[state.currentPlayerIndex];
    const decision = chooseSpAIPlaceOrPass(state, 'master');
    if (decision.kind === 'pass') {
      const keepCount = decision.move.keepTiles.length;
      return {
        kind: 'pass',
        keepTiles: decision.move.keepTiles,
        reasonEn:
          keepCount > 0
            ? `Pass and store ${keepCount} tile${keepCount === 1 ? '' : 's'} in your corners for next round.`
            : 'No profitable placements left — pass to finish the round.',
        reasonPt:
          keepCount > 0
            ? `Passe e guarde ${keepCount} peça${keepCount === 1 ? '' : 's'} nos cantos para a próxima rodada.`
            : 'Sem jogadas vantajosas restantes — passe para encerrar a rodada.',
      };
    }
    const move = decision.move;
    const cost = getSpaceCost(state.boardSide, move.starId, move.slotIndex);
    const pts = scoreStarPlacement(player.stars[move.starId], move.slotIndex);
    const bonuses = findNewlySurroundedBonuses(player, move.starId, move.slotIndex);
    const bonusTotal = bonuses.reduce((s, b) => s + b.rewardCount, 0);
    const bonusEn = bonusTotal > 0 ? ` + ${bonusTotal} Supply bonus tile${bonusTotal === 1 ? '' : 's'}!` : '';
    const bonusPt = bonusTotal > 0 ? ` + ${bonusTotal} peça${bonusTotal === 1 ? '' : 's'} bônus do Suprimento!` : '';
    const starNameEn = state.boardSide === 'monochrome' ? `Star (${move.starId})` : STAR_EN[move.starId];
    const starNamePt = state.boardSide === 'monochrome' ? `Estrela (${move.starId})` : STAR_PT[move.starId];

    return {
      kind: 'place',
      placeMove: move,
      reasonEn: `Place ${COLOR_EN[move.tileColor]} on ${starNameEn} #${cost} for +${pts} pts${bonusEn}`,
      reasonPt: `Coloque ${COLOR_PT[move.tileColor]} na ${starNamePt} #${cost} por +${pts} pts${bonusPt}`,
    };
  }

  return null;
}

export { SP_TILE_COLORS };
