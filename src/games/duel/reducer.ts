import { hashStringToSeed, shuffleSeeded } from '../../engine/constants';
import { pickBotNames } from '../../engine/gameReducer';
import {
  createFullBonusChipDeck,
  createFullDuelBag,
  createPlacedDome,
  DUEL_ALL_TABLET_IDS,
  DUEL_DOME_PLATES,
  DUEL_DOME_SLOTS,
  DUEL_MAX_BROKEN_SLOTS,
  DUEL_MAX_ROUNDS,
  DUEL_PATTERN_LINES,
  DUEL_SPECIAL_ROW_POINTS,
  DUEL_STARTER_TABLETS,
  DUEL_STARTING_SCORE,
  gridToDomeCoord,
} from './plates';
import {
  canPlaceOnDuelLine,
  computeDuelFinalBreakdown,
  computeDuelPlacementScore,
  computeRoundPenalty,
  findBonusChipsToComplete,
  getLegalDuelActions,
  getMoonAccessibleCount,
  getValidTilingColumns,
  isDomeRowComplete,
  takesFromLargeMoon,
} from './rules';
import type {
  DuelAction,
  DuelColor,
  DuelDomePlateDef,
  DuelFactory,
  DuelGameState,
  DuelNewGameOptions,
  DuelPlayer,
  DuelRotation,
  DuelScoringTabletId,
} from './types';

const DUEL_AVATARS = ['☀️', '🌙'] as const;
const DUEL_ACCENTS = ['#f59e0b', '#38bdf8'] as const;

