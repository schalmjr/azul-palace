import type { AIDifficulty } from '../../types/game';
import { shuffleSeeded } from '../../engine/constants';
import { chooseByLookahead } from '../lookahead';
import { DUEL_BONUS_CHIPS_PER_ROUND, DUEL_GRID_SIZE, evaluateScoringTablet, getCeilingTile } from './plates';
import { applyDuelAction, chooseBestDomePlacement, chooseBestTilingColumn } from './reducer';
import {
  computeBrokenTilePenalty,
  getLegalDuelActions,
  getMoonAccessibleCount,
  getValidTilingColumns,
  takesFromLargeMoon,
} from './rules';
import type { DuelAction, DuelColor, DuelGameState, DuelPlayer, DuelRotation } from './types';

export interface DuelCoachAdvice {
  action: DuelAction;
  reasonEn: string;
  reasonPt: string;
}

const COLOR_EN: Record<DuelColor, string> = {
  blue: 'Dark Blue',
  cyan: 'Light Blue',
  yellow: 'Yellow',
  red: 'Red',
  black: 'Black',
};

const COLOR_PT: Record<DuelColor, string> = {
  blue: 'Azul Escuro',
  cyan: 'Azul Claro',
  yellow: 'Amarelo',
  red: 'Vermelho',
  black: 'Preto',
};

export function chooseDuelAISetupDome(
  state: DuelGameState,
  difficulty: AIDifficulty
): { marketIndex: number; domeSlot: number; rotation: DuelRotation } {
  const player = state.players[state.currentPlayerIndex];
  const avail = state.domeMarket
    .map((plate, idx) => (plate ? { plate, idx } : null))
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (avail.length === 0) return { marketIndex: 0, domeSlot: 0, rotation: 0 };
  const chosen =
    difficulty === 'apprentice'
      ? avail[(state.rngState >>> 0) % avail.length]
      : avail.find((a) => a.plate.kind === 'joker') ?? avail[0];

  const placement = chooseBestDomePlacement(player, chosen.plate);
  return { marketIndex: chosen.idx, domeSlot: placement.domeSlot, rotation: placement.rotation };
}

/** How far off the Apprentice's judgement of a move can be. Larger means more mistakes. */
const APPRENTICE_NOISE = 20;

function scoreDuelAction(state: DuelGameState, action: DuelAction, difficulty: AIDifficulty): number {
  const player = state.players[state.currentPlayerIndex];

  if (action.kind === 'pass') {
    return -1.5;
  }

  if (action.kind === 'claim_dome_market') {
    const plate = state.domeMarket[action.marketIndex];
    if (!plate) return -99;
    let score = plate.kind === 'joker' ? 8.2 : 7.6;
    // Slight preference to draft domes early in rounds 1-4 so pattern lines align
    if (player.domeTokensLeft === 2) score += 1.4;
    if (state.scoringTablets.includes('all_jokers') && plate.kind === 'joker') score += 1.5;
    if (state.scoringTablets.includes('empty_specials') && plate.kind === 'special') score -= 1.2;
    return score;
  }

  if (action.kind === 'claim_dome_deck') {
    const hasMarket = state.domeMarket.some((m) => m !== null);
    return hasMarket ? 2.0 : 6.2;
  }

  if (action.kind === 'take_bonus_chip') {
    const chip = state.factories[action.factoryIndex]?.bonusChip;
    if (!chip) return -99;
    let score = 4.5;
    // Big value if matching an already-started line or completing a pair of chips!
    if (player.lines.some((l) => l.color === chip && l.count < l.capacity)) score += 3.5;
    if (player.bonusChips.includes(chip)) score += 2.8;
    return score;
  }

  // Draft Sun or Moon
  const count =
    action.kind === 'draft_sun'
      ? state.factories[action.factoryIndex].sun.filter((t) => t === action.color).length
      : getMoonAccessibleCount(state.factories, action.color);

  const takesFirst =
    action.kind === 'draft_moon' &&
    state.largeFactoryHasFirstToken &&
    takesFromLargeMoon(state.factories, action.color);

  if (action.targetLine === 'broken') {
    const prevPen = computeBrokenTilePenalty(player.brokenTiles.length);
    const nextPen = computeBrokenTilePenalty(player.brokenTiles.length + count);
    return -(nextPen - prevPen) * 2.5 - (takesFirst ? 1.8 : 0) - 5;
  }

  const line = player.lines[action.targetLine];
  const spaceLeft = line.capacity - line.count;
  const placed = Math.min(spaceLeft, count);
  const overflow = count - placed;
  const completes = line.count + placed === line.capacity;

  const prevPen = computeBrokenTilePenalty(player.brokenTiles.length);
  const nextPen = computeBrokenTilePenalty(player.brokenTiles.length + overflow);
  const brokenCost = nextPen - prevPen;

  let score = placed * 3.1 - brokenCost * 2.6;
  if (takesFirst) {
    // First player token costs -2 pts, worth ~+1.5 in tempo early, less in Round 5 (tiebreaker only)
    score += state.round < 5 ? -0.6 : -1.2;
  }

  const validCols = getValidTilingColumns(player, action.targetLine, action.color);
  if (validCols.length > 0) {
    score += 2.2;
    if (completes) {
      const bestCol = chooseBestTilingColumn(player, action.targetLine, action.color);
      score += 5.5 + (bestCol === 0 || bestCol === 5 ? 0.5 : 0.3);
    }
  } else {
    // No dome yet for this color in this row — risky late in the game!
    score -= state.round >= 4 ? 4.5 : 1.0;
  }

  if (action.kind === 'draft_moon' && difficulty !== 'apprentice') {
    // Bonus if draining a small factory reveals a Bonus Chip we can claim!
    const revealsChip = state.factories.some(
      (f) => !f.isLarge && f.sun.length === 0 && f.moon.length > 0 && f.moon.every((t) => t === action.color)
    );
    if (revealsChip && player.bonusTakenThisRound < DUEL_BONUS_CHIPS_PER_ROUND) score += 1.6;
  }

  return score;
}

