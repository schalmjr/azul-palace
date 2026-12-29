import { hashStringToSeed, shuffleSeeded } from '../../engine/constants';
import { pickBotNames } from '../../engine/gameReducer';
import {
  createEmptyStars,
  createFullSpBag,
  getSpaceCost,
  getWildColorForRound,
  SP_ALL_STARS,
  SP_FACTORY_COUNT_BY_PLAYERS,
  SP_FACTORY_SIZE,
  SP_MAX_CORNER_KEEP,
  SP_MAX_ROUNDS,
  SP_MIN_SCORE,
  SP_STARTING_SCORE,
  SP_SUPPLY_SIZE,
} from './board';
import {
  computeFinalBreakdown,
  findNewlySurroundedBonuses,
  getLegalDraftMoves,
  isLegalPlacement,
  previewDraftOutcome,
  scoreStarPlacement,
} from './rules';
import type {
  SpDraftMove,
  SpGameState,
  SpNewGameOptions,
  SpPassMove,
  SpPlaceMove,
  SpPlayer,
  SpTileColor,
} from './types';

const PLAYER_AVATARS = ['👑', '🧭', '🦚', '☀️'] as const;
const PLAYER_ACCENTS = ['#c084fc', '#34d399', '#fb923c', '#38bdf8'] as const;

function drawTilesFromBag(
  bag: readonly SpTileColor[],
  tower: readonly SpTileColor[],
  count: number,
  rngState: number
): { drawn: SpTileColor[]; bag: SpTileColor[]; tower: SpTileColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const drawn: SpTileColor[] = [];

  for (let i = 0; i < count; i++) {
    if (nextBag.length === 0) {
      if (nextTower.length === 0) break;
      const shuffled = shuffleSeeded(nextTower, nextRng);
      nextBag = shuffled.items;
      nextRng = shuffled.rngState;
      nextTower = [];
    }
    const tile = nextBag.pop();
    if (tile) drawn.push(tile);
  }

  return { drawn, bag: nextBag, tower: nextTower, rngState: nextRng };
}

function refillSupply(
  supply: readonly (SpTileColor | null)[],
  bag: readonly SpTileColor[],
  tower: readonly SpTileColor[],
  rngState: number
): { supply: (SpTileColor | null)[]; bag: SpTileColor[]; tower: SpTileColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const nextSupply = [...supply];

  for (let i = 0; i < SP_SUPPLY_SIZE; i++) {
    if (nextSupply[i] === null) {
      const res = drawTilesFromBag(nextBag, nextTower, 1, nextRng);
      nextBag = res.bag;
      nextTower = res.tower;
      nextRng = res.rngState;
      nextSupply[i] = res.drawn[0] ?? null;
    }
  }

  return { supply: nextSupply, bag: nextBag, tower: nextTower, rngState: nextRng };
}

function dealFactories(
  factoryCount: number,
  bag: readonly SpTileColor[],
  tower: readonly SpTileColor[],
  rngState: number
): { factories: SpTileColor[][]; bag: SpTileColor[]; tower: SpTileColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const factories: SpTileColor[][] = [];

  for (let f = 0; f < factoryCount; f++) {
    const res = drawTilesFromBag(nextBag, nextTower, SP_FACTORY_SIZE, nextRng);
    nextBag = res.bag;
    nextTower = res.tower;
    nextRng = res.rngState;
    factories.push(res.drawn);
  }

  return { factories, bag: nextBag, tower: nextTower, rngState: nextRng };
}

function removeTilesFromPool(pool: readonly SpTileColor[], toRemove: readonly SpTileColor[]): SpTileColor[] {
  const remaining = [...pool];
  for (const tile of toRemove) {
    const idx = remaining.indexOf(tile);
    if (idx !== -1) remaining.splice(idx, 1);
  }
  return remaining;
}

function clampKeepTiles(pool: readonly SpTileColor[], requested: readonly SpTileColor[], maxKeep: number): SpTileColor[] {
  const avail = [...pool];
  const kept: SpTileColor[] = [];
  for (const tile of requested) {
    if (kept.length >= maxKeep) break;
    const idx = avail.indexOf(tile);
    if (idx !== -1) {
      avail.splice(idx, 1);
      kept.push(tile);
    }
  }
  return kept;
}

