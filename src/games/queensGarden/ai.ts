import type { AIDifficulty } from '../../types/game';
import { shuffleSeeded } from '../../engine/constants';
import { chooseByLookahead } from '../lookahead';
import { applyQgAction } from './reducer';
import { getHexNeighbors, QG_PATTERN_VALUE, QG_ROUND_WHEEL } from './hex';
import {
  computeQgFinalBreakdown,
  findBestPayment,
  getLegalQgActions,
  previewAcquire,
} from './rules';
import type { QgAction, QgColor, QgGameState, QgPattern, QgPlayer } from './types';

export interface QgCoachAdvice {
  action: QgAction;
  reasonEn: string;
  reasonPt: string;
}

const COLOR_EN: Record<QgColor, string> = {
  purple: 'Purple',
  blue: 'Blue',
  green: 'Dark Green',
  lime: 'Light Green',
  yellow: 'Yellow',
  lavender: 'Lavender',
};
const COLOR_PT: Record<QgColor, string> = {
  purple: 'Roxo',
  blue: 'Azul',
  green: 'Verde Escuro',
  lime: 'Verde Claro',
  yellow: 'Amarelo',
  lavender: 'Lilás',
};

const PATTERN_EN: Record<QgPattern, string> = {
  tree: 'Tree (1)',
  bird: 'Bird (2)',
  butterfly: 'Butterfly (3)',
  flower: 'Flower (4)',
  star: 'Star (5)',
  mosaic: 'Mosaic (6)',
};
const PATTERN_PT: Record<QgPattern, string> = {
  tree: 'Árvore (1)',
  bird: 'Pássaro (2)',
  butterfly: 'Borboleta (3)',
  flower: 'Flor (4)',
  star: 'Estrela (5)',
  mosaic: 'Mosaico (6)',
};

/** How far off the Apprentice's judgement of a move can be. Larger means more mistakes. */
const APPRENTICE_NOISE = 16;

type PaymentCache = {
  tiles: Map<number, ReturnType<typeof findBestPayment>>;
  expansions: Map<number, ReturnType<typeof findBestPayment>>;
};

function createPaymentCache(): PaymentCache {
  return { tiles: new Map(), expansions: new Map() };
}

function getCachedTilePayment(player: QgPlayer, tileIndex: number, cache?: PaymentCache) {
  if (cache?.tiles.has(tileIndex)) return cache.tiles.get(tileIndex)!;
  const tile = player.storageTiles[tileIndex];
  const plan = tile
    ? findBestPayment(player, tile.color, tile.pattern, { kind: 'tile', index: tileIndex })
    : null;
  cache?.tiles.set(tileIndex, plan);
  return plan;
}

function getCachedExpansionPayment(player: QgPlayer, expansionIndex: number, cache?: PaymentCache) {
  if (cache?.expansions.has(expansionIndex)) return cache.expansions.get(expansionIndex)!;
  const exp = player.storageExpansions[expansionIndex];
  const plan = exp
    ? findBestPayment(player, exp.color, exp.pattern, { kind: 'expansion', index: expansionIndex })
    : null;
  cache?.expansions.set(expansionIndex, plan);
  return plan;
}

