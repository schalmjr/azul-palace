import { hashStringToSeed, shuffleSeeded } from '../../engine/constants';
import { pickBotNames } from '../../engine/gameReducer';
import {
  createFullQgBag,
  createFullQgExpansions,
  createStarterGardenCells,
  getFlowerCoords,
  getHexNeighbors,
  hexKey,
  QG_FACEDOWN_EXPANSION_COST,
  QG_FEATURE_JOKERS,
  QG_MAX_ROUNDS,
  QG_PATTERN_VALUE,
  QG_STACK_SIZE_BY_PLAYERS,
  QG_STARTING_JOKERS,
  QG_STARTING_SCORE,
  QG_STORAGE_TILE_LIMIT,
  QG_UNLOCKABLE_DOCKS,
} from './hex';
import {
  canPlaceHexAt,
  computeQgFinalBreakdown,
  computeQgRoundScore,
  findBestPayment,
  findBestExpansionPetal,
  getValidExpansionPetals,
  previewAcquire,
} from './rules';
import type {
  QgAction,
  QgDisplayCluster,
  QgExpansionDef,
  QgGameState,
  QgGardenCell,
  QgHexTile,
  QgNewGameOptions,
  QgPlayer,
} from './types';

const QG_AVATARS = ['🌿', '🦋', '🌺', '🐦'] as const;
const QG_ACCENTS = ['#22c55e', '#38bdf8', '#f472b6', '#facc15'] as const;

