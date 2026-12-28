import type {
  ActionLogEntry,
  DraftMove,
  FinalBonusBreakdown,
  GameState,
  NewGameOptions,
  PatternLine,
  PlayerState,
  RoundPlayerSummary,
  TileColor,
  WallTileScoring,
} from '../types/game';
import {
  createFullBag,
  FACTORY_COUNT_BY_PLAYERS,
  FACTORY_SIZE,
  hashStringToSeed,
  MAX_FLOOR_SLOTS,
  shuffleSeeded,
  WALL_SIZE,
} from './constants';
import { chooseAIWallCol } from './ai';
import { isCrystalVariant } from './boards';
import {
  calculateFinalBonuses,
  calculateFloorPenalty,
  checkPatternLineLegality,
  determineWinners,
  getLegalWallCols,
  canCompleteAnyRow,
  hasCompletedAnyRow,
  isDraftingPhaseComplete,
  scoreWallPlacement,
} from './rules';

const COLOR_NAME_EN: Record<TileColor, string> = {
  blue: 'Cobalt',
  yellow: 'Gold',
  red: 'Crimson',
  black: 'Obsidian',
  teal: 'Turquoise',
};

const COLOR_NAME_PT: Record<TileColor, string> = {
  blue: 'Cobalto',
  yellow: 'Ouro',
  red: 'Carmesim',
  black: 'Obsidiana',
  teal: 'Turquesa',
};

function makeEmptyPatternLines(): PatternLine[] {
  return Array.from({ length: WALL_SIZE }, (_, i) => ({
    capacity: i + 1,
    color: null,
    count: 0,
  }));
}

function makeEmptyWall(): (TileColor | null)[][] {
  return Array.from({ length: WALL_SIZE }, () => Array<TileColor | null>(WALL_SIZE).fill(null));
}

function clonePlayers(players: PlayerState[]): PlayerState[] {
  return players.map((p) => ({
    ...p,
    patternLines: p.patternLines.map((l) => ({ ...l })),
    wall: p.wall.map((r) => [...r]),
    floor: [...p.floor],
  }));
}

function refillFactories(
  factoryCount: number,
  bagIn: TileColor[],
  lidIn: TileColor[],
  rngStateIn: number
): { factories: TileColor[][]; bag: TileColor[]; lid: TileColor[]; rngState: number } {
  let bag = [...bagIn];
  let lid = [...lidIn];
  let rngState = rngStateIn;
  const factories: TileColor[][] = [];

  for (let f = 0; f < factoryCount; f++) {
    const display: TileColor[] = [];
    for (let t = 0; t < FACTORY_SIZE; t++) {
      if (bag.length === 0) {
        if (lid.length === 0) break;
        const reshuffled = shuffleSeeded(lid, rngState);
        bag = reshuffled.items;
        rngState = reshuffled.rngState;
        lid = [];
      }
      const next = bag.pop();
      if (next) display.push(next);
    }
    factories.push(display);
  }

  return { factories, bag, lid, rngState };
}

function addLog(
  log: ActionLogEntry[],
  counter: number,
  round: number,
  actorIndex: number | null,
  kind: ActionLogEntry['kind'],
  textEn: string,
  textPt: string
): ActionLogEntry[] {
  const entry: ActionLogEntry = {
    id: `log-${counter}-${log.length}`,
    round,
    actorIndex,
    kind,
    textEn,
    textPt,
  };
  return [entry, ...log].slice(0, 120);
}