/** Rough worth of a player's position between rounds: points, scoring tablets in reach, and work in progress. */
function valueDuelPlayer(state: DuelGameState, player: DuelPlayer): number {
  if (state.phase === 'game_over') return player.score;
  const roundsLeft = 6 - state.round;
  let value = player.score + player.bonusChips.length * 0.6;
  for (const line of player.lines) {
    if (line.count > 0) value += (line.count / line.capacity) * 3.5;
  }
  for (const dome of player.domes) {
    if (!dome) continue;
    value += dome.tiles.filter((t) => t !== null).length * 0.25 * roundsLeft;
  }
  for (const tablet of state.scoringTablets) {
    value += evaluateScoringTablet(player, tablet) * (tablet === 'empty_specials' ? 0.4 : 1);
    if (tablet !== 'complete_columns' && tablet !== 'complete_rows') continue;
    // Partly filled columns and rows count for more the closer they are to scoring
    for (let i = 0; i < DUEL_GRID_SIZE; i++) {
      let filled = 0;
      for (let j = 0; j < DUEL_GRID_SIZE; j++) {
        const tile = tablet === 'complete_columns' ? getCeilingTile(player, j, i) : getCeilingTile(player, i, j);
        if (tile !== null) filled++;
      }
      if (filled < DUEL_GRID_SIZE) {
        value += (tablet === 'complete_columns' ? 7 : 3) * (filled / DUEL_GRID_SIZE) ** 2 * 0.7;
      }
    }
  }
  return value;
}

/** Copy for lookahead: the pile order, hidden chips and bag are reshuffled so Master cannot peek at them. */
function imagineDuelWorld(state: DuelGameState, seed: number): DuelGameState {
  const pile = shuffleSeeded(state.domeDeck, seed);
  const bag = shuffleSeeded(state.bag, pile.rngState);
  const hidden = state.factories.flatMap((f) => (f.bonusChip !== null && !f.bonusRevealed ? [f.bonusChip] : []));
  const chips = shuffleSeeded([...hidden, ...state.bonusChipDeck], bag.rngState);
  const chipPool = [...chips.items];
  return {
    ...state,
    privacyHandoff: false,
    players: [
      { ...state.players[0], isAI: true },
      { ...state.players[1], isAI: true },
    ],
    domeDeck: pile.items,
    bag: bag.items,
    factories: state.factories.map((f) =>
      f.bonusChip !== null && !f.bonusRevealed ? { ...f, bonusChip: chipPool.pop()! } : f
    ),
    bonusChipDeck: chipPool,
    rngState: chips.rngState,
  };
}

function chooseDuelMasterAction(state: DuelGameState, actions: DuelAction[]): DuelAction {
  const me = state.currentPlayerIndex;
  return chooseByLookahead(
    actions.map((move) => ({ move, score: scoreDuelAction(state, move, 'master') })),
    12,
    {
      worlds: [1, 2].map((n) => imagineDuelWorld(state, state.rngState + state.turnNumber * 7919 + n)),
      apply: applyDuelAction,
      step: (s) => applyDuelAction(s, bestHeuristicDuelAction(s)),
      done: (s) => s.phase !== 'play' || s.round !== state.round,
      value: (s) =>
        valueDuelPlayer(s, s.players[me]) -
        valueDuelPlayer(s, s.players[1 - me]) +
        (s.phase !== 'game_over' && s.firstPlayerIndex === me ? 1 : 0),
    }
  );
}