function drawQgTiles(
  bag: readonly QgHexTile[],
  tower: readonly QgHexTile[],
  count: number,
  rngState: number
): { drawn: QgHexTile[]; bag: QgHexTile[]; tower: QgHexTile[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const drawn: QgHexTile[] = [];

  for (let i = 0; i < count; i++) {
    if (nextBag.length === 0) {
      if (nextTower.length === 0) break;
      const shuf = shuffleSeeded(nextTower, nextRng);
      nextBag = shuf.items;
      nextRng = shuf.rngState;
      nextTower = [];
    }
    const tile = nextBag.pop();
    if (tile) drawn.push(tile);
  }

  return { drawn, bag: nextBag, tower: nextTower, rngState: nextRng };
}

/**
 * When bag and tower are both empty, no tiles cover the round stack anymore:
 * its remaining expansions go face up into the display area.
 */
function revealUncoveredStack(
  stack: readonly QgExpansionDef[],
  topTiles: readonly QgHexTile[],
  turnNumber: number
): { stack: QgExpansionDef[]; revealed: QgDisplayCluster[] } {
  if (topTiles.length > 0) return { stack: [...stack], revealed: [] };
  return {
    stack: [],
    revealed: stack.map((expansion) => ({
      id: `cluster-${expansion.id}-${turnNumber}`,
      expansion,
      tiles: [],
      flipped: true,
    })),
  };
}

export function createQgGame(options: QgNewGameOptions): QgGameState {
  const seed = options.seed ?? hashStringToSeed(`qg-${Date.now()}-${Math.random()}`);
  const botNames = pickBotNames(options.playerCount - 1, seed, options.playerNames ?? []);
  let rngState = seed;

  const players: QgPlayer[] = [];
  for (let i = 0; i < options.playerCount; i++) {
    const isAI = options.mode === 'solo' && i > 0;
    const customName = options.playerNames?.[i]?.trim();
    const defaultName = isAI ? botNames[i - 1] : i === 0 ? 'You' : `Player ${i + 1}`;
    players.push({
      id: `qg-p${i + 1}`,
      name: customName || defaultName,
      isAI,
      ...(isAI ? { aiDifficulty: options.aiDifficulty } : {}),
      avatar: QG_AVATARS[i % QG_AVATARS.length],
      accentColor: QG_ACCENTS[i % QG_ACCENTS.length],
      score: QG_STARTING_SCORE,
      cells: createStarterGardenCells(),
      unlockedDocks: [],
      storageTiles: [],
      storageExpansions: [],
      jokers: QG_STARTING_JOKERS,
      passed: false,
      hasFirstPlayerToken: false,
    });
  }

  // Shuffle 36 Garden Expansions into 4 round stacks + face-down supply
  const expShuf = shuffleSeeded(createFullQgExpansions(), rngState);
  rngState = expShuf.rngState;
  const allExps = [...expShuf.items];
  const perRound = QG_STACK_SIZE_BY_PLAYERS[options.playerCount];

  const round1Stack = allExps.splice(0, perRound);
  const futureStacks: QgExpansionDef[][] = [
    allExps.splice(0, perRound),
    allExps.splice(0, perRound),
    allExps.splice(0, perRound),
  ];
  const supplyExpansions = allExps;

  // Shuffle 108 colored tiles & deal 4 onto top of Round 1 stack
  const bagShuf = shuffleSeeded(createFullQgBag(), rngState);
  rngState = bagShuf.rngState;
  const drawn = drawQgTiles(bagShuf.items, [], 4, rngState);
  rngState = drawn.rngState;

  const gameId = `qg-${seed.toString(36)}-${Date.now().toString(36).slice(-4)}`;

  return {
    edition: 'queens_garden',
    gameId,
    mode: options.mode,
    round: 1,
    phase: 'play',
    players,
    currentPlayerIndex: 0,
    firstPlayerIndex: 0,
    firstPlayerAvailable: true,
    roundStack: round1Stack,
    stackTopTiles: drawn.drawn,
    futureStacks,
    displayClusters: [],
    supplyExpansions,
    bag: drawn.bag,
    tower: drawn.tower,
    winnerIndices: [],
    coachEnabled: options.coachEnabled,
    privacyHandoff: options.mode === 'pass_and_play' ? options.privacyHandoff : false,
    rngState,
    turnNumber: 1,
    log: [`Round 1/4 begins! Everyone starts at 15 pts with 3 Jokers.`],
  };
}

export function dismissQgHandoff(state: QgGameState): QgGameState {
  if (state.phase !== 'handoff') return state;
  return { ...state, phase: 'play' };
}

export function toggleQgCoachHints(state: QgGameState): QgGameState {
  return { ...state, coachEnabled: !state.coachEnabled };
}

function maybeQgHandoff(state: QgGameState, prevPlayerIndex: number): QgGameState {
  if (
    !state.privacyHandoff ||
    state.mode !== 'pass_and_play' ||
    state.phase !== 'play' ||
    state.currentPlayerIndex === prevPlayerIndex ||
    state.players[state.currentPlayerIndex].isAI
  ) {
    return state;
  }
  return { ...state, phase: 'handoff' };
}

/** Check if any Garden Feature on `player`'s board is now completely surrounded by 6 tiles and award Jokers! */
function awardEncircledFeatureJokers(player: QgPlayer): { player: QgPlayer; awarded: number } {
  let nextCells = player.cells;
  let nextJokers = player.jokers;
  let awarded = 0;

  for (const cell of Object.values(player.cells)) {
    if (!cell.feature || cell.featureScored) continue;
    const neighbors = getHexNeighbors(cell.q, cell.r);
    const allSixFilled = neighbors.every((nb) => {
      const nbCell = nextCells[nb.key];
      return nbCell !== undefined && nbCell.tile !== null;
    });

    if (allSixFilled) {
      const reward = QG_FEATURE_JOKERS[cell.feature];
      const freeSpace = Math.max(0, QG_STORAGE_TILE_LIMIT - (player.storageTiles.length + nextJokers));
      const gained = Math.min(reward, freeSpace);
      nextJokers += gained;
      awarded += gained;
      nextCells = {
        ...nextCells,
        [cell.key]: { ...cell, featureScored: true },
      };
    }
  }

  return {
    player: awarded > 0 || nextCells !== player.cells ? { ...player, cells: nextCells, jokers: nextJokers } : player,
    awarded,
  };
}

function advanceQgTurnOrRound(state: QgGameState, prevPlayerIndex: number): QgGameState {
  const allPassed = state.players.every((p) => p.passed);
  if (!allPassed) {
    // Advance to next unpassed player
    const count = state.players.length;
    let nextIdx = (prevPlayerIndex + 1) % count;
    while (state.players[nextIdx].passed && nextIdx !== prevPlayerIndex) {
      nextIdx = (nextIdx + 1) % count;
    }
    return maybeQgHandoff({ ...state, phase: 'play', currentPlayerIndex: nextIdx }, prevPlayerIndex);
  }

  // Phase 2: Round Rotary Wheel Scoring + +1 per Pavilion!
  const logs = [...state.log];
  const scoredPlayers = state.players.map((p) => {
    const res = computeQgRoundScore(p, state.round);
    if (res.total > 0) {
      logs.push(`${p.name} scored +${res.total} pts in Round ${state.round} (wheel +${res.wheelPoints}, pavilions +${res.pavilionPoints}).`);
    }
    return {
      ...p,
      score: p.score + res.total,
    };
  });

  // Sweep any remaining display tiles into the Tower & unused expansions back to Supply
  let nextTower = [...state.tower, ...state.stackTopTiles];
  const returnedExps: QgExpansionDef[] = [...state.roundStack];
  for (const c of state.displayClusters) {
    if (c.tiles.length > 0) nextTower = [...nextTower, ...c.tiles];
    returnedExps.push(c.expansion);
  }
  const nextSupplyExps = [...state.supplyExpansions, ...returnedExps];

  // After Round 4 -> Final Endgame Scoring!
  if (state.round >= QG_MAX_ROUNDS) {
    const breakdowns = scoredPlayers.map((p) => computeQgFinalBreakdown(p));
    const finalPlayers = scoredPlayers.map((p, idx) => ({
      ...p,
      score: breakdowns[idx].total,
    }));
    const topScore = Math.max(...finalPlayers.map((p) => p.score));
    const winnerIndices = finalPlayers
      .map((p, idx) => ({ idx, score: p.score }))
      .filter((x) => x.score === topScore)
      .map((x) => x.idx);

    const winnerNames = winnerIndices.map((i) => finalPlayers[i].name).join(' & ');
    logs.push(`Queen's Garden complete! Winner: ${winnerNames} (${topScore} pts).`);

    return {
      ...state,
      phase: 'game_over',
      players: finalPlayers,
      roundStack: [],
      stackTopTiles: [],
      displayClusters: [],
      supplyExpansions: nextSupplyExps,
      tower: nextTower,
      finalBreakdowns: breakdowns,
      winnerIndices,
      log: logs.slice(-40),
    };
  }

  // Phase 3: Prepare Next Round (2..4)
  const nextRound = state.round + 1;
  const [nextRoundStack = [], ...restFuture] = state.futureStacks;
  const drawn =
    nextRoundStack.length > 0
      ? drawQgTiles(state.bag, nextTower, 4, state.rngState)
      : { drawn: [] as QgHexTile[], bag: state.bag, tower: nextTower, rngState: state.rngState };

  const uncovered = revealUncoveredStack(nextRoundStack, drawn.drawn, state.turnNumber);

  const resetPlayers = scoredPlayers.map((p) => ({
    ...p,
    passed: false,
    hasFirstPlayerToken: false,
  }));

  const starter = state.firstPlayerIndex;
  logs.push(`Round ${nextRound}/4 begins! ${resetPlayers[starter].name} goes first.`);

  return maybeQgHandoff(
    {
      ...state,
      round: nextRound,
      phase: 'play',
      players: resetPlayers,
      currentPlayerIndex: starter,
      firstPlayerAvailable: true,
      roundStack: uncovered.stack,
      stackTopTiles: drawn.drawn,
      futureStacks: restFuture,
      displayClusters: uncovered.revealed,
      supplyExpansions: nextSupplyExps,
      bag: drawn.bag,
      tower: drawn.tower,
      rngState: drawn.rngState,
      turnNumber: state.turnNumber + 1,
      log: logs.slice(-40),
    },
    prevPlayerIndex
  );
}

/** Execute any Phase 1 action in Azul: Queen's Garden. */
export function applyQgAction(state: QgGameState, action: QgAction): QgGameState {
  if (state.phase !== 'play') return state;
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  if (player.passed) return state;

  // D) Pass
  if (action.kind === 'pass') {
    const takesFirst = state.firstPlayerAvailable;
    const dropTiles = new Set(action.discardTiles ?? []);
    const dropExps = new Set(action.discardExpansions ?? []);
    const droppedTiles = player.storageTiles.filter((_, i) => dropTiles.has(i));
    const droppedExps = player.storageExpansions.filter((_, i) => dropExps.has(i));
    const dropPenalty = [...droppedTiles, ...droppedExps].reduce((sum, h) => sum + QG_PATTERN_VALUE[h.pattern], 0);
    const updated: QgPlayer = {
      ...player,
      passed: true,
      hasFirstPlayerToken: takesFirst ? true : player.hasFirstPlayerToken,
      score: Math.max(0, player.score - (takesFirst ? 1 : 0) - dropPenalty),
      storageTiles: player.storageTiles.filter((_, i) => !dropTiles.has(i)),
      storageExpansions: player.storageExpansions.filter((_, i) => !dropExps.has(i)),
    };
    const players = state.players.map((p, i) => (i === pIdx ? updated : p));
    const logEntry = `${player.name} passed${takesFirst ? ' (1st Player next round, -1 pt)' : ''}${
      dropPenalty > 0 ? `, discarding ${droppedTiles.length + droppedExps.length} hexagon(s) (-${dropPenalty} pts)` : ''
    }.`;
    return advanceQgTurnOrRound(
      {
        ...state,
        players,
        tower: [...state.tower, ...droppedTiles],
        supplyExpansions: [...droppedExps, ...state.supplyExpansions],
        firstPlayerIndex: takesFirst ? pIdx : state.firstPlayerIndex,
        firstPlayerAvailable: takesFirst ? false : state.firstPlayerAvailable,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // A) Acquire Tiles & Flipped Expansions by Color or Pattern
  if (action.kind === 'acquire_color' || action.kind === 'acquire_pattern') {
    const criteria =
      action.kind === 'acquire_color'
        ? { kind: 'color' as const, color: action.color }
        : { kind: 'pattern' as const, pattern: action.pattern };
    const preview = previewAcquire(state, player, criteria, action.take);
    if (!preview.fitsStorage) return state;

    const takenClusterIndices = new Set(preview.expansions.map((e) => e.clusterIndex));
    const takenClusterTiles = new Map<number, Set<number>>();
    const takenStackTileIndices = new Set<number>();

    for (const t of preview.tiles) {
      if (t.from === 'stack') {
        takenStackTileIndices.add(t.tileIndex);
      } else {
        const set = takenClusterTiles.get(t.from) ?? new Set<number>();
        set.add(t.tileIndex);
        takenClusterTiles.set(t.from, set);
      }
    }

    // Update existing display clusters (remove taken flipped expansions; flip newly emptied clusters!)
    const nextDisplayClusters: QgDisplayCluster[] = [];
    state.displayClusters.forEach((cluster, cIdx) => {
      if (takenClusterIndices.has(cIdx)) return; // flipped expansion was taken!
      const removeTileSet = takenClusterTiles.get(cIdx);
      const remainingTiles = removeTileSet
        ? cluster.tiles.filter((_, tIdx) => !removeTileSet.has(tIdx))
        : cluster.tiles;
      const flipped = cluster.flipped || remainingTiles.length === 0;
      nextDisplayClusters.push({
        ...cluster,
        tiles: remainingTiles,
        flipped,
      });
    });

    // If any tile was taken from the top of the Round Stack -> slide top expansion to Display & refill stack!
    let nextRoundStack = [...state.roundStack];
    let nextStackTopTiles = [...state.stackTopTiles];
    let nextBag = state.bag;
    let nextTower = state.tower;
    let nextRng = state.rngState;

    if (takenStackTileIndices.size > 0 && nextRoundStack.length > 0) {
      const [slidExp, ...restStack] = nextRoundStack;
      const leftoverStackTiles = nextStackTopTiles.filter((_, tIdx) => !takenStackTileIndices.has(tIdx));
      nextDisplayClusters.push({
        id: `cluster-${slidExp.id}-${state.turnNumber}`,
        expansion: slidExp,
        tiles: leftoverStackTiles,
        flipped: leftoverStackTiles.length === 0,
      });
      nextRoundStack = restStack;
      if (nextRoundStack.length > 0) {
        const drawn = drawQgTiles(nextBag, nextTower, 4, nextRng);
        nextStackTopTiles = drawn.drawn;
        nextBag = drawn.bag;
        nextTower = drawn.tower;
        nextRng = drawn.rngState;
        const uncovered = revealUncoveredStack(nextRoundStack, nextStackTopTiles, state.turnNumber);
        nextRoundStack = uncovered.stack;
        nextDisplayClusters.push(...uncovered.revealed);
      } else {
        nextStackTopTiles = [];
      }
    }

    const addedTiles = preview.tiles.map((t) => t.tile);
    const addedExps = preview.expansions.map((e) => e.expansion);
    const updatedPlayer: QgPlayer = {
      ...player,
      storageTiles: [...player.storageTiles, ...addedTiles],
      storageExpansions: [...player.storageExpansions, ...addedExps],
    };
    const players = state.players.map((p, i) => (i === pIdx ? updatedPlayer : p));
    const label = action.kind === 'acquire_color' ? action.color : action.pattern;
    const expNote = addedExps.length > 0 ? ` + ${addedExps.length} expansion` : '';
    const logEntry = `${player.name} acquired ${addedTiles.length} ${label} tile(s)${expNote}.`;

    return advanceQgTurnOrRound(
      {
        ...state,
        players,
        roundStack: nextRoundStack,
        stackTopTiles: nextStackTopTiles,
        displayClusters: nextDisplayClusters,
        bag: nextBag,
        tower: nextTower,
        rngState: nextRng,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // B) Place a Tile from Storage into the Garden
  if (action.kind === 'place_tile') {
    const tile = player.storageTiles[action.tileIndex];
    if (!tile) return state;
    if (!canPlaceHexAt(player, action.targetKey, tile.color, tile.pattern)) return state;
    const payment = findBestPayment(player, tile.color, tile.pattern, {
      kind: 'tile',
      index: action.tileIndex,
    });
    if (!payment) return state;

    const spentTileIdx = new Set<number>([action.tileIndex, ...payment.tileIndices]);
    const spentExpIdx = new Set<number>(payment.expansionIndices);

    const discardedTiles = payment.tileIndices.map((idx) => player.storageTiles[idx]);
    const discardedExps = payment.expansionIndices.map((idx) => player.storageExpansions[idx]);

    const nextStorageTiles = player.storageTiles.filter((_, idx) => !spentTileIdx.has(idx));
    const nextStorageExps = player.storageExpansions.filter((_, idx) => !spentExpIdx.has(idx));
    const nextCells: Record<string, QgGardenCell> = {
      ...player.cells,
      [action.targetKey]: {
        ...player.cells[action.targetKey],
        tile,
      },
    };

    const baseUpdated: QgPlayer = {
      ...player,
      cells: nextCells,
      storageTiles: nextStorageTiles,
      storageExpansions: nextStorageExps,
      jokers: player.jokers - payment.jokersUsed,
    };

    const encircled = awardEncircledFeatureJokers(baseUpdated);
    const players = state.players.map((p, i) => (i === pIdx ? encircled.player : p));
    const bonusNote = encircled.awarded > 0 ? ` (+${encircled.awarded} Joker!)` : '';
    const logEntry = `${player.name} planted ${tile.color} ${tile.pattern} in the garden${bonusNote}.`;

    return advanceQgTurnOrRound(
      {
        ...state,
        players,
        tower: [...state.tower, ...discardedTiles],
        supplyExpansions: [...state.supplyExpansions, ...discardedExps],
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // C1) Place a Face-Up Garden Expansion from Storage
  if (action.kind === 'place_expansion') {
    const exp = player.storageExpansions[action.expansionIndex];
    if (
      !exp ||
      !QG_UNLOCKABLE_DOCKS.includes(action.dockIndex) ||
      player.unlockedDocks.includes(action.dockIndex)
    ) {
      return state;
    }
    const petalIndex =
      action.petalIndex ?? findBestExpansionPetal(player, action.dockIndex, exp.color, exp.pattern);
    if (petalIndex === null) return state;
    if (!getValidExpansionPetals(player, action.dockIndex, exp.color, exp.pattern).includes(petalIndex)) return state;

    const payment = findBestPayment(player, exp.color, exp.pattern, {
      kind: 'expansion',
      index: action.expansionIndex,
    });
    if (!payment) return state;

    const spentTileIdx = new Set<number>(payment.tileIndices);
    const spentExpIdx = new Set<number>([action.expansionIndex, ...payment.expansionIndices]);

    const discardedTiles = payment.tileIndices.map((idx) => player.storageTiles[idx]);
    const discardedExps = payment.expansionIndices.map((idx) => player.storageExpansions[idx]);

    const nextCells = { ...player.cells };
    for (const coord of getFlowerCoords(action.dockIndex)) {
      const key = hexKey(coord.q, coord.r);
      nextCells[key] = {
        key,
        q: coord.q,
        r: coord.r,
        dockIndex: action.dockIndex,
        ...(coord.isCenter ? { feature: 'pavilion' as const, featureScored: false } : {}),
        tile:
          coord.petalIndex === petalIndex
            ? { id: `qg-printed-${exp.id}`, color: exp.color, pattern: exp.pattern }
            : null,
      };
    }

    const baseUpdated: QgPlayer = {
      ...player,
      cells: nextCells,
      unlockedDocks: [...player.unlockedDocks, action.dockIndex],
      storageTiles: player.storageTiles.filter((_, idx) => !spentTileIdx.has(idx)),
      storageExpansions: player.storageExpansions.filter((_, idx) => !spentExpIdx.has(idx)),
      jokers: player.jokers - payment.jokersUsed,
    };

    const encircled = awardEncircledFeatureJokers(baseUpdated);
    const players = state.players.map((p, i) => (i === pIdx ? encircled.player : p));
    const bonusNote = encircled.awarded > 0 ? ` (+${encircled.awarded} Joker!)` : '';
    const logEntry = `${player.name} expanded the garden with a ${exp.color} ${exp.pattern} Pavilion${bonusNote}.`;

    return advanceQgTurnOrRound(
      {
        ...state,
        players,
        tower: [...state.tower, ...discardedTiles],
        supplyExpansions: [...state.supplyExpansions, ...discardedExps],
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // C2) Buy a Face-Down Expansion from Supply for -6 pts (7 blank empty hexes)
  if (action.kind === 'buy_facedown_expansion') {
    if (
      state.supplyExpansions.length === 0 ||
      player.score < QG_FACEDOWN_EXPANSION_COST ||
      !QG_UNLOCKABLE_DOCKS.includes(action.dockIndex) ||
      player.unlockedDocks.includes(action.dockIndex)
    ) {
      return state;
    }
    const nextSupply = [...state.supplyExpansions];
    nextSupply.pop();

    const nextCells = { ...player.cells };
    for (const coord of getFlowerCoords(action.dockIndex)) {
      const key = hexKey(coord.q, coord.r);
      nextCells[key] = {
        key,
        q: coord.q,
        r: coord.r,
        dockIndex: action.dockIndex,
        tile: null,
      };
    }

    const updated: QgPlayer = {
      ...player,
      score: player.score - QG_FACEDOWN_EXPANSION_COST,
      cells: nextCells,
      unlockedDocks: [...player.unlockedDocks, action.dockIndex],
    };
    const players = state.players.map((p, i) => (i === pIdx ? updated : p));
    const logEntry = `${player.name} bought a blank Garden Expansion (-6 pts).`;

    return advanceQgTurnOrRound(
      {
        ...state,
        players,
        supplyExpansions: nextSupply,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  return state;
}