function scoreQgAction(
  state: QgGameState,
  action: QgAction,
  difficulty: AIDifficulty,
  cache?: PaymentCache
): number {
  const player = state.players[state.currentPlayerIndex];
  const curWheel = QG_ROUND_WHEEL[state.round] ?? [];

  if (action.kind === 'pass') {
    // Pass when storage is empty or no worthwhile actions left
    return player.storageTiles.length === 0 ? 1.5 : -2.5;
  }

  if (action.kind === 'acquire_color' || action.kind === 'acquire_pattern') {
    const criteria =
      action.kind === 'acquire_color'
        ? { kind: 'color' as const, color: action.color }
        : { kind: 'pattern' as const, pattern: action.pattern };
    const prev = previewAcquire(state, player, criteria);
    let score = prev.tiles.length * 3.4 + prev.expansions.length * 4.5;
    // Slight caution in Round 4 so we don't hoard unplayable tiles that cost negative points!
    if (state.round === 4 && player.storageTiles.length >= 6) {
      score -= 4.5;
    }
    // Bonus if acquired color/pattern matches current wheel
    for (const w of curWheel) {
      if (action.kind === 'acquire_color' && w.kind === 'color' && w.color === action.color) score += 2.0;
      if (action.kind === 'acquire_pattern' && w.kind === 'pattern' && w.pattern === action.pattern) score += 2.2;
    }
    return score;
  }

  if (action.kind === 'place_tile') {
    const tile = player.storageTiles[action.tileIndex];
    const cell = player.cells[action.targetKey];
    if (!tile || !cell) return -99;
    const payment = getCachedTilePayment(player, action.tileIndex, cache);
    if (!payment) return -99;

    const val = QG_PATTERN_VALUE[tile.pattern];
    let score = 7.5 + val * 1.9 - payment.jokersUsed * 2.2 - payment.expansionIndices.length * 3.0;

    // Reward wheel matches (for current & upcoming rounds!)
    for (const w of curWheel) {
      if (w.kind === 'color' && w.color === tile.color) score += w.pointsPerHex * 1.6;
      if (w.kind === 'pattern' && w.pattern === tile.pattern) score += w.pointsPerHex * 1.6;
    }

    // Reward building connected groups (actual color/pattern matches) + encircling garden features for free Jokers!
    let matchingNeighbors = 0;
    let adjacentFeatures = 0;
    for (const nb of getHexNeighbors(cell.q, cell.r)) {
      const nbCell = player.cells[nb.key];
      if (!nbCell) continue;
      if (nbCell.tile && (nbCell.tile.color === tile.color || nbCell.tile.pattern === tile.pattern)) {
        matchingNeighbors++;
      }
      if (nbCell.feature && !nbCell.featureScored) {
        adjacentFeatures++;
        // Check if this completes the ring of 6!
        const filledAround = getHexNeighbors(nbCell.q, nbCell.r).filter(
          (x) => x.key === cell.key || Boolean(player.cells[x.key]?.tile)
        ).length;
        if (filledAround === 6) score += 8.5;
      }
    }
    score += matchingNeighbors * (difficulty === 'apprentice' ? 1.5 : 3.4) + adjacentFeatures * 1.1;

    // Round 4 urgency: placing avoids negative leftover penalty!
    if (state.round === 4) score += val * 1.2 + payment.tileIndices.length * 1.8;

    return score;
  }

  if (action.kind === 'place_expansion') {
    const exp = player.storageExpansions[action.expansionIndex];
    if (!exp) return -99;
    const payment = getCachedExpansionPayment(player, action.expansionIndex, cache);
    if (!payment) return -99;
    const val = QG_PATTERN_VALUE[exp.pattern];
    // Pavilions unlock 5 new empty hexes + 1 printed hex + +3 Jokers when surrounded!
    return 8.0 + val * 1.6 - payment.jokersUsed * 2.4;
  }

  return -8.0;
}

/** Rough worth of a player's position between rounds: points if the match ended now, plus useful storage. */
function valueQgPlayer(state: QgGameState, player: QgPlayer): number {
  if (state.phase === 'game_over') return player.score;
  const now = computeQgFinalBreakdown(player);
  return (
    now.inGameScore +
    now.colorGroupPoints +
    now.patternGroupPoints +
    now.sixGroupBonus +
    player.jokers * 1.6 +
    player.storageTiles.length * 1.2 +
    player.storageExpansions.length * 2
  );
}

function bestHeuristicQgAction(state: QgGameState): QgAction | undefined {
  const actions = getLegalQgActions(state);
  if (actions.length === 0) return undefined;
  const cache = createPaymentCache();
  let best = actions[0];
  let bestScore = -Infinity;
  for (const action of actions) {
    const s = scoreQgAction(state, action, 'master', cache);
    if (s > bestScore) {
      bestScore = s;
      best = action;
    }
  }
  return best;
}