export function createNewGame(options: NewGameOptions): GameState {
  const seed = options.seed ?? hashStringToSeed(`${Date.now()}-${Math.random()}`);
  const shuffled = shuffleSeeded(createFullBag(), seed);
  const factoryCount = FACTORY_COUNT_BY_PLAYERS[options.playerCount];
  const { factories, bag, lid, rngState } = refillFactories(factoryCount, shuffled.items, [], shuffled.rngState);

  const aiNames = ['Beatriz', 'Duarte', 'Inês'];
  const players: PlayerState[] = Array.from({ length: options.playerCount }, (_, idx) => {
    const isAI = options.mode === 'solo' && idx > 0;
    const defaultName =
      options.mode === 'solo'
        ? idx === 0
          ? 'You'
          : aiNames[idx - 1] ?? `Artisan ${idx}`
        : `Player ${idx + 1}`;
    const name = options.playerNames?.[idx]?.trim() || defaultName;
    return {
      id: `p-${idx + 1}`,
      name,
      isAI,
      aiDifficulty: isAI ? options.aiDifficulty ?? 'artisan' : undefined,
      score: 0,
      patternLines: makeEmptyPatternLines(),
      wall: makeEmptyWall(),
      floor: [],
      hasFirstMarker: false,
    };
  });

  const gameId = options.gameId ?? `azul-${seed.toString(36)}-${Date.now().toString(36)}`;

  return {
    gameId,
    mode: options.mode,
    variant: options.variant,
    phase: 'drafting',
    round: 1,
    players,
    activePlayerIndex: 0,
    firstPlayerIndex: 0,
    factories,
    center: [],
    centerHasFirstMarker: true,
    bag,
    lid,
    rngState,
    coachEnabled: options.coachEnabled ?? true,
    privacyHandoff: options.mode === 'pass_and_play' ? Boolean(options.privacyHandoff) : false,
    awaitingHandoff: false,
    tutorialActive: false,
    tutorialStep: 0,
    dailyKey: options.dailyKey,
    pendingWallChoice: null,
    lastRoundRecap: null,
    finalBonuses: null,
    winnerIndices: [],
    lastAction: null,
    log: [
      {
        id: 'log-init',
        round: 1,
        actorIndex: null,
        kind: 'round',
        textEn: `Round 1 begins! ${players[0].name} drafts first.`,
        textPt: `A Rodada 1 começou! ${players[0].name} escolhe primeiro.`,
      },
    ],
    actionCounter: 1,
  };
}

/**
 * Deterministic learning-focused 2-player game where Round 1 factories are curated
 * so every tutorial milestone (Factory Draft → Pattern Line → Center Draft + 1-Marker → Wall-Tiling)
 * plays smoothly and transparently.
 */
export function createTutorialGame(): GameState {
  const curatedFactories: TileColor[][] = [
    ['blue', 'blue', 'yellow', 'red'],
    ['red', 'red', 'black', 'teal'],
    ['yellow', 'yellow', 'yellow', 'blue'],
    ['teal', 'teal', 'black', 'red'],
    ['black', 'blue', 'yellow', 'teal'],
  ];

  // Remove the 20 curated tiles from a full 100-tile bag
  const fullBag = createFullBag();
  for (const f of curatedFactories) {
    for (const tile of f) {
      const idx = fullBag.indexOf(tile);
      if (idx >= 0) fullBag.splice(idx, 1);
    }
  }
  const seed = hashStringToSeed('azul-palace-tutorial-v1');
  const shuffled = shuffleSeeded(fullBag, seed);

  const players: PlayerState[] = [
    {
      id: 'p-1',
      name: 'You',
      isAI: false,
      score: 0,
      patternLines: makeEmptyPatternLines(),
      wall: makeEmptyWall(),
      floor: [],
      hasFirstMarker: false,
    },
    {
      id: 'p-2',
      name: 'Beatriz',
      isAI: true,
      aiDifficulty: 'apprentice',
      score: 0,
      patternLines: makeEmptyPatternLines(),
      wall: makeEmptyWall(),
      floor: [],
      hasFirstMarker: false,
    },
  ];

  return {
    gameId: `tutorial-${Date.now().toString(36)}`,
    mode: 'solo',
    variant: 'standard',
    phase: 'drafting',
    round: 1,
    players,
    activePlayerIndex: 0,
    firstPlayerIndex: 0,
    factories: curatedFactories,
    center: [],
    centerHasFirstMarker: true,
    bag: shuffled.items,
    lid: [],
    rngState: shuffled.rngState,
    coachEnabled: true,
    privacyHandoff: false,
    awaitingHandoff: false,
    tutorialActive: true,
    tutorialStep: 0,
    pendingWallChoice: null,
    lastRoundRecap: null,
    finalBonuses: null,
    winnerIndices: [],
    lastAction: null,
    log: [
      {
        id: 'log-tut-0',
        round: 1,
        actorIndex: null,
        kind: 'tutorial',
        textEn: 'Welcome to the Royal Palace of Évora! Pick a tile color from any Factory Display to begin.',
        textPt: 'Bem-vindo ao Palácio Real de Évora! Escolha uma cor de azulejo em qualquer Fábrica para começar.',
      },
    ],
    actionCounter: 1,
  };
}