export function createSummerPavilionGame(options: SpNewGameOptions): SpGameState {
  const seed = options.seed ?? hashStringToSeed(`sp-${Date.now()}-${Math.random()}`);
  const botNames = pickBotNames(options.playerCount - 1, seed, options.playerNames ?? []);

  const players: SpPlayer[] = [];
  for (let i = 0; i < options.playerCount; i++) {
    const isAI = options.mode === 'solo' && i > 0;
    const customName = options.playerNames?.[i]?.trim();
    const defaultName = isAI ? botNames[i - 1] : i === 0 ? 'You' : `Player ${i + 1}`;
    players.push({
      id: `sp-p${i + 1}`,
      name: customName || defaultName,
      isAI,
      ...(isAI ? { aiDifficulty: options.aiDifficulty } : {}),
      avatar: PLAYER_AVATARS[i % PLAYER_AVATARS.length],
      accentColor: PLAYER_ACCENTS[i % PLAYER_ACCENTS.length],
      score: SP_STARTING_SCORE,
      pool: [],
      cornerStorage: [],
      stars: createEmptyStars(),
      claimedBonuses: [],
      passed: false,
      hasFirstPlayerToken: false,
    });
  }

  const shuffledBag = shuffleSeeded(createFullSpBag(), seed);
  let bag = shuffledBag.items;
  let tower: SpTileColor[] = [];
  let rngState = shuffledBag.rngState;

  // Fill 10-space central supply
  const supplyInit = refillSupply(Array(SP_SUPPLY_SIZE).fill(null), bag, tower, rngState);
  bag = supplyInit.bag;
  tower = supplyInit.tower;
  rngState = supplyInit.rngState;

  // Fill 5 / 7 / 9 factories with 4 tiles each
  const factoryCount = SP_FACTORY_COUNT_BY_PLAYERS[options.playerCount];
  const dealt = dealFactories(factoryCount, bag, tower, rngState);
  bag = dealt.bag;
  tower = dealt.tower;
  rngState = dealt.rngState;

  const gameId = `sp-${seed.toString(36)}-${Date.now().toString(36).slice(-4)}`;

  return {
    edition: 'summer_pavilion',
    gameId,
    mode: options.mode,
    boardSide: options.boardSide,
    round: 1,
    phase: 'draft',
    players,
    currentPlayerIndex: 0,
    firstPlayerIndex: 0,
    factories: dealt.factories,
    center: [],
    centerHasFirstPlayerToken: true,
    supply: supplyInit.supply,
    bag,
    tower,
    pendingBonusPicks: 0,
    pendingBonusSourceIds: [],
    winnerIndices: [],
    coachEnabled: options.coachEnabled,
    privacyHandoff: options.mode === 'pass_and_play' ? options.privacyHandoff : false,
    rngState,
    turnNumber: 1,
    log: [`Round 1 begins! Wild color: ${getWildColorForRound(1)}.`],
  };
}

function maybeHandoff(state: SpGameState, prevPlayerIndex: number, nextPhase: 'draft' | 'place'): SpGameState {
  if (
    !state.privacyHandoff ||
    state.mode !== 'pass_and_play' ||
    state.currentPlayerIndex === prevPlayerIndex ||
    state.players[state.currentPlayerIndex].isAI
  ) {
    return state;
  }
  return {
    ...state,
    phase: 'handoff',
    handoffNextPhase: nextPhase,
  };
}

export function dismissSpHandoff(state: SpGameState): SpGameState {
  if (state.phase !== 'handoff') return state;
  return {
    ...state,
    phase: state.handoffNextPhase ?? 'draft',
    handoffNextPhase: undefined,
  };
}

export function toggleSpCoachHints(state: SpGameState): SpGameState {
  return { ...state, coachEnabled: !state.coachEnabled };
}

/**
 * Phase 1: Acquire tiles from a Factory or the Center.
 */