function drawDuelTiles(
  bag: readonly DuelColor[],
  tower: readonly DuelColor[],
  count: number,
  rngState: number
): { drawn: DuelColor[]; bag: DuelColor[]; tower: DuelColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const drawn: DuelColor[] = [];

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

function dealDuelFactories(
  bag: readonly DuelColor[],
  tower: readonly DuelColor[],
  bonusChipDeck: readonly DuelColor[],
  rngState: number
): {
  factories: DuelFactory[];
  bag: DuelColor[];
  tower: DuelColor[];
  bonusChipDeck: DuelColor[];
  rngState: number;
} {
  let nextBag = [...bag];
  let nextTower = [...tower];
  const nextChips = [...bonusChipDeck];
  let nextRng = rngState;
  const factories: DuelFactory[] = [];

  for (let id = 0; id < 5; id++) {
    const isLarge = id === 0;
    const drawCount = isLarge ? 5 : 4;
    const res = drawDuelTiles(nextBag, nextTower, drawCount, nextRng);
    nextBag = res.bag;
    nextTower = res.tower;
    nextRng = res.rngState;

    const chip = isLarge ? null : (nextChips.pop() ?? null);
    factories.push({
      id,
      isLarge,
      sun: res.drawn,
      moon: [],
      bonusChip: chip,
      bonusRevealed: false,
    });
  }

  return {
    factories,
    bag: nextBag,
    tower: nextTower,
    bonusChipDeck: nextChips,
    rngState: nextRng,
  };
}

function refillDomeMarket(
  market: readonly (DuelDomePlateDef | null)[],
  deck: readonly DuelDomePlateDef[]
): { domeMarket: (DuelDomePlateDef | null)[]; domeDeck: DuelDomePlateDef[] } {
  const nextMarket = [...market];
  const nextDeck = [...deck];
  for (let i = 0; i < 3; i++) {
    if (nextMarket[i] === null && nextDeck.length > 0) {
      nextMarket[i] = nextDeck.pop()!;
    }
  }
  return { domeMarket: nextMarket, domeDeck: nextDeck };
}

function makeEmptyLines() {
  return Array.from({ length: DUEL_PATTERN_LINES }, (_, idx) => ({
    capacity: idx + 1,
    color: null,
    count: 0,
  }));
}

export function createDuelGame(options: DuelNewGameOptions): DuelGameState {
  const seed = options.seed ?? hashStringToSeed(`duel-${Date.now()}-${Math.random()}`);
  const botNames = pickBotNames(1, seed, options.playerNames ?? []);
  let rngState = seed;

  const makePlayer = (idx: 0 | 1): DuelPlayer => {
    const isAI = options.mode === 'solo' && idx === 1;
    const customName = options.playerNames?.[idx]?.trim();
    const defaultName = isAI ? botNames[0] : idx === 0 ? 'You' : 'Player 2';
    return {
      id: `duel-p${idx + 1}`,
      name: customName || defaultName,
      isAI,
      ...(isAI ? { aiDifficulty: options.aiDifficulty } : {}),
      avatar: DUEL_AVATARS[idx],
      accentColor: DUEL_ACCENTS[idx],
      score: DUEL_STARTING_SCORE,
      lines: makeEmptyLines(),
      domes: Array(DUEL_DOME_SLOTS).fill(null),
      bonusChips: [],
      brokenTiles: [],
      hasFirstPlayerToken: false,
      domeTokensLeft: 2,
      bonusTakenThisRound: 0,
      passed: false,
    };
  };
  const players: [DuelPlayer, DuelPlayer] = [makePlayer(0), makePlayer(1)];

  // Shuffle 18 Dome-Plates -> 3 face-up + 15 in deck
  const domeShuf = shuffleSeeded(DUEL_DOME_PLATES, rngState);
  rngState = domeShuf.rngState;
  const domeDeck = [...domeShuf.items];
  const domeMarket: (DuelDomePlateDef | null)[] = [
    domeDeck.pop() ?? null,
    domeDeck.pop() ?? null,
    domeDeck.pop() ?? null,
  ];

  // Shuffle 20 Bonus Chips
  const chipShuf = shuffleSeeded(createFullBonusChipDeck(), rngState);
  rngState = chipShuf.rngState;

  // Shuffle 65 colored tiles & deal 5 Factories
  const bagShuf = shuffleSeeded(createFullDuelBag(), rngState);
  rngState = bagShuf.rngState;

  const dealt = dealDuelFactories(bagShuf.items, [], chipShuf.items, rngState);
  rngState = dealt.rngState;

  // Pick 3 Scoring Tablets
  let scoringTablets: DuelScoringTabletId[];
  if (options.tabletPreset === 'starter') {
    scoringTablets = [...DUEL_STARTER_TABLETS];
  } else {
    const tabShuf = shuffleSeeded(DUEL_ALL_TABLET_IDS, rngState);
    rngState = tabShuf.rngState;
    scoringTablets = tabShuf.items.slice(0, 3);
  }

  const gameId = `duel-${seed.toString(36)}-${Date.now().toString(36).slice(-4)}`;

  return {
    edition: 'duel',
    gameId,
    mode: options.mode,
    round: 1,
    phase: 'setup_dome',
    players,
    // Official setup: Player 2 picks the first starting Dome-Plate, then Player 1!
    currentPlayerIndex: 1,
    firstPlayerIndex: 0,
    setupDomesRemaining: 2,
    factories: dealt.factories,
    largeFactoryHasFirstToken: true,
    domeMarket,
    domeDeck,
    bonusChipDeck: dealt.bonusChipDeck,
    scoringTablets,
    bag: dealt.bag,
    tower: dealt.tower,
    winnerIndex: null,
    coachEnabled: options.coachEnabled,
    privacyHandoff: options.mode === 'pass_and_play' ? options.privacyHandoff : false,
    rngState,
    turnNumber: 1,
    log: [
      `Azul Duel begins! Each artist starts at 5 pts. ${players[1].name} picks the first Dome-Plate.`,
    ],
  };
}

export function dismissDuelHandoff(state: DuelGameState): DuelGameState {
  if (state.phase !== 'handoff') return state;
  return { ...state, phase: 'play' };
}

export function toggleDuelCoachHints(state: DuelGameState): DuelGameState {
  return { ...state, coachEnabled: !state.coachEnabled };
}

function maybeDuelHandoff(state: DuelGameState, prevPlayerIndex: 0 | 1): DuelGameState {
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

/** Place `count` tiles of `color` onto `targetLine` (or 'broken'), returning updated player + tower discards. */
function placeDraftedTilesOnPlayer(
  player: DuelPlayer,
  color: DuelColor,
  count: number,
  targetLine: number | 'broken'
): { player: DuelPlayer; overflowToTower: DuelColor[] } {
  let brokenCount = 0;
  let nextLines = player.lines;

  if (targetLine === 'broken') {
    brokenCount = count;
  } else {
    const line = player.lines[targetLine];
    const spaceLeft = line.capacity - line.count;
    const placed = Math.min(spaceLeft, count);
    brokenCount = count - placed;
    nextLines = player.lines.map((l, idx) =>
      idx === targetLine ? { ...l, color, count: l.count + placed } : l
    );
  }

  const nextBroken = [...player.brokenTiles];
  const overflowToTower: DuelColor[] = [];
  for (let i = 0; i < brokenCount; i++) {
    if (nextBroken.length < DUEL_MAX_BROKEN_SLOTS) {
      nextBroken.push(color);
    } else {
      overflowToTower.push(color);
    }
  }

  return {
    player: { ...player, lines: nextLines, brokenTiles: nextBroken },
    overflowToTower,
  };
}

/** Place a single tile at `(row, col)` on `player`, score orthogonal adjacency, and auto-fill Special space if dome finishes! */
function placeTileOnCeilingAndScore(
  player: DuelPlayer,
  row: number,
  col: number,
  color: DuelColor
): { player: DuelPlayer; pointsEarned: number; specialTriggered: boolean } {
  const { domeIndex, cellIndex } = gridToDomeCoord(row, col);
  const targetDome = player.domes[domeIndex];
  if (!targetDome) return { player, pointsEarned: 0, specialTriggered: false };

  const basePts = computeDuelPlacementScore(player, row, col);
  const nextTiles = [...targetDome.tiles] as [
    typeof targetDome.tiles[0],
    typeof targetDome.tiles[1],
    typeof targetDome.tiles[2],
    typeof targetDome.tiles[3],
  ];
  nextTiles[cellIndex] = color;

  let nextDomes = player.domes.map((d, idx) => (idx === domeIndex ? { ...d!, tiles: nextTiles } : d));
  let updated: DuelPlayer = { ...player, domes: nextDomes };
  let totalPts = basePts;
  let specialTriggered = false;

  // Check if this Dome-Plate has an auto-fill 'special' space and its other 3 cells are now ALL filled!
  if (targetDome.kind === 'special') {
    const specIdx = targetDome.spaces.indexOf('special');
    if (specIdx !== -1 && nextTiles[specIdx] === null) {
      const otherThreeFilled = nextTiles.every((t, i) => i === specIdx || t !== null);
      if (otherThreeFilled) {
        const domeRow = Math.floor(domeIndex / 3);
        const specRow = domeRow * 2 + Math.floor(specIdx / 2);
        // Special tiles score the points printed for their row, never adjacency
        const specPts = DUEL_SPECIAL_ROW_POINTS[specRow];

        const withSpecTiles = [...nextTiles] as typeof nextTiles;
        withSpecTiles[specIdx] = 'special';
        nextDomes = updated.domes.map((d, idx) => (idx === domeIndex ? { ...d!, tiles: withSpecTiles } : d));
        updated = { ...updated, domes: nextDomes };
        totalPts += specPts;
        specialTriggered = true;
      }
    }
  }

  return {
    player: { ...updated, score: updated.score + totalPts },
    pointsEarned: totalPts,
    specialTriggered,
  };
}

/** Pick best ceiling column in `rowIndex` for `color` (highest orthogonal score, preferring exact color over joker). */
export function chooseBestTilingColumn(player: DuelPlayer, rowIndex: number, color: DuelColor): number {
  const validCols = getValidTilingColumns(player, rowIndex, color);
  if (validCols.length <= 1) return validCols[0] ?? 0;

  let bestCol = validCols[0];
  let bestVal = -Infinity;
  for (const col of validCols) {
    const res = placeTileOnCeilingAndScore(player, rowIndex, col, color);
    const { domeIndex, cellIndex } = gridToDomeCoord(rowIndex, col);
    const isExact = player.domes[domeIndex]?.spaces[cellIndex] === color;
    const val = res.pointsEarned * 10 + (res.specialTriggered ? 8 : 0) + (isExact ? 1.5 : 0);
    if (val > bestVal) {
      bestVal = val;
      bestCol = col;
    }
  }
  return bestCol;
}

/**
 * Resolve Phase 2 (Dome-Tiling) row-by-row for players 0 then 1.
 * Automatically uses Bonus Chips when a started line can be completed and legally placed!
 * Pauses in `phase: 'tiling_choice'` if a human has 2+ valid columns in the same row.
 */
function runDomeTilingPhase(
  state: DuelGameState,
  startPlayer: 0 | 1 = 0,
  startRow = 0
): DuelGameState {
  let players: [DuelPlayer, DuelPlayer] = [{ ...state.players[0] }, { ...state.players[1] }];
  let tower = [...state.tower];
  const logs = [...state.log];

  for (let pIdx = startPlayer; pIdx < 2; pIdx++) {
    let player = players[pIdx];

    for (let r = pIdx === startPlayer ? startRow : 0; r < DUEL_PATTERN_LINES; r++) {
      const line = player.lines[r];
      if (line.count === 0 || line.color === null) continue;

      const color = line.color;
      let canScoreRow = line.count === line.capacity;
      let spentChipIndices: number[] | null = null;

      // If started but incomplete, check if Bonus Chips can finish it AND it has a valid ceiling target!
      if (!canScoreRow) {
        const missing = line.capacity - line.count;
        const validColsNow = getValidTilingColumns(player, r, color);
        if (validColsNow.length > 0) {
          const chipsNeeded = findBonusChipsToComplete(player.bonusChips, color, missing);
          if (chipsNeeded) {
            canScoreRow = true;
            spentChipIndices = chipsNeeded;
          }
        }
      }

      if (!canScoreRow) continue;

      const validCols = getValidTilingColumns(player, r, color);
      if (validCols.length === 0) {
        if (!isDomeRowComplete(player, r)) {
          // Official rule: dome row isn't full yet, so tiles stay on the line for next round!
          continue;
        }
        // All 3 domes in this row exist with no matching/joker space -> 1 tile breaks, rest to tower!
        const nextLines = player.lines.map((l, idx) =>
          idx === r ? { ...l, color: null, count: 0 } : l
        );
        const nextBroken = [...player.brokenTiles];
        if (nextBroken.length < DUEL_MAX_BROKEN_SLOTS) {
          nextBroken.push(color);
        } else {
          tower.push(color);
        }
        for (let i = 0; i < line.count - 1; i++) tower.push(color);
        player = { ...player, lines: nextLines, brokenTiles: nextBroken };
        players = pIdx === 0 ? [player, players[1]] : [players[0], player];
        logs.push(`${player.name}'s row ${r + 1} (${color}) had no valid ceiling slot — 1 tile broke!`);
        continue;
      }

      // Spend Bonus Chips if used to finish this line
      if (spentChipIndices && spentChipIndices.length > 0) {
        const spentSet = new Set(spentChipIndices);
        const remainingChips = player.bonusChips.filter((_, idx) => !spentSet.has(idx));
        player = { ...player, bonusChips: remainingChips };
        players = pIdx === 0 ? [player, players[1]] : [players[0], player];
        logs.push(`${player.name} spent ${spentChipIndices.length} Bonus Chips to complete row ${r + 1}!`);
      }

      // If human has 2+ valid columns in row `r`, pause and let them choose the exact ceiling column!
      if (!player.isAI && validCols.length > 1) {
        return {
          ...state,
          phase: 'tiling_choice',
          players,
          currentPlayerIndex: pIdx as 0 | 1,
          tower,
          pendingTiling: {
            playerIndex: pIdx,
            rowIndex: r,
            color,
            validCols,
          },
          log: logs.slice(-40),
        };
      }

      const chosenCol = validCols.length === 1 ? validCols[0] : chooseBestTilingColumn(player, r, color);
      const tiled = applySingleRowTiling(player, r, chosenCol, color, tower);
      player = tiled.player;
      tower = tiled.tower;
      players = pIdx === 0 ? [player, players[1]] : [players[0], player];
      logs.push(
        `${player.name} tiled ${color} on R${r + 1}C${chosenCol + 1} (+${tiled.pointsEarned} pts${
          tiled.specialTriggered ? ' + Special!' : ''
        }).`
      );
    }
  }

  return finishRoundAfterTiling({ ...state, players, tower, pendingTiling: undefined, log: logs.slice(-40) });
}

function applySingleRowTiling(
  player: DuelPlayer,
  rowIndex: number,
  colIndex: number,
  color: DuelColor,
  tower: readonly DuelColor[]
): { player: DuelPlayer; tower: DuelColor[]; pointsEarned: number; specialTriggered: boolean } {
  const line = player.lines[rowIndex];
  const nextTower = [...tower];
  // 1 real tile moves onto the ceiling; all other real tiles on the line return to the Tower!
  for (let i = 0; i < Math.max(0, line.count - 1); i++) {
    nextTower.push(color);
  }
  const clearedLines = player.lines.map((l, idx) =>
    idx === rowIndex ? { ...l, color: null, count: 0 } : l
  );
  const placed = placeTileOnCeilingAndScore({ ...player, lines: clearedLines }, rowIndex, colIndex, color);
  return {
    player: placed.player,
    tower: nextTower,
    pointsEarned: placed.pointsEarned,
    specialTriggered: placed.specialTriggered,
  };
}

/** Human selects which column in `pendingTiling.rowIndex` receives the completed line's tile. */
export function applyDuelTilingChoice(state: DuelGameState, colIndex: number): DuelGameState {
  if (state.phase !== 'tiling_choice' || !state.pendingTiling) return state;
  const { playerIndex, rowIndex, color, validCols } = state.pendingTiling;
  if (!validCols.includes(colIndex)) return state;

  const player = state.players[playerIndex];
  const tiled = applySingleRowTiling(player, rowIndex, colIndex, color, state.tower);
  const players: [DuelPlayer, DuelPlayer] =
    playerIndex === 0 ? [tiled.player, state.players[1]] : [state.players[0], tiled.player];

  const logEntry = `${player.name} tiled ${color} on R${rowIndex + 1}C${colIndex + 1} (+${tiled.pointsEarned} pts${
    tiled.specialTriggered ? ' + Special!' : ''
  }).`;

  const nextState: DuelGameState = {
    ...state,
    players,
    tower: tiled.tower,
    pendingTiling: undefined,
    log: [...state.log.slice(-40), logEntry],
  };

  if (rowIndex + 1 < DUEL_PATTERN_LINES) {
    return runDomeTilingPhase(nextState, playerIndex as 0 | 1, rowIndex + 1);
  }
  if (playerIndex === 0) {
    return runDomeTilingPhase(nextState, 1, 0);
  }
  return finishRoundAfterTiling(nextState);
}

function finishRoundAfterTiling(state: DuelGameState): DuelGameState {
  let tower = [...state.tower];
  const logs = [...state.log];

  // Safety sweep for matches saved under the older rules, where players could pass with tiles left
  for (const f of state.factories) {
    if (f.sun.length > 0) tower.push(...f.sun);
    if (f.moon.length > 0) tower.push(...f.moon);
  }
  const emptiedFactories = state.factories.map((f) => ({ ...f, sun: [], moon: [] }));

  // Apply end-of-round penalties (Broken tiles -1,-2,-3,-4 + First Player token -2)
  const applyPenalty = (p: DuelPlayer): DuelPlayer => {
    const pen = computeRoundPenalty(p);
    if (p.brokenTiles.length > 0) {
      tower = [...tower, ...p.brokenTiles];
    }
    if (pen > 0) {
      logs.push(`${p.name} lost -${pen} pts in round penalties.`);
    }
    return {
      ...p,
      score: Math.max(0, p.score - pen),
      brokenTiles: [],
    };
  };
  const penalizedPlayers: [DuelPlayer, DuelPlayer] = [
    applyPenalty(state.players[0]),
    applyPenalty(state.players[1]),
  ];

  // After Round 5 -> Endgame Scoring Tablets!
  if (state.round >= DUEL_MAX_ROUNDS) {
    const b0 = computeDuelFinalBreakdown(state, penalizedPlayers[0]);
    const b1 = computeDuelFinalBreakdown(state, penalizedPlayers[1]);
    const finalPlayers: [DuelPlayer, DuelPlayer] = [
      { ...penalizedPlayers[0], score: b0.total },
      { ...penalizedPlayers[1], score: b1.total },
    ];

    let winnerIndex: 0 | 1;
    if (b0.total > b1.total) winnerIndex = 0;
    else if (b1.total > b0.total) winnerIndex = 1;
    else {
      // Official Azul Duel tie-breaker: holder of the Starting Player tile wins!
      winnerIndex = finalPlayers[0].hasFirstPlayerToken
        ? 0
        : finalPlayers[1].hasFirstPlayerToken
          ? 1
          : state.firstPlayerIndex;
    }

    logs.push(
      `Duel Complete! ${finalPlayers[winnerIndex].name} wins (${finalPlayers[winnerIndex].score} vs ${
        finalPlayers[1 - winnerIndex].score
      })!`
    );

    return {
      ...state,
      phase: 'game_over',
      players: finalPlayers,
      factories: emptiedFactories,
      tower,
      finalBreakdowns: [b0, b1],
      winnerIndex,
      log: logs.slice(-40),
    };
  }

  // Prepare Next Round (2..5)
  const nextRound = state.round + 1;
  const dealt = dealDuelFactories(state.bag, tower, state.bonusChipDeck, state.rngState);

  // Refill Dome Market in Rounds 2..4; in Round 5 all 9 domes per player are already placed!
  const { domeMarket, domeDeck } =
    nextRound < DUEL_MAX_ROUNDS
      ? refillDomeMarket(state.domeMarket, state.domeDeck)
      : { domeMarket: [null, null, null] as (DuelDomePlateDef | null)[], domeDeck: state.domeDeck };

  const prepNext = (p: DuelPlayer): DuelPlayer => ({
    ...p,
    hasFirstPlayerToken: false,
    domeTokensLeft: nextRound < DUEL_MAX_ROUNDS ? 2 : 0,
    bonusTakenThisRound: 0,
    passed: false,
  });
  const nextPlayers: [DuelPlayer, DuelPlayer] = [
    prepNext(penalizedPlayers[0]),
    prepNext(penalizedPlayers[1]),
  ];

  const starter = state.firstPlayerIndex;

  return {
    ...state,
    round: nextRound,
    phase: 'play',
    players: nextPlayers,
    currentPlayerIndex: starter,
    factories: dealt.factories,
    largeFactoryHasFirstToken: true,
    domeMarket,
    domeDeck,
    bonusChipDeck: dealt.bonusChipDeck,
    bag: dealt.bag,
    tower: dealt.tower,
    rngState: dealt.rngState,
    turnNumber: state.turnNumber + 1,
    log: [...logs.slice(-40), `Round ${nextRound}/5 begins! ${nextPlayers[starter].name} goes first.`],
  };
}

function advanceDuelTurn(state: DuelGameState, prevPlayerIndex: 0 | 1): DuelGameState {
  const [p0, p1] = state.players;
  if (p0.passed && p1.passed) {
    return runDomeTilingPhase({ ...state, phase: 'play' }, 0, 0);
  }

  // Check if nothing interactive remains on the table for any unpassed player -> auto-finish Phase 1!
  const anyTiles = state.factories.some((f) => f.sun.length > 0 || f.moon.length > 0);
  const anyRevealedChips = state.factories.some((f) => !f.isLarge && f.bonusRevealed && f.bonusChip !== null);
  const anyUnpassedCanClaimChip =
    anyRevealedChips &&
    state.players.some((p) => !p.passed && p.bonusTakenThisRound < 2);
  const anyUnpassedCanClaimDome =
    state.players.some(
      (p) =>
        !p.passed &&
        p.domeTokensLeft > 0 &&
        p.domes.some((d) => d === null) &&
        (state.domeMarket.some((m) => m !== null) || (state.domeDeck.length > 0 && p.score >= 1))
    );

  if (!anyTiles && !anyUnpassedCanClaimChip && !anyUnpassedCanClaimDome) {
    return runDomeTilingPhase(
      {
        ...state,
        players: [
          { ...p0, passed: true },
          { ...p1, passed: true },
        ],
      },
      0,
      0
    );
  }

  const otherIndex = (1 - prevPlayerIndex) as 0 | 1;
  const nextIndex = state.players[otherIndex].passed ? prevPlayerIndex : otherIndex;

  return maybeDuelHandoff(
    { ...state, phase: 'play', currentPlayerIndex: nextIndex },
    prevPlayerIndex
  );
}

/** Smart default placement of a Dome-Plate for AI (picks best open ceiling slot + rotation). */
export function chooseBestDomePlacement(
  player: DuelPlayer,
  plate: DuelDomePlateDef
): { domeSlot: number; rotation: DuelRotation } {
  const openSlots = player.domes
    .map((d, idx) => (d === null ? idx : -1))
    .filter((idx) => idx !== -1);
  if (openSlots.length === 0) return { domeSlot: 0, rotation: 0 };

  let bestSlot = openSlots[0];
  let bestRot: DuelRotation = 0;
  let bestScore = -Infinity;

  for (const slot of openSlots) {
    const domeRow = Math.floor(slot / 3);
    const domeCol = slot % 3;
    const rowA = domeRow * 2;
    const rowB = domeRow * 2 + 1;

    for (const rot of [0, 1, 2, 3] as const) {
      const placed = createPlacedDome(plate, rot);
      let s = 0;
      // Favor placing next to existing domes for strong orthogonal chains
      const neighbors = [
        domeRow > 0 ? (domeRow - 1) * 3 + domeCol : -1,
        domeRow < 2 ? (domeRow + 1) * 3 + domeCol : -1,
        domeCol > 0 ? domeRow * 3 + (domeCol - 1) : -1,
        domeCol < 2 ? domeRow * 3 + (domeCol + 1) : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && player.domes[n] !== null) s += 2.2;
      }
      // Prefer matching colors already sitting in pattern lines rowA / rowB!
      const lineA = player.lines[rowA];
      const lineB = player.lines[rowB];
      if (lineA.color && (placed.spaces[0] === lineA.color || placed.spaces[1] === lineA.color || placed.spaces[0] === 'joker' || placed.spaces[1] === 'joker')) {
        s += 5 + lineA.count * 2;
      }
      if (lineB.color && (placed.spaces[2] === lineB.color || placed.spaces[3] === lineB.color || placed.spaces[2] === 'joker' || placed.spaces[3] === 'joker')) {
        s += 5 + lineB.count * 2;
      }
      // Slight preference for top rows early (faster 1-3 tile lines!)
      s += (2 - domeRow) * 1.1;
      if (s > bestScore) {
        bestScore = s;
        bestSlot = slot;
        bestRot = rot;
      }
    }
  }

  return { domeSlot: bestSlot, rotation: bestRot };
}

/** Smart Moon stacking order for AI: puts colors opponent wants at bottom, self-wanted on top! */
function chooseSmartMoonStackOrder(
  state: DuelGameState,
  playerIndex: 0 | 1,
  leftovers: readonly DuelColor[]
): DuelColor[] {
  const self = state.players[playerIndex];
  const opp = state.players[1 - playerIndex];
  const scoreColor = (c: DuelColor) => {
    let val = 0;
    for (const l of self.lines) {
      if (l.color === c && l.count < l.capacity) val += 3;
    }
    for (const l of opp.lines) {
      if (l.color === c && l.count < l.capacity) val -= 3.5;
    }
    return val;
  };
  // Index length-1 is TOP of stack -> sort ascending so highest value for self sits at top!
  return [...leftovers].sort((a, b) => scoreColor(a) - scoreColor(b));
}

/** Setup Dome Draft: active player claims a face-up Dome-Plate and places it at `(domeSlot, rotation)`. */
export function applyDuelSetupDome(
  state: DuelGameState,
  marketIndex: number,
  domeSlot: number,
  rotation: DuelRotation
): DuelGameState {
  if (state.phase !== 'setup_dome') return state;
  const plate = state.domeMarket[marketIndex];
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  if (!plate || domeSlot < 0 || domeSlot >= DUEL_DOME_SLOTS || player.domes[domeSlot] !== null) {
    return state;
  }

  const nextDomes = player.domes.map((d, idx) =>
    idx === domeSlot ? createPlacedDome(plate, rotation) : d
  );
  const updatedPlayer: DuelPlayer = { ...player, domes: nextDomes };
  const players: [DuelPlayer, DuelPlayer] =
    pIdx === 0 ? [updatedPlayer, state.players[1]] : [state.players[0], updatedPlayer];

  const clearedMarket = state.domeMarket.map((m, idx) => (idx === marketIndex ? null : m));
  const { domeMarket, domeDeck } = refillDomeMarket(clearedMarket, state.domeDeck);
  const remaining = state.setupDomesRemaining - 1;
  const logEntry = `${player.name} placed starting Dome-Plate (${plate.kind}) on slot ${domeSlot + 1}.`;

  if (remaining > 0) {
    return {
      ...state,
      players,
      currentPlayerIndex: (1 - pIdx) as 0 | 1,
      setupDomesRemaining: remaining,
      domeMarket,
      domeDeck,
      turnNumber: state.turnNumber + 1,
      log: [...state.log.slice(-40), logEntry],
    };
  }

  return {
    ...state,
    phase: 'play',
    players,
    currentPlayerIndex: state.firstPlayerIndex,
    setupDomesRemaining: 0,
    domeMarket,
    domeDeck,
    turnNumber: state.turnNumber + 1,
    log: [
      ...state.log.slice(-40),
      logEntry,
      `Round 1/5 begins! ${players[state.firstPlayerIndex].name} goes first.`,
    ],
  };
}

/** Finish placing a claimed Dome-Plate onto ceiling slot `domeSlot` with `rotation`. */
export function applyDuelPlaceDome(
  state: DuelGameState,
  domeSlot: number,
  rotation: DuelRotation
): DuelGameState {
  if (state.phase !== 'place_dome' || !state.pendingDome) return state;
  const { playerIndex, plate } = state.pendingDome;
  const player = state.players[playerIndex];
  if (domeSlot < 0 || domeSlot >= DUEL_DOME_SLOTS || player.domes[domeSlot] !== null) {
    return state;
  }

  const nextDomes = player.domes.map((d, idx) =>
    idx === domeSlot ? createPlacedDome(plate, rotation) : d
  );
  const updatedPlayer: DuelPlayer = { ...player, domes: nextDomes };
  const players: [DuelPlayer, DuelPlayer] =
    playerIndex === 0 ? [updatedPlayer, state.players[1]] : [state.players[0], updatedPlayer];

  const logEntry = `${player.name} installed a ${plate.kind} Dome-Plate on slot ${domeSlot + 1}.`;

  return advanceDuelTurn(
    {
      ...state,
      players,
      pendingDome: undefined,
      turnNumber: state.turnNumber + 1,
      log: [...state.log.slice(-40), logEntry],
    },
    playerIndex as 0 | 1
  );
}

/** True when the player drawing face-down Dome-Plates may pay 1 more point for another one. */
export function canDrawAnotherDuelDome(state: DuelGameState): boolean {
  const draw = state.pendingDraw;
  return (
    state.phase === 'draw_dome' &&
    draw !== undefined &&
    !draw.revealed &&
    state.domeDeck.length > 0 &&
    state.players[draw.playerIndex].score >= 1
  );
}

/** Pay 1 more point to draw another face-down Dome-Plate before looking at any of them. */
export function applyDuelDrawAnotherDome(state: DuelGameState): DuelGameState {
  const draw = state.pendingDraw;
  if (!draw || !canDrawAnotherDuelDome(state)) return state;
  const domeDeck = [...state.domeDeck];
  const plate = domeDeck.pop()!;
  const player = state.players[draw.playerIndex];
  const updated: DuelPlayer = { ...player, score: player.score - 1 };
  return {
    ...state,
    players: draw.playerIndex === 0 ? [updated, state.players[1]] : [state.players[0], updated],
    domeDeck,
    pendingDraw: { ...draw, plates: [...draw.plates, plate] },
    log: [...state.log.slice(-40), `${player.name} spent 1 pt to draw another Dome-Plate.`],
  };
}

function keepDrawnDome(state: DuelGameState, playerIndex: number, plate: DuelDomePlateDef): DuelGameState {
  return {
    ...state,
    phase: 'place_dome',
    pendingDraw: undefined,
    pendingDome: { playerIndex, plate },
  };
}

/** Stop drawing and look at the plates. A single plate goes straight to placement. */
export function applyDuelRevealDrawnDomes(state: DuelGameState): DuelGameState {
  const draw = state.pendingDraw;
  if (state.phase !== 'draw_dome' || !draw || draw.revealed) return state;
  if (draw.plates.length === 1) return keepDrawnDome(state, draw.playerIndex, draw.plates[0]);
  return { ...state, pendingDraw: { ...draw, revealed: true } };
}

/**
 * First pick: the plate to keep. Each later pick goes under the pile, below the ones returned before it.
 * The last plate returns by itself since no order is left to choose.
 */
export function applyDuelPickDrawnDome(state: DuelGameState, index: number): DuelGameState {
  const draw = state.pendingDraw;
  if (state.phase !== 'draw_dome' || !draw || !draw.revealed || !draw.plates[index]) return state;
  const picked = draw.plates[index];
  const plates = draw.plates.filter((_, i) => i !== index);
  const kept = draw.kept ?? picked;
  const returned = draw.kept ? [picked] : [];
  if (plates.length === 1) returned.push(plates.pop()!);
  // The pile is drawn from its end, so its bottom is the start of the array
  const domeDeck = [...returned.reverse(), ...state.domeDeck];
  if (plates.length === 0) return keepDrawnDome({ ...state, domeDeck }, draw.playerIndex, kept);
  return { ...state, domeDeck, pendingDraw: { ...draw, plates, kept } };
}

/**
 * Finish stacking leftover tiles onto a Small Factory's Moon side.
 * `orderedLeftovers[orderedLeftovers.length - 1]` sits on TOP of the Moon stack!
 */
export function applyDuelStackMoon(
  state: DuelGameState,
  orderedLeftovers: readonly DuelColor[]
): DuelGameState {
  if (state.phase !== 'stack_moon' || !state.pendingStack) return state;
  const { playerIndex, factoryIndex, leftovers } = state.pendingStack;
  if (orderedLeftovers.length !== leftovers.length) return state;

  // Validate same multiset of colors
  const expected = [...leftovers].sort().join(',');
  const provided = [...orderedLeftovers].sort().join(',');
  if (expected !== provided) return state;

  const factories = state.factories.map((f, idx) => {
    if (idx !== factoryIndex) return f;
    const nextMoon = [...f.moon, ...orderedLeftovers];
    return {
      ...f,
      moon: nextMoon,
      bonusRevealed: f.sun.length === 0 && nextMoon.length === 0 ? true : f.bonusRevealed,
    };
  });

  const topColor = orderedLeftovers[orderedLeftovers.length - 1];
  const logEntry = `${state.players[playerIndex].name} stacked Factory ${factoryIndex + 1} Moon (${topColor} on top).`;

  return advanceDuelTurn(
    {
      ...state,
      factories,
      pendingStack: undefined,
      log: [...state.log.slice(-40), logEntry],
    },
    playerIndex as 0 | 1
  );
}

/** Execute any Phase 1 action (`play` phase). */
export function applyDuelAction(state: DuelGameState, action: DuelAction): DuelGameState {
  if (state.phase !== 'play') return state;
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];
  if (player.passed) return state;

  if (action.kind === 'pass') {
    const legal = getLegalDuelActions(state);
    if (!legal.some((a) => a.kind === 'pass')) return state;
    const updated: DuelPlayer = { ...player, passed: true };
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [updated, state.players[1]] : [state.players[0], updated];
    return advanceDuelTurn(
      {
        ...state,
        players,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), `${player.name} passed for the round.`],
      },
      pIdx
    );
  }

  if (action.kind === 'take_bonus_chip') {
    const f = state.factories[action.factoryIndex];
    if (!f || f.isLarge || !f.bonusRevealed || f.bonusChip === null || player.bonusTakenThisRound >= 2) {
      return state;
    }
    const chip = f.bonusChip;
    const factories = state.factories.map((fac, idx) =>
      idx === action.factoryIndex ? { ...fac, bonusChip: null } : fac
    );
    const updated: DuelPlayer = {
      ...player,
      bonusChips: [...player.bonusChips, chip],
      bonusTakenThisRound: player.bonusTakenThisRound + 1,
    };
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [updated, state.players[1]] : [state.players[0], updated];

    return advanceDuelTurn(
      {
        ...state,
        players,
        factories,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), `${player.name} claimed a ${chip} Bonus Chip.`],
      },
      pIdx
    );
  }

  if (action.kind === 'claim_dome_market') {
    const plate = state.domeMarket[action.marketIndex];
    if (!plate || player.domeTokensLeft <= 0 || !player.domes.some((d) => d === null)) {
      return state;
    }
    const domeMarket = state.domeMarket.map((m, idx) => (idx === action.marketIndex ? null : m));
    const updated: DuelPlayer = { ...player, domeTokensLeft: player.domeTokensLeft - 1 };
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [updated, state.players[1]] : [state.players[0], updated];

    const pendingState: DuelGameState = {
      ...state,
      phase: 'place_dome',
      players,
      domeMarket,
      pendingDome: { playerIndex: pIdx, plate },
    };

    if (player.isAI) {
      const choice = chooseBestDomePlacement(updated, plate);
      return applyDuelPlaceDome(pendingState, choice.domeSlot, choice.rotation);
    }
    return pendingState;
  }

  if (action.kind === 'claim_dome_deck') {
    if (
      state.domeDeck.length === 0 ||
      player.domeTokensLeft <= 0 ||
      player.score < 1 ||
      !player.domes.some((d) => d === null)
    ) {
      return state;
    }
    const nextDeck = [...state.domeDeck];
    const plate = nextDeck.pop()!;
    const updated: DuelPlayer = {
      ...player,
      score: player.score - 1,
      domeTokensLeft: player.domeTokensLeft - 1,
    };
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [updated, state.players[1]] : [state.players[0], updated];

    const paidState: DuelGameState = {
      ...state,
      players,
      domeDeck: nextDeck,
      log: [...state.log.slice(-40), `${player.name} spent 1 pt to draw a Dome-Plate from the deck.`],
    };

    if (player.isAI) {
      const choice = chooseBestDomePlacement(updated, plate);
      return applyDuelPlaceDome(
        { ...paidState, phase: 'place_dome', pendingDome: { playerIndex: pIdx, plate } },
        choice.domeSlot,
        choice.rotation
      );
    }
    return {
      ...paidState,
      phase: 'draw_dome',
      pendingDraw: { playerIndex: pIdx, plates: [plate], revealed: false, kept: null },
    };
  }

  if (action.kind === 'draft_sun') {
    const f = state.factories[action.factoryIndex];
    if (!f || f.sun.length === 0) return state;
    const picked = f.sun.filter((t) => t === action.color);
    if (picked.length === 0) return state;
    if (action.targetLine !== 'broken' && !canPlaceOnDuelLine(player, action.targetLine, action.color)) {
      return state;
    }

    const leftovers = f.sun.filter((t) => t !== action.color);
    const placed = placeDraftedTilesOnPlayer(player, action.color, picked.length, action.targetLine);
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [placed.player, state.players[1]] : [state.players[0], placed.player];

    const targetLabel = action.targetLine === 'broken' ? 'Broken Tiles' : `Line ${action.targetLine + 1}`;
    const logEntry = `${player.name} drafted ${picked.length} ${action.color} from ${
      f.isLarge ? 'Large Factory' : `Factory ${action.factoryIndex + 1}`
    } Sun → ${targetLabel}.`;

    const distinctLeftovers = new Set(leftovers).size;

    // Small factory with 2+ distinct leftover colors -> player chooses Moon stack order!
    if (!f.isLarge && distinctLeftovers >= 2) {
      const factoriesClearedSun = state.factories.map((fac, idx) =>
        idx === action.factoryIndex ? { ...fac, sun: [] } : fac
      );
      const pendingState: DuelGameState = {
        ...state,
        phase: 'stack_moon',
        players,
        factories: factoriesClearedSun,
        tower: [...state.tower, ...placed.overflowToTower],
        pendingStack: {
          playerIndex: pIdx,
          factoryIndex: action.factoryIndex,
          leftovers,
        },
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      };

      if (player.isAI) {
        const ordered = chooseSmartMoonStackOrder(pendingState, pIdx, leftovers);
        return applyDuelStackMoon(pendingState, ordered);
      }
      return pendingState;
    }

    // Large factory OR small factory with 0..1 distinct leftover color -> move leftovers straight to Moon!
    const factories = state.factories.map((fac, idx) => {
      if (idx !== action.factoryIndex) return fac;
      const nextMoon = [...fac.moon, ...leftovers];
      return {
        ...fac,
        sun: [],
        moon: nextMoon,
        bonusRevealed: !fac.isLarge && nextMoon.length === 0 ? true : fac.bonusRevealed,
      };
    });

    return advanceDuelTurn(
      {
        ...state,
        players,
        factories,
        tower: [...state.tower, ...placed.overflowToTower],
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // draft_moon
  if (action.kind === 'draft_moon') {
    const avail = getMoonAccessibleCount(state.factories, action.color);
    if (avail === 0) return state;
    if (action.targetLine !== 'broken' && !canPlaceOnDuelLine(player, action.targetLine, action.color)) {
      return state;
    }

    let takenCount = 0;
    const factories = state.factories.map((f) => {
      if (f.isLarge) {
        const keep = f.moon.filter((t) => t !== action.color);
        takenCount += f.moon.length - keep.length;
        return { ...f, moon: keep };
      }
      const nextMoon = [...f.moon];
      while (nextMoon.length > 0 && nextMoon[nextMoon.length - 1] === action.color) {
        nextMoon.pop();
        takenCount++;
      }
      const nowEmpty = f.sun.length === 0 && nextMoon.length === 0;
      return {
        ...f,
        moon: nextMoon,
        bonusRevealed: nowEmpty ? true : f.bonusRevealed,
      };
    });

    // Official rule: the first player to take tiles from the Large Factory's MOON takes the Starting Player tile
    const tookFirstToken = state.largeFactoryHasFirstToken && takesFromLargeMoon(state.factories, action.color);
    const placed = placeDraftedTilesOnPlayer(player, action.color, takenCount, action.targetLine);
    const updatedSelf: DuelPlayer = tookFirstToken
      ? { ...placed.player, hasFirstPlayerToken: true }
      : placed.player;
    const players: [DuelPlayer, DuelPlayer] =
      pIdx === 0 ? [updatedSelf, state.players[1]] : [state.players[0], updatedSelf];

    const targetLabel = action.targetLine === 'broken' ? 'Broken Tiles' : `Line ${action.targetLine + 1}`;
    const logEntry = `${player.name} collected ${takenCount} ${action.color} from Moon stacks → ${targetLabel}${
      tookFirstToken ? ' [1st Player -2]' : ''
    }.`;

    return advanceDuelTurn(
      {
        ...state,
        players,
        firstPlayerIndex: tookFirstToken ? pIdx : state.firstPlayerIndex,
        largeFactoryHasFirstToken: state.largeFactoryHasFirstToken && !tookFirstToken,
        factories,
        tower: [...state.tower, ...placed.overflowToTower],
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  return state;
}