function bestHeuristicDuelAction(state: DuelGameState): DuelAction {
  const actions = getLegalDuelActions(state);
  let best = actions[0];
  let bestScore = -Infinity;
  for (const action of actions) {
    const s = scoreDuelAction(state, action, 'master');
    if (s > bestScore) {
      bestScore = s;
      best = action;
    }
  }
  return best;
}

export function chooseDuelAIAction(state: DuelGameState, difficulty: AIDifficulty): DuelAction {
  const actions = getLegalDuelActions(state);
  if (actions.length <= 1) return actions[0];
  if (difficulty === 'master') return chooseDuelMasterAction(state, actions);

  let best = actions[0];
  let bestScore = -Infinity;

  for (let i = 0; i < actions.length; i++) {
    let s = scoreDuelAction(state, actions[i], difficulty);
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 2654435761)) >>> 0) % 100) / 100;
      s += jitter * APPRENTICE_NOISE;
    } else {
      const jitter = (((state.rngState ^ ((i + 1) * 1597334677)) >>> 0) % 100) / 100;
      s += jitter * 1.4;
    }
    if (s > bestScore) {
      bestScore = s;
      best = actions[i];
    }
  }

  return best;
}

export function getDuelCoachAdvice(state: DuelGameState): DuelCoachAdvice | null {
  if (state.phase !== 'play') return null;
  const action = chooseDuelAIAction(state, 'master');
  if (!action) return null;

  switch (action.kind) {
    case 'claim_dome_market':
      return {
        action,
        reasonEn: `Claim Dome-Plate #${action.marketIndex + 1} from the display to expand your 6×6 ceiling before drafting more tiles.`,
        reasonPt: `Pegue a Placa de Cúpula #${action.marketIndex + 1} do mercado para expandir seu teto 6×6.`,
      };
    case 'claim_dome_deck':
      return {
        action,
        reasonEn: 'Spend 1 pt to draw a Dome-Plate from the deck and keep your ceiling growing.',
        reasonPt: 'Gaste 1 pt para comprar uma Placa de Cúpula do baralho.',
      };
    case 'take_bonus_chip': {
      const chip = state.factories[action.factoryIndex]?.bonusChip ?? 'blue';
      return {
        action,
        reasonEn: `Claim the revealed ${COLOR_EN[chip]} Bonus Chip from Factory ${action.factoryIndex + 1} to help finish pattern lines.`,
        reasonPt: `Pegue a Ficha Bônus ${COLOR_PT[chip]} revelada na Fábrica ${action.factoryIndex + 1} para completar linhas.`,
      };
    }
    case 'draft_sun': {
      const srcEn = action.factoryIndex === 0 ? 'the Large Factory Sun' : `Factory ${action.factoryIndex + 1} Sun`;
      const srcPt = action.factoryIndex === 0 ? 'o Sol da Fábrica Grande' : `o Sol da Fábrica ${action.factoryIndex + 1}`;
      const dstEn = action.targetLine === 'broken' ? 'Broken Tiles' : `Line ${action.targetLine + 1}`;
      const dstPt = action.targetLine === 'broken' ? 'Peças Quebradas' : `Linha ${action.targetLine + 1}`;
      return {
        action,
        reasonEn: `Draft ${COLOR_EN[action.color]} from ${srcEn} onto ${dstEn}.`,
        reasonPt: `Pegue ${COLOR_PT[action.color]} de ${srcPt} para a ${dstPt}.`,
      };
    }
    case 'draft_moon': {
      const dstEn = action.targetLine === 'broken' ? 'Broken Tiles' : `Line ${action.targetLine + 1}`;
      const dstPt = action.targetLine === 'broken' ? 'Peças Quebradas' : `Linha ${action.targetLine + 1}`;
      return {
        action,
        reasonEn: `Collect ${COLOR_EN[action.color]} from the top of the Moon stacks onto ${dstEn}.`,
        reasonPt: `Colete ${COLOR_PT[action.color]} do topo das Luas para a ${dstPt}.`,
      };
    }
    case 'pass':
      return {
        action,
        reasonEn: 'No other action is possible, so pass and move on to Dome-Tiling.',
        reasonPt: 'Nenhuma outra ação é possível: passe e avance para a pontuação da Cúpula.',
      };
  }
}