export function applySpDraft(state: SpGameState, move: SpDraftMove): SpGameState {
  if (state.phase !== 'draft') return state;
  const legal = getLegalDraftMoves(state);
  const valid = legal.some(
    (m) => m.source === move.source && m.factoryIndex === move.factoryIndex && m.color === move.color
  );
  if (!valid) return state;

  const wild = getWildColorForRound(state.round);
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  const preview = previewDraftOutcome(state, move);

  let factories = state.factories.map((f) => [...f]);
  let center = [...state.center];
  let centerHasFirstPlayerToken = state.centerHasFirstPlayerToken;
  let firstPlayerIndex = state.firstPlayerIndex;

  if (move.source === 'factory') {
    const fIdx = move.factoryIndex!;
    const sourceTiles = factories[fIdx];
    const leftovers: SpTileColor[] = [];
    let wildTaken = false;
    for (const t of sourceTiles) {
      if (move.color === wild) {
        if (!wildTaken && t === wild) {
          wildTaken = true;
        } else {
          leftovers.push(t);
        }
      } else if (t === move.color) {
        // Taken
      } else if (t === wild && !wildTaken) {
        wildTaken = true;
      } else {
        leftovers.push(t);
      }
    }
    factories[fIdx] = [];
    center = [...center, ...leftovers];
  } else {
    // Center draft
    const remainingCenter: SpTileColor[] = [];
    let wildTaken = false;
    for (const t of center) {
      if (move.color === wild) {
        if (!wildTaken && t === wild) {
          wildTaken = true;
        } else {
          remainingCenter.push(t);
        }
      } else if (t === move.color) {
        // Taken
      } else if (t === wild && !wildTaken) {
        wildTaken = true;
      } else {
        remainingCenter.push(t);
      }
    }
    center = remainingCenter;
  }

  let newScore = player.score;
  let tookToken = false;
  if (move.source === 'center' && centerHasFirstPlayerToken) {
    centerHasFirstPlayerToken = false;
    firstPlayerIndex = pIdx;
    tookToken = true;
    newScore = Math.max(SP_MIN_SCORE, newScore - preview.firstPlayerPenalty);
  }

  const players = state.players.map((p, i) => {
    if (i === pIdx) {
      return {
        ...p,
        score: newScore,
        pool: [...p.pool, ...preview.taken],
        hasFirstPlayerToken: tookToken ? true : p.hasFirstPlayerToken,
      };
    }
    return tookToken ? { ...p, hasFirstPlayerToken: false } : p;
  });

  const extraNote = preview.extraWildTaken ? ` + 1 wild (${wild})` : '';
  const tokenNote = tookToken ? ` [1st Player, -${preview.firstPlayerPenalty} pts]` : '';
  const srcLabel = move.source === 'factory' ? `Factory ${(move.factoryIndex ?? 0) + 1}` : 'Center';
  const logEntry = `${player.name} drafted ${preview.taken.length - (preview.extraWildTaken ? 1 : 0)} ${move.color}${extraNote} from ${srcLabel}${tokenNote}.`;

  const draftDone = factories.every((f) => f.length === 0) && center.length === 0;

  if (draftDone) {
    // Start Phase 2 with the Start Player
    const resetPlayers = players.map((p) => ({ ...p, passed: false }));
    const nextState: SpGameState = {
      ...state,
      phase: 'place',
      players: resetPlayers,
      currentPlayerIndex: firstPlayerIndex,
      firstPlayerIndex,
      factories,
      center,
      centerHasFirstPlayerToken,
      lastPlacement: undefined,
      turnNumber: state.turnNumber + 1,
      log: [...state.log.slice(-40), logEntry, `Phase 2: ${resetPlayers[firstPlayerIndex].name} places first.`],
    };
    return maybeHandoff(nextState, pIdx, 'place');
  }

  const nextPlayerIndex = (pIdx + 1) % players.length;
  const nextState: SpGameState = {
    ...state,
    players,
    currentPlayerIndex: nextPlayerIndex,
    firstPlayerIndex,
    factories,
    center,
    centerHasFirstPlayerToken,
    turnNumber: state.turnNumber + 1,
    log: [...state.log.slice(-40), logEntry],
  };
  return maybeHandoff(nextState, pIdx, 'draft');
}