/** Finalize wall-tiling for all players once every completed line has been placed. */
function finishWallTilingPhase(
  state: GameState,
  players: PlayerState[],
  lid: TileColor[],
  summaries: RoundPlayerSummary[],
  log: ActionLogEntry[],
  counter: number
): GameState {
  let nextFirstPlayerIndex = state.firstPlayerIndex;

  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    const player = players[pIdx];
    const summary = summaries[pIdx];
    const penalty = calculateFloorPenalty(player.floor.length, state.variant);
    const floorItems = [...player.floor];
    const tookFirstMarker = floorItems.includes('first');

    if (tookFirstMarker) {
      nextFirstPlayerIndex = pIdx;
    }

    for (const item of floorItems) {
      if (item !== 'first') {
        lid.push(item);
      }
    }

    player.floor = [];
    player.hasFirstMarker = false;
    player.score = Math.max(0, player.score - penalty);

    summary.floorItems = floorItems;
    summary.floorPenalty = penalty;
    summary.endScore = player.score;
    summary.tookFirstMarker = tookFirstMarker;

    if (penalty > 0) {
      log = addLog(
        log,
        counter,
        state.round,
        pIdx,
        'penalty',
        `${player.name} lost ${penalty} pt${penalty === 1 ? '' : 's'} from broken Floor tiles.`,
        `${player.name} perdeu ${penalty} pt${penalty === 1 ? '' : 's'} no Chão.`
      );
    }
  }

  // The rulebook has no ending for walls where nobody can complete a row anymore, so the match ends there too
  const triggersGameEnd =
    players.some((p) => hasCompletedAnyRow(p.wall)) || !players.some((p) => canCompleteAnyRow(p.wall, state.variant));

  let finalBonuses: FinalBonusBreakdown[] | null = null;
  let winnerIndices: number[] = [];

  if (triggersGameEnd) {
    finalBonuses = players.map((p, idx) => calculateFinalBonuses(p, idx, state.variant));
    for (let i = 0; i < players.length; i++) {
      players[i].score = finalBonuses[i].totalScore;
      const b = finalBonuses[i];
      const bonusTotal = b.rowBonus + b.colBonus + b.colorBonus;
      if (bonusTotal > 0) {
        log = addLog(
          log,
          counter,
          state.round,
          i,
          'bonus',
          `${players[i].name} earned +${bonusTotal} end-game bonus pts (${b.completedRows} rows, ${b.completedCols} cols, ${b.completedColors.length} sets).`,
          `${players[i].name} ganhou +${bonusTotal} pts de bônus final (${b.completedRows} linhas, ${b.completedCols} colunas, ${b.completedColors.length} cores).`
        );
      }
    }
    winnerIndices = determineWinners(players);
  }

  const nextTutorialStep = state.tutorialActive ? Math.max(state.tutorialStep, 3) : state.tutorialStep;

  return {
    ...state,
    phase: 'round_recap',
    players,
    lid,
    firstPlayerIndex: nextFirstPlayerIndex,
    activePlayerIndex: nextFirstPlayerIndex,
    centerHasFirstMarker: true,
    pendingWallChoice: null,
    lastRoundRecap: {
      round: state.round,
      summaries,
      triggersGameEnd,
      nextFirstPlayerIndex,
    },
    finalBonuses,
    winnerIndices,
    tutorialStep: nextTutorialStep,
    log,
    actionCounter: counter,
  };
}

