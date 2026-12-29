import type { AIDifficulty } from '../../types/game';
import { chooseBestDomePlacement, chooseBestTilingColumn } from './reducer';
import {
  computeBrokenTilePenalty,
  getLegalDuelActions,
  getMoonAccessibleCount,
  getValidTilingColumns,
} from './rules';
import type { DuelAction, DuelColor, DuelGameState, DuelRotation } from './types';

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
      ? avail[state.rngState % avail.length]
      : avail.find((a) => a.plate.kind === 'joker') ?? avail[0];

  const placement = chooseBestDomePlacement(player, chosen.plate);
  return { marketIndex: chosen.idx, domeSlot: placement.domeSlot, rotation: placement.rotation };
}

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
    action.kind === 'draft_sun' && action.factoryIndex === 0 && state.largeFactoryHasFirstToken;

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
    if (revealsChip && player.bonusTakenThisRound < 2) score += 1.6;
  }

  return score;
}

export function chooseDuelAIAction(state: DuelGameState, difficulty: AIDifficulty): DuelAction {
  const actions = getLegalDuelActions(state);
  if (actions.length <= 1) return actions[0];

  let best = actions[0];
  let bestScore = -Infinity;

  for (let i = 0; i < actions.length; i++) {
    let s = scoreDuelAction(state, actions[i], difficulty);
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 2654435761)) >>> 0) % 100) / 100;
      s += jitter * 6.0;
    } else if (difficulty === 'artisan') {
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
        reasonEn: 'Pass now to avoid taking unwanted tiles and head straight to Dome-Tiling.',
        reasonPt: 'Passe agora para evitar peças indesejadas e avançar para a pontuação da Cúpula.',
      };
  }
}