function advancePhase2Turn(state: SpGameState, prevPlayerIndex: number): SpGameState {
  const n = state.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (prevPlayerIndex + offset) % n;
    if (!state.players[idx].passed) {
      const nextState: SpGameState = {
        ...state,
        phase: 'place',
        currentPlayerIndex: idx,
      };
      return maybeHandoff(nextState, prevPlayerIndex, 'place');
    }
  }
  // Everyone has passed -> Phase 3 or End of Game
  return finishRoundOrGame(state, prevPlayerIndex);
}

function finalizeSpGame(state: SpGameState): SpGameState {
  const extraDiscards: SpTileColor[] = [];
  const breakdowns = state.players.map((p) => computeFinalBreakdown(state.boardSide, p));

  const finalPlayers = state.players.map((p, i) => {
    extraDiscards.push(...p.cornerStorage, ...p.pool);
    return {
      ...p,
      score: breakdowns[i].total,
      pool: [],
      cornerStorage: [],
      passed: true,
    };
  });

  const topScore = Math.max(...finalPlayers.map((p) => p.score));
  const winnerIndices = finalPlayers
    .map((p, i) => (p.score === topScore ? i : -1))
    .filter((i) => i !== -1);

  const winnerNames = winnerIndices.map((i) => finalPlayers[i].name).join(' & ');

  return {
    ...state,
    phase: 'game_over',
    players: finalPlayers,
    tower: [...state.tower, ...extraDiscards],
    finalBreakdowns: breakdowns,
    winnerIndices,
    pendingBonusPicks: 0,
    pendingBonusSourceIds: [],
    log: [...state.log.slice(-40), `Game Over! Winner: ${winnerNames} (${topScore} pts).`],
  };
}

function finishRoundOrGame(state: SpGameState, prevPlayerIndex: number): SpGameState {
  if (state.round >= SP_MAX_ROUNDS) {
    return finalizeSpGame(state);
  }

  // Phase 3: Prepare next round
  const nextRound = state.round + 1;
  const factoryCount = SP_FACTORY_COUNT_BY_PLAYERS[state.players.length as 2 | 3 | 4];
  const dealt = dealFactories(factoryCount, state.bag, state.tower, state.rngState);

  // Move corner-stored tiles back to each player's active pool; reset passed & first player token to center
  const nextPlayers = state.players.map((p) => ({
    ...p,
    pool: [...p.pool, ...p.cornerStorage],
    cornerStorage: [],
    passed: false,
    hasFirstPlayerToken: false,
  }));

  const anyFactoryTiles = dealt.factories.some((f) => f.length > 0);
  if (!anyFactoryTiles) {
    const anyCarriedTiles = nextPlayers.some((p) => p.pool.length > 0);
    if (!anyCarriedTiles) {
      return finalizeSpGame({
        ...state,
        round: nextRound,
        players: nextPlayers,
        bag: dealt.bag,
        tower: dealt.tower,
        rngState: dealt.rngState,
      });
    }
  }

  const nextPhase: 'draft' | 'place' = anyFactoryTiles ? 'draft' : 'place';
  const nextState: SpGameState = {
    ...state,
    round: nextRound,
    phase: nextPhase,
    players: nextPlayers,
    currentPlayerIndex: state.firstPlayerIndex,
    factories: dealt.factories,
    center: [],
    centerHasFirstPlayerToken: anyFactoryTiles,
    bag: dealt.bag,
    tower: dealt.tower,
    rngState: dealt.rngState,
    pendingBonusPicks: 0,
    pendingBonusSourceIds: [],
    lastPlacement: undefined,
    turnNumber: state.turnNumber + 1,
    log: [
      ...state.log.slice(-40),
      `Round ${nextRound} begins! Wild color: ${getWildColorForRound(nextRound)}. ${nextPlayers[state.firstPlayerIndex].name} starts.`,
    ],
  };

  return maybeHandoff(nextState, prevPlayerIndex, nextPhase);
}

/**
 * Phase 2: Place 1 tile onto a diamond space, discard (cost - 1) tiles to tower,
 * score connected star component, and check Pillar/Statue/Window bonus triggers.
 */