/** Process the wall-tiling queue; pauses with `wall_choice` if a human player in Variant mode has >1 legal column. */
function processWallQueue(
  state: GameState,
  players: PlayerState[],
  lid: TileColor[],
  queue: { playerIndex: number; row: number }[],
  summaries: RoundPlayerSummary[],
  log: ActionLogEntry[],
  counter: number
): GameState {
  const remaining = [...queue];

  while (remaining.length > 0) {
    const nextItem = remaining.shift()!;
    const { playerIndex, row } = nextItem;
    const player = players[playerIndex];
    const line = player.patternLines[row];

    if (!line.color || line.count < line.capacity) continue;

    const color = line.color;
    const legalCols = getLegalWallCols(player.wall, state.variant, row, color);

    if (legalCols.length === 0) {
      // Edge case in Variant Gray Wall: a higher row filled the last column for this color!
      // All tiles on this line overflow to Floor (or Lid if floor full).
      for (let i = 0; i < line.count; i++) {
        if (player.floor.length < MAX_FLOOR_SLOTS) player.floor.push(color);
        else lid.push(color);
      }
      line.color = null;
      line.count = 0;
      continue;
    }

    if (legalCols.length > 1 && !player.isAI) {
      // Pause for human player to choose which column on the Gray Wall
      return {
        ...state,
        phase: 'wall_choice',
        players,
        lid,
        activePlayerIndex: playerIndex,
        pendingWallChoice: {
          playerIndex,
          row,
          color,
          legalCols,
          remainingQueue: remaining,
          partialSummaries: summaries,
        },
        log,
        actionCounter: counter,
      };
    }

    // Standard mode (1 col) or AI choosing best scoring col in Variant mode
    let chosenCol = legalCols[0];
    if (legalCols.length > 1 && isCrystalVariant(state.variant)) {
      // Printed spaces are easy to waste, so weigh position as well as points
      chosenCol = chooseAIWallCol({ ...state, players }, playerIndex, row, color, legalCols, player.aiDifficulty ?? 'artisan');
    } else if (legalCols.length > 1) {
      let bestPts = -1;
      for (const col of legalCols) {
        const pts = scoreWallPlacement(player.wall, row, col, state.variant).points;
        if (pts > bestPts) {
          bestPts = pts;
          chosenCol = col;
        }
      }
    }

    // Place tile on Wall
    player.wall[row][chosenCol] = color;
    const scored = scoreWallPlacement(player.wall, row, chosenCol, state.variant);
    player.score += scored.points;

    // Discard remaining (capacity - 1) tiles to Lid
    for (let i = 0; i < line.count - 1; i++) {
      lid.push(color);
    }
    line.color = null;
    line.count = 0;

    const placement: WallTileScoring = {
      playerIndex,
      row,
      col: chosenCol,
      color,
      horizontalRun: scored.horizontalRun,
      verticalRun: scored.verticalRun,
      points: scored.points,
      ...(scored.doubled && { doubled: true }),
    };
    summaries[playerIndex].placements.push(placement);
    summaries[playerIndex].tilePoints += scored.points;

    log = addLog(
      log,
      counter,
      state.round,
      playerIndex,
      'wall',
      `${player.name} tiled ${COLOR_NAME_EN[color]} on Row ${row + 1} for +${scored.points} pt${scored.points === 1 ? '' : 's'}.`,
      `${player.name} colocou ${COLOR_NAME_PT[color]} na Linha ${row + 1} (+${scored.points} pt${scored.points === 1 ? '' : 's'}).`
    );
  }

  return finishWallTilingPhase(state, players, lid, summaries, log, counter);
}

function beginWallTiling(
  state: GameState,
  players: PlayerState[],
  lid: TileColor[],
  log: ActionLogEntry[],
  counter: number
): GameState {
  const summaries: RoundPlayerSummary[] = players.map((p, idx) => ({
    playerIndex: idx,
    startScore: p.score,
    placements: [],
    tilePoints: 0,
    floorItems: [],
    floorPenalty: 0,
    endScore: p.score,
    tookFirstMarker: false,
  }));

  const queue: { playerIndex: number; row: number }[] = [];
  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    for (let row = 0; row < WALL_SIZE; row++) {
      const line = players[pIdx].patternLines[row];
      if (line.color && line.count === line.capacity) {
        queue.push({ playerIndex: pIdx, row });
      }
    }
  }

  return processWallQueue(state, players, lid, queue, summaries, log, counter);
}