function chooseQgMasterAction(state: QgGameState, actions: QgAction[]): QgAction {
  const me = state.currentPlayerIndex;
  const others = state.players.length - 1;
  // Bag and face-down expansions are reshuffled so Master cannot peek at them
  const bag = shuffleSeeded(state.bag, state.rngState + state.turnNumber);
  const stack = shuffleSeeded(state.roundStack, bag.rngState);
  const world: QgGameState = {
    ...state,
    privacyHandoff: false,
    players: state.players.map((p) => ({ ...p, isAI: true })),
    bag: bag.items,
    roundStack: stack.items,
    rngState: stack.rngState,
  };
  const cache = createPaymentCache();
  return chooseByLookahead(
    actions.map((move) => ({ move, score: scoreQgAction(state, move, 'master', cache) })),
    10,
    {
      worlds: [world],
      heuristicWeight: 0.3,
      apply: applyQgAction,
      step: (s) => {
        const move = bestHeuristicQgAction(s);
        return move ? applyQgAction(s, move) : s;
      },
      done: (s) => s.phase === 'game_over' || s.round !== state.round,
      value: (s) =>
        s.players.reduce((sum, p, i) => sum + (i === me ? 1 : -1 / others) * valueQgPlayer(s, p), 0),
    }
  );
}

export function chooseQgAIAction(state: QgGameState, difficulty: AIDifficulty): QgAction {
  const actions = getLegalQgActions(state);
  if (actions.length <= 1) return actions[0];
  if (difficulty === 'master') return chooseQgMasterAction(state, actions);

  const cache = createPaymentCache();
  let best = actions[0];
  let bestScore = -Infinity;

  for (let i = 0; i < actions.length; i++) {
    let s = scoreQgAction(state, actions[i], difficulty, cache);
    if (difficulty === 'apprentice') {
      const jitter = (((state.rngState ^ ((i + 1) * 2654435761)) >>> 0) % 100) / 100;
      s += jitter * APPRENTICE_NOISE;
    } else {
      const jitter = (((state.rngState ^ ((i + 1) * 1597334677)) >>> 0) % 100) / 100;
      s += jitter * 1.5;
    }
    if (s > bestScore) {
      bestScore = s;
      best = actions[i];
    }
  }

  return best;
}

export function getQgCoachAdvice(state: QgGameState): QgCoachAdvice | null {
  if (state.phase !== 'play') return null;
  const action = chooseQgAIAction(state, 'master');
  if (!action) return null;
  const player = state.players[state.currentPlayerIndex];

  switch (action.kind) {
    case 'acquire_color':
      return {
        action,
        reasonEn: `Acquire all distinct ${COLOR_EN[action.color]} hexes from the Display to build color groups and pay costs cleanly.`,
        reasonPt: `Colete todos os hexágonos distintos da cor ${COLOR_PT[action.color]} para formar grupos e pagar custos.`,
      };
    case 'acquire_pattern':
      return {
        action,
        reasonEn: `Acquire all distinct ${PATTERN_EN[action.pattern]} hexes from the Display.`,
        reasonPt: `Colete todos os hexágonos distintos de ${PATTERN_PT[action.pattern]} na mesa.`,
      };
    case 'place_tile': {
      const t = player.storageTiles[action.tileIndex];
      return {
        action,
        reasonEn: `Plant your ${COLOR_EN[t.color]} ${PATTERN_EN[t.pattern]} onto the highlighted hex to grow your garden groups.`,
        reasonPt: `Plante ${PATTERN_PT[t.pattern]} ${COLOR_PT[t.color]} no hexágono destacado para expandir seus grupos.`,
      };
    }
    case 'place_expansion': {
      const e = player.storageExpansions[action.expansionIndex];
      return {
        action,
        reasonEn: `Install your ${COLOR_EN[e.color]} ${PATTERN_EN[e.pattern]} Pavilion Expansion to unlock 5 new spaces and +1 pt/round.`,
        reasonPt: `Instale sua Expansão de Pavilhão (${PATTERN_PT[e.pattern]} ${COLOR_PT[e.color]}) para abrir 5 espaços e +1 pt/rodada.`,
      };
    }
    case 'buy_facedown_expansion':
      return {
        action,
        reasonEn: 'Buy a blank Expansion (-6 pts) to open 7 fresh garden hexes.',
        reasonPt: 'Compre uma Expansão em branco (-6 pts) para abrir 7 novos espaços.',
      };
    case 'pass':
      return {
        action,
        reasonEn: 'Pass now to enter Round Wheel Scoring without taking unplayable tiles.',
        reasonPt: 'Passe agora para pontuar na Roda da Rodada sem acumular peças sobrando.',
      };
  }
}