export function applySpPlace(state: SpGameState, move: SpPlaceMove): SpGameState {
  if (state.phase !== 'place') return state;
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  if (!isLegalPlacement(state, player, move)) return state;

  const cost = getSpaceCost(state.boardSide, move.starId, move.slotIndex);
  const wild = getWildColorForRound(state.round);

  // Build exact tiles spent from player pool
  const spent: SpTileColor[] = [];
  if (move.tileColor === wild) {
    for (let i = 0; i < cost; i++) spent.push(wild);
  } else {
    const baseCount = cost - move.wildCount;
    for (let i = 0; i < baseCount; i++) spent.push(move.tileColor);
    for (let i = 0; i < move.wildCount; i++) spent.push(wild);
  }

  // 1 tile of move.tileColor goes onto the board; the remaining (cost - 1) go to tower
  const discarded: SpTileColor[] = [...spent];
  const placedIdx = discarded.indexOf(move.tileColor);
  if (placedIdx !== -1) discarded.splice(placedIdx, 1);

  const newPool = removeTilesFromPool(player.pool, spent);
  const oldStar = player.stars[move.starId];
  const points = scoreStarPlacement(oldStar, move.slotIndex);
  const triggered = findNewlySurroundedBonuses(player, move.starId, move.slotIndex);

  const nextStar = [...oldStar];
  nextStar[move.slotIndex] = move.tileColor;

  const updatedPlayer: SpPlayer = {
    ...player,
    score: player.score + points,
    pool: newPool,
    stars: {
      ...player.stars,
      [move.starId]: nextStar,
    },
    claimedBonuses: [...player.claimedBonuses, ...triggered.map((b) => b.id)],
  };

  const players = state.players.map((p, i) => (i === pIdx ? updatedPlayer : p));
  let supply = state.supply;
  let bag = state.bag;
  let tower = [...state.tower, ...discarded];
  let rngState = state.rngState;

  const wildSuffix = move.tileColor !== wild && move.wildCount > 0 ? ` (${move.wildCount} wild)` : '';
  const bonusSuffix =
    triggered.length > 0
      ? ` — Bonus: +${triggered.reduce((s, b) => s + b.rewardCount, 0)} supply tile(s)!`
      : '';
  const logEntry = `${player.name} placed ${move.tileColor} on ${move.starId} #${cost}${wildSuffix} for +${points} pts${bonusSuffix}`;

  const lastPlacement = {
    playerIndex: pIdx,
    starId: move.starId,
    slotIndex: move.slotIndex,
    color: move.tileColor,
    points,
    triggeredBonuses: triggered.map((b) => b.id),
  };

  const totalBonusPicks = triggered.reduce((sum, b) => sum + b.rewardCount, 0);
  let availableInSupply = supply.filter((t) => t !== null).length;

  // If a bonus triggers while the Supply is empty, refill from bag/tower first so the triggering player gets their pick
  if (totalBonusPicks > 0 && availableInSupply === 0) {
    const refilled = refillSupply(supply, bag, tower, rngState);
    supply = refilled.supply;
    bag = refilled.bag;
    tower = refilled.tower;
    rngState = refilled.rngState;
    availableInSupply = supply.filter((t) => t !== null).length;
  }

  if (totalBonusPicks > 0 && availableInSupply > 0) {
    const actualPicks = Math.min(totalBonusPicks, availableInSupply);
    return {
      ...state,
      phase: 'bonus_pick',
      players,
      supply,
      bag,
      tower,
      rngState,
      pendingBonusPicks: actualPicks,
      pendingBonusSourceIds: triggered.map((b) => b.id),
      lastPlacement,
      turnNumber: state.turnNumber + 1,
      log: [...state.log.slice(-40), logEntry],
    };
  }

  const nextState: SpGameState = {
    ...state,
    players,
    supply,
    bag,
    tower,
    rngState,
    lastPlacement,
    turnNumber: state.turnNumber + 1,
    log: [...state.log.slice(-40), logEntry],
  };

  return advancePhase2Turn(nextState, pIdx);
}