export function applyDraftMove(state: GameState, move: DraftMove): GameState {
  if (state.phase !== 'drafting') return state;

  const pIdx = state.activePlayerIndex;
  const players = clonePlayers(state.players);
  const player = players[pIdx];
  const factories = state.factories.map((f) => [...f]);
  const center = [...state.center];
  const lid = [...state.lid];
  let centerHasFirstMarker = state.centerHasFirstMarker;

  // Validate source & extract tiles
  let draftedCount = 0;
  const spilledToCenter: TileColor[] = [];
  let tookFirstMarker = false;

  if (move.source.kind === 'factory') {
    const f = factories[move.source.index];
    if (!f || f.length === 0) return state;
    const remaining: TileColor[] = [];
    for (const tile of f) {
      if (tile === move.color) draftedCount++;
      else remaining.push(tile);
    }
    if (draftedCount === 0) return state;
    factories[move.source.index] = [];
    for (const r of remaining) {
      center.push(r);
      spilledToCenter.push(r);
    }
  } else {
    const remaining: TileColor[] = [];
    for (const tile of center) {
      if (tile === move.color) draftedCount++;
      else remaining.push(tile);
    }
    if (draftedCount === 0) return state;
    center.length = 0;
    center.push(...remaining);

    if (centerHasFirstMarker) {
      centerHasFirstMarker = false;
      tookFirstMarker = true;
      player.hasFirstMarker = true;
      if (player.floor.length < MAX_FLOOR_SLOTS) {
        player.floor.push('first');
      } else {
        // Even if floor is full, taking first marker still grants First Player next round!
        // Official rule: replace nothing or track hasFirstMarker; we also note it on player.
      }
    }
  }

  // Validate and place drafted tiles
  if (move.target.kind === 'line') {
    const leg = checkPatternLineLegality(player, state.variant, move.target.row, move.color);
    if (!leg.legal) return state;

    const line = player.patternLines[move.target.row];
    const spaceLeft = line.capacity - line.count;
    const toPlace = Math.min(draftedCount, spaceLeft);
    const overflow = draftedCount - toPlace;

    line.color = move.color;
    line.count += toPlace;

    for (let i = 0; i < overflow; i++) {
      if (player.floor.length < MAX_FLOOR_SLOTS) player.floor.push(move.color);
      else lid.push(move.color);
    }
  } else {
    for (let i = 0; i < draftedCount; i++) {
      if (player.floor.length < MAX_FLOOR_SLOTS) player.floor.push(move.color);
      else lid.push(move.color);
    }
  }

  const nextCounter = state.actionCounter + 1;
  const srcEn = move.source.kind === 'factory' ? `Factory ${move.source.index + 1}` : 'the Center';
  const srcPt = move.source.kind === 'factory' ? `Fábrica ${move.source.index + 1}` : 'Centro';
  const dstEn = move.target.kind === 'line' ? `Row ${move.target.row + 1}` : 'the Floor';
  const dstPt = move.target.kind === 'line' ? `Linha ${move.target.row + 1}` : 'o Chão';
  const firstNoteEn = tookFirstMarker ? ' (+1st Marker)' : '';
  const firstNotePt = tookFirstMarker ? ' (+Marcador 1º)' : '';

  const log = addLog(
    state.log,
    nextCounter,
    state.round,
    pIdx,
    'draft',
    `${player.name} took ${draftedCount} ${COLOR_NAME_EN[move.color]} from ${srcEn} → ${dstEn}${firstNoteEn}.`,
    `${player.name} pegou ${draftedCount} ${COLOR_NAME_PT[move.color]} de ${srcPt} → ${dstPt}${firstNotePt}.`
  );

  // Advance tutorial milestones when Player 1 acts
  let tutorialStep = state.tutorialStep;
  if (state.tutorialActive && pIdx === 0) {
    if (tutorialStep === 0 && move.source.kind === 'factory') tutorialStep = 1;
    else if (tutorialStep === 1 && move.source.kind === 'center') tutorialStep = 2;
    else if (tutorialStep === 1 && center.length > 0) tutorialStep = 1;
  }

  const nextBase: GameState = {
    ...state,
    players,
    factories,
    center,
    centerHasFirstMarker,
    lid,
    tutorialStep,
    lastAction: {
      id: nextCounter,
      actorIndex: pIdx,
      source: move.source,
      color: move.color,
      count: draftedCount,
      target: move.target,
      spilledToCenter,
      tookFirstMarker,
    },
    log,
    actionCounter: nextCounter,
  };

  if (isDraftingPhaseComplete(nextBase)) {
    return beginWallTiling(nextBase, players, lid, log, nextCounter);
  }

  const nextPlayerIndex = (pIdx + 1) % players.length;
  const awaitingHandoff =
    state.mode === 'pass_and_play' && state.privacyHandoff && !players[nextPlayerIndex].isAI;

  return {
    ...nextBase,
    activePlayerIndex: nextPlayerIndex,
    awaitingHandoff,
  };
}