/**
 * Mid-Phase-2: Pick 1 bonus tile from the 10-space central Supply.
 * Refills empty Supply spaces from bag/tower once all pending bonus picks are done,
 * right before advancing to the next player's turn.
 */
export function applySpPickBonus(state: SpGameState, supplyIndex: number): SpGameState {
  if (state.phase !== 'bonus_pick' || state.pendingBonusPicks <= 0) return state;
  if (supplyIndex < 0 || supplyIndex >= state.supply.length) return state;
  const picked = state.supply[supplyIndex];
  if (picked === null) return state;

  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];

  const nextSupply = [...state.supply];
  nextSupply[supplyIndex] = null;

  const players = state.players.map((p, i) =>
    i === pIdx ? { ...p, pool: [...p.pool, picked] } : p
  );

  const remainingPicks = state.pendingBonusPicks - 1;
  const remainingAvailable = nextSupply.filter((t) => t !== null).length;
  const logEntry = `${player.name} took bonus ${picked} from Supply.`;

  if (remainingPicks > 0 && remainingAvailable > 0) {
    return {
      ...state,
      players,
      supply: nextSupply,
      pendingBonusPicks: remainingPicks,
      turnNumber: state.turnNumber + 1,
      log: [...state.log.slice(-40), logEntry],
    };
  }

  // Done picking bonus tiles -> refill Supply from bag/tower before next player's turn!
  const refilled = refillSupply(nextSupply, state.bag, state.tower, state.rngState);

  const nextState: SpGameState = {
    ...state,
    phase: 'place',
    players,
    supply: refilled.supply,
    bag: refilled.bag,
    tower: refilled.tower,
    rngState: refilled.rngState,
    pendingBonusPicks: 0,
    pendingBonusSourceIds: [],
    turnNumber: state.turnNumber + 1,
    log: [...state.log.slice(-40), logEntry],
  };

  return advancePhase2Turn(nextState, pIdx);
}

/**
 * Phase 2: Pass for the rest of the round.
 * Rounds 1-5: keep up to 4 tiles in corner storage (0 penalty); discard extras to tower (-1 pt each, floor 1).
 * Round 6: hold leftover tiles in cornerStorage so end-of-game scoring deducts -1 pt each alongside bonuses.
 */
export function applySpPass(state: SpGameState, move: SpPassMove = { keepTiles: [] }): SpGameState {
  if (state.phase !== 'place') return state;
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  if (player.passed) return state;

  const isFinalRound = state.round >= SP_MAX_ROUNDS;
  const kept = isFinalRound
    ? [...player.pool]
    : clampKeepTiles(player.pool, move.keepTiles, SP_MAX_CORNER_KEEP);
  const discarded = isFinalRound ? [] : removeTilesFromPool(player.pool, kept);
  const penalty = discarded.length;
  const newScore = Math.max(SP_MIN_SCORE, player.score - penalty);

  const updatedPlayer: SpPlayer = {
    ...player,
    score: newScore,
    pool: [],
    cornerStorage: [...player.cornerStorage, ...kept],
    passed: true,
  };

  const players = state.players.map((p, i) => (i === pIdx ? updatedPlayer : p));
  const nextTower = [...state.tower, ...discarded];

  const parts: string[] = [];
  if (kept.length > 0) parts.push(`kept ${kept.length}`);
  if (penalty > 0) parts.push(`discarded ${penalty} (-${penalty} pts)`);
  const detail = parts.length > 0 ? ` (${parts.join(', ')})` : '';
  const logEntry = `${player.name} passed${detail}.`;

  const nextState: SpGameState = {
    ...state,
    players,
    tower: nextTower,
    turnNumber: state.turnNumber + 1,
    log: [...state.log.slice(-40), logEntry],
  };

  return advancePhase2Turn(nextState, pIdx);
}

/** Check whether every star on a player's board is completely filled (rare perfection!). */
export function countPlayerPlacedTiles(player: SpPlayer): number {
  let count = 0;
  for (const starId of SP_ALL_STARS) {
    for (const t of player.stars[starId]) {
      if (t !== null) count++;
    }
  }
  return count;
}