/** Resolve a pending column pick on the Gray Variant Wall. */
export function applyWallColumnChoice(state: GameState, col: number): GameState {
  if (state.phase !== 'wall_choice' || !state.pendingWallChoice) return state;
  const pending = state.pendingWallChoice;
  if (!pending.legalCols.includes(col)) return state;

  const players = clonePlayers(state.players);
  const lid = [...state.lid];
  const summaries = pending.partialSummaries.map((s) => ({
    ...s,
    placements: [...s.placements],
    floorItems: [...s.floorItems],
  }));

  const player = players[pending.playerIndex];
  const line = player.patternLines[pending.row];
  player.wall[pending.row][col] = pending.color;
  const scored = scoreWallPlacement(player.wall, pending.row, col, state.variant);
  player.score += scored.points;

  for (let i = 0; i < line.count - 1; i++) {
    lid.push(pending.color);
  }
  line.color = null;
  line.count = 0;

  summaries[pending.playerIndex].placements.push({
    playerIndex: pending.playerIndex,
    row: pending.row,
    col,
    color: pending.color,
    horizontalRun: scored.horizontalRun,
    verticalRun: scored.verticalRun,
    points: scored.points,
    ...(scored.doubled && { doubled: true }),
  });
  summaries[pending.playerIndex].tilePoints += scored.points;

  const nextCounter = state.actionCounter + 1;
  const log = addLog(
    state.log,
    nextCounter,
    state.round,
    pending.playerIndex,
    'wall',
    `${player.name} placed ${COLOR_NAME_EN[pending.color]} at Row ${pending.row + 1}, Col ${col + 1} for +${scored.points} pt${scored.points === 1 ? '' : 's'}.`,
    `${player.name} colocou ${COLOR_NAME_PT[pending.color]} na Linha ${pending.row + 1}, Col ${col + 1} (+${scored.points} pt${scored.points === 1 ? '' : 's'}).`
  );

  return processWallQueue(state, players, lid, pending.remainingQueue, summaries, log, nextCounter);
}

/** Dismiss Round Recap: either conclude the match (game_over) or deal the next round's factories. */
export function continueFromRoundRecap(state: GameState): GameState {
  if (state.phase !== 'round_recap' || !state.lastRoundRecap) return state;

  if (state.lastRoundRecap.triggersGameEnd) {
    return {
      ...state,
      phase: 'game_over',
      tutorialActive: false,
    };
  }

  const nextRound = state.round + 1;
  const factoryCount = FACTORY_COUNT_BY_PLAYERS[state.players.length as 2 | 3 | 4];
  const { factories, bag, lid, rngState } = refillFactories(factoryCount, state.bag, state.lid, state.rngState);

  // Edge case: if literally 0 tiles remain in both bag and lid, end game gracefully
  if (factories.every((f) => f.length === 0)) {
    const players = clonePlayers(state.players);
    const finalBonuses = players.map((p, idx) => calculateFinalBonuses(p, idx, state.variant));
    for (let i = 0; i < players.length; i++) players[i].score = finalBonuses[i].totalScore;
    return {
      ...state,
      phase: 'game_over',
      players,
      finalBonuses,
      winnerIndices: determineWinners(players),
      tutorialActive: false,
    };
  }

  const firstIdx = state.lastRoundRecap.nextFirstPlayerIndex;
  const nextCounter = state.actionCounter + 1;
  const log = addLog(
    state.log,
    nextCounter,
    nextRound,
    null,
    'round',
    `Round ${nextRound} begins! ${state.players[firstIdx].name} goes first.`,
    `Rodada ${nextRound}! ${state.players[firstIdx].name} começa.`
  );

  return {
    ...state,
    phase: 'drafting',
    round: nextRound,
    activePlayerIndex: firstIdx,
    firstPlayerIndex: firstIdx,
    factories,
    center: [],
    centerHasFirstMarker: true,
    bag,
    lid,
    rngState,
    lastRoundRecap: null,
    lastAction: null,
    awaitingHandoff: state.mode === 'pass_and_play' && state.privacyHandoff && !state.players[firstIdx].isAI,
    tutorialActive: false, // Tutorial smoothly hands over to full play after Round 1 recap!
    log,
    actionCounter: nextCounter,
  };
}

export function dismissHandoff(state: GameState): GameState {
  return state.awaitingHandoff ? { ...state, awaitingHandoff: false } : state;
}

export function toggleCoachHints(state: GameState): GameState {
  return { ...state, coachEnabled: !state.coachEnabled };
}
