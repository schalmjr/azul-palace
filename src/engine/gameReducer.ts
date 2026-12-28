import type {
  ActionLogEntry,
  DoubleChoiceOption,
  DraftMove,
  FinalBonusBreakdown,
  FloorItem,
  GameState,
  NewGameOptions,
  PatternLine,
  PendingFactorySplit,
  PlayerCount,
  PlayerState,
  RoundPlayerSummary,
  SpecialFactory,
  Tile,
  TileColor,
  WallTileScoring,
} from '../types/game';
import {
  createFullBag,
  FACTORY_COUNT_BY_PLAYERS,
  FACTORY_SIZE,
  hashStringToSeed,
  MAX_FLOOR_SLOTS,
  normalizeExpansions,
  shuffleSeeded,
  SPECIAL_FACTORY_DECK,
  TILE_COLORS,
  WALL_SIZE,
} from './constants';
import { chooseAIDoubleChoice, chooseAIFactorySplit, chooseAIWallCol } from './ai';
import {
  calculateFinalBonuses,
  calculateFloorPenalty,
  canCompleteAnyRow,
  checkPatternLineLegality,
  determineWinners,
  getDistinctTiles,
  getDoubleMarkerColor,
  getLegalWallCols,
  hasCompletedAnyRow,
  isDraftingPhaseComplete,
  scoreWallPlacement,
} from './rules';

const COLOR_NAME_EN: Record<Tile, string> = {
  blue: 'Cobalt',
  yellow: 'Gold',
  red: 'Crimson',
  black: 'Obsidian',
  teal: 'Turquoise',
  joker: 'Joker',
};

const COLOR_NAME_PT: Record<Tile, string> = {
  blue: 'Cobalto',
  yellow: 'Ouro',
  red: 'Carmesim',
  black: 'Obsidiana',
  teal: 'Turquesa',
  joker: 'Coringa',
};

function makeEmptyPatternLines(): PatternLine[] {
  return Array.from({ length: WALL_SIZE }, (_, i) => ({
    capacity: i + 1,
    color: null,
    count: 0,
  }));
}

function makeEmptyWall(): (Tile | null)[][] {
  return Array.from({ length: WALL_SIZE }, () => Array<Tile | null>(WALL_SIZE).fill(null));
}

function clonePlayers(players: PlayerState[]): PlayerState[] {
  return players.map((p) => ({
    ...p,
    patternLines: p.patternLines.map((l) => ({ ...l })),
    wall: p.wall.map((r) => [...r]),
    floor: [...p.floor],
  }));
}

function pushToFloor(player: PlayerState, item: FloorItem, lid: Tile[]): void {
  if (player.floorShield === 'ready') {
    player.floorShield = item;
    return;
  }
  if (player.floor.length < MAX_FLOOR_SLOTS) {
    player.floor.push(item);
  } else if (item !== 'first') {
    lid.push(item);
  }
}

function drawOneTile(
  bag: Tile[],
  lid: Tile[],
  rngState: number
): { tile: Tile | null; bag: Tile[]; lid: Tile[]; rngState: number } {
  if (bag.length === 0) {
    if (lid.length === 0) return { tile: null, bag, lid, rngState };
    const reshuffled = shuffleSeeded(lid, rngState);
    bag = reshuffled.items;
    rngState = reshuffled.rngState;
    lid = [];
  }
  return { tile: bag.pop() ?? null, bag, lid, rngState };
}

function refillFactories(
  factoryCount: number,
  bagIn: Tile[],
  lidIn: Tile[],
  rngStateIn: number
): { factories: Tile[][]; bag: Tile[]; lid: Tile[]; rngState: number } {
  let bag = [...bagIn];
  let lid = [...lidIn];
  let rngState = rngStateIn;
  const factories: Tile[][] = [];

  for (let f = 0; f < factoryCount; f++) {
    const display: Tile[] = [];
    for (let t = 0; t < FACTORY_SIZE; t++) {
      const drawn = drawOneTile(bag, lid, rngState);
      bag = drawn.bag;
      lid = drawn.lid;
      rngState = drawn.rngState;
      if (!drawn.tile) break;
      display.push(drawn.tile);
    }
    factories.push(display);
  }

  return { factories, bag, lid, rngState };
}

/**
 * Fill factories for a round and, when Special Factories is enabled, deterministically flip
 * `playerCount` coasters face-up from the 9-coaster deck and execute setup powers (SF 1 & SF 2).
 */
function setupRoundFactories(
  factoryCount: number,
  playerCount: PlayerCount,
  round: number,
  bagIn: Tile[],
  lidIn: Tile[],
  rngStateIn: number,
  specialFactoriesEnabled: boolean
): {
  factories: Tile[][];
  factorySpecials?: (SpecialFactory | null)[];
  bag: Tile[];
  lid: Tile[];
  rngState: number;
} {
  let { factories, bag, lid, rngState } = refillFactories(factoryCount, bagIn, lidIn, rngStateIn);
  if (!specialFactoriesEnabled) {
    return { factories, bag, lid, rngState };
  }

  if (factories.every((f) => f.length === 0)) {
    return { factories, factorySpecials: factories.map(() => null), bag, lid, rngState };
  }

  // Derive special-coaster shuffle deterministically from (rngState, round) without mutating rngState,
  // preserving DEAL_ADVANCE verification on Round 1.
  const sfSeed = hashStringToSeed(`sf-${rngState}-${round}`);
  const deckShuffle = shuffleSeeded(SPECIAL_FACTORY_DECK, sfSeed);
  const indexShuffle = shuffleSeeded(
    Array.from({ length: factoryCount }, (_, i) => i),
    deckShuffle.rngState
  );
  const activeIndices = new Set(indexShuffle.items.slice(0, playerCount));
  const factorySpecials: (SpecialFactory | null)[] = Array.from({ length: factoryCount }, (_, i) =>
    activeIndices.has(i) ? { ...deckShuffle.items[i] } : null
  );

  // SF 1 (+1 Tile): draw 1 extra tile from bag/lid onto this factory
  for (let i = 0; i < factoryCount; i++) {
    if (factorySpecials[i]?.kind === 'extra_tile') {
      const drawn = drawOneTile(bag, lid, rngState);
      bag = drawn.bag;
      lid = drawn.lid;
      rngState = drawn.rngState;
      if (drawn.tile) factories[i].push(drawn.tile);
    }
  }

  // SF 2 (Color Magnet): pull 1 tile of spec.color from each direct neighbor (left & right)
  for (let i = 0; i < factoryCount; i++) {
    const spec = factorySpecials[i];
    if (spec?.kind !== 'magnet') continue;
    const leftIdx = (i - 1 + factoryCount) % factoryCount;
    const rightIdx = (i + 1) % factoryCount;
    for (const neighborIdx of [leftIdx, rightIdx]) {
      const pos = factories[neighborIdx].indexOf(spec.color);
      if (pos >= 0) {
        const [pulled] = factories[neighborIdx].splice(pos, 1);
        factories[i].push(pulled);
      }
    }
  }

  return { factories, factorySpecials, bag, lid, rngState };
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

export const FUN_BOT_NAMES: readonly string[] = [
  'Sir Grout',
  'Tile Rex',
  'Lady Lapis',
  'Kiln Bill',
  'Mosaic Mia',
  'Dom Azulejo',
  'Tess Era',
  'Tile Ninja',
  'Baron Blue',
  'Grout Scout',
  'Ouro Otto',
  'Glaze Grace',
  'Duke Cobalt',
  'Shard Bard',
  'Zé Ladrilho',
  'Tile Wizard',
  'Count Kiln',
  'Trowel Owl',
  'Clay May',
  'Pixel Pedro',
];

export function pickBotNames(count: number, seed: number, takenNames: readonly string[] = []): string[] {
  const taken = new Set(takenNames.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const available = FUN_BOT_NAMES.filter((name) => !taken.has(name.toLowerCase()));
  const pool = available.length >= count ? available : FUN_BOT_NAMES;
  const nameSeed = hashStringToSeed(`bot-names-${seed}`);
  return shuffleSeeded(pool, nameSeed).items.slice(0, count);
}

export function createNewGame(options: NewGameOptions): GameState {
  const seed = options.seed ?? hashStringToSeed(`${Date.now()}-${Math.random()}`);
  const expansions = normalizeExpansions(options.expansions);
  const shuffled = shuffleSeeded(
    createFullBag(options.playerCount, Boolean(expansions?.jokerTiles)),
    seed
  );
  const factoryCount = FACTORY_COUNT_BY_PLAYERS[options.playerCount];
  const { factories, factorySpecials, bag, lid, rngState } = setupRoundFactories(
    factoryCount,
    options.playerCount,
    1,
    shuffled.items,
    [],
    shuffled.rngState,
    Boolean(expansions?.specialFactories)
  );

  const aiNames = pickBotNames(options.playerCount - 1, seed, options.playerNames ?? []);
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
    ...(expansions && { expansions }),
    phase: 'drafting',
    round: 1,
    players,
    activePlayerIndex: 0,
    firstPlayerIndex: 0,
    factories,
    ...(factorySpecials && { factorySpecials }),
    ...(expansions?.doubleScoreMarkers && { doubleMarkers: [...TILE_COLORS] }),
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
  const curatedFactories: Tile[][] = [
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
  const [tutorialBotName] = pickBotNames(1, hashStringToSeed(`tutorial-${Date.now()}-${Math.random()}`));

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
      name: tutorialBotName,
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

function countFreeJokers(bag: readonly Tile[], lid: readonly Tile[], players: readonly PlayerState[]): number {
  let count = 0;
  for (const t of bag) if (t === 'joker') count++;
  for (const t of lid) if (t === 'joker') count++;
  for (const p of players) {
    for (const l of p.patternLines) {
      count += l.jokerCount ?? (l.color === 'joker' ? l.count : 0);
    }
  }
  return count;
}

/** Place a completed pattern line's rightmost tile onto the wall, updating score, lid, summary, and doubleMarkers. */
function executeWallPlacement(
  state: GameState,
  player: PlayerState,
  playerIndex: number,
  row: number,
  col: number,
  lid: Tile[],
  summaries: RoundPlayerSummary[],
  doubleMarkers: TileColor[] | undefined,
  useDoubleMarker: boolean,
  log: ActionLogEntry[],
  counter: number,
  explicitColInLog: boolean
): { log: ActionLogEntry[] } {
  const line = player.patternLines[row];
  const lineColor = line.color!;
  const jokers = line.jokerCount ?? (lineColor === 'joker' ? line.count : 0);
  const regulars = line.count - jokers;
  const placedTile: Tile = jokers > 0 ? 'joker' : lineColor;

  player.wall[row][col] = placedTile;
  const scored = scoreWallPlacement(player.wall, row, col, state.variant);

  let points = scored.points;
  let doubled = scored.doubled;
  let claimedMarker: TileColor | undefined;

  if (useDoubleMarker && !player.usedDoubleMarker && doubleMarkers) {
    const markerColor = getDoubleMarkerColor(state.variant, row, col, lineColor);
    const markerIdx = markerColor ? doubleMarkers.indexOf(markerColor) : -1;
    if (markerColor && markerIdx >= 0) {
      doubleMarkers.splice(markerIdx, 1);
      player.usedDoubleMarker = true;
      points *= 2;
      doubled = true;
      claimedMarker = markerColor;
    }
  }

  player.score += points;

  // Discard remaining (capacity - 1) tiles to Lid: 1 joker went to wall if jokers > 0, else 1 regular tile
  if (jokers > 0) {
    for (let i = 0; i < jokers - 1; i++) lid.push('joker');
    if (lineColor !== 'joker') {
      for (let i = 0; i < regulars; i++) lid.push(lineColor);
    }
  } else {
    for (let i = 0; i < line.count - 1; i++) lid.push(lineColor);
  }
  line.color = null;
  line.count = 0;
  delete line.jokerCount;

  const placement: WallTileScoring = {
    playerIndex,
    row,
    col,
    color: placedTile,
    horizontalRun: scored.horizontalRun,
    verticalRun: scored.verticalRun,
    points,
    ...(doubled && { doubled: true }),
    ...(claimedMarker && { doubleMarkerColor: claimedMarker }),
  };
  summaries[playerIndex].placements.push(placement);
  summaries[playerIndex].tilePoints += points;

  const x2NoteEn = claimedMarker ? ` [×2 ${COLOR_NAME_EN[claimedMarker]}]` : '';
  const x2NotePt = claimedMarker ? ` [×2 ${COLOR_NAME_PT[claimedMarker]}]` : '';
  const locEn = explicitColInLog ? `at Row ${row + 1}, Col ${col + 1}` : `on Row ${row + 1}`;
  const locPt = explicitColInLog ? `na Linha ${row + 1}, Col ${col + 1}` : `na Linha ${row + 1}`;
  const verbEn = explicitColInLog ? 'placed' : 'tiled';

  const nextLog = addLog(
    log,
    counter,
    state.round,
    playerIndex,
    'wall',
    `${player.name} ${verbEn} ${COLOR_NAME_EN[placedTile]} ${locEn} for +${points} pt${points === 1 ? '' : 's'}${x2NoteEn}.`,
    `${player.name} colocou ${COLOR_NAME_PT[placedTile]} ${locPt} (+${points} pt${points === 1 ? '' : 's'})${x2NotePt}.`
  );
  return { log: nextLog };
}

/** Finalize wall-tiling for all players once every completed line has been placed. */
function finishWallTilingPhase(
  state: GameState,
  players: PlayerState[],
  lid: Tile[],
  summaries: RoundPlayerSummary[],
  log: ActionLogEntry[],
  counter: number,
  doubleMarkers?: TileColor[]
): GameState {
  let nextFirstPlayerIndex = state.firstPlayerIndex;

  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    const player = players[pIdx];
    const summary = summaries[pIdx];
    const penalty = calculateFloorPenalty(player.floor.length, state.variant);
    const floorItems = [...player.floor];
    // Not read from the Floor: a full Floor has no space for the marker, but its taker still goes first
    const tookFirstMarker = player.hasFirstMarker;

    if (tookFirstMarker) {
      nextFirstPlayerIndex = pIdx;
    }

    for (const item of floorItems) {
      if (item !== 'first') {
        lid.push(item);
      }
    }

    if (player.floorShield !== undefined) {
      if (player.floorShield !== 'ready') {
        summary.floorShieldItem = player.floorShield;
        if (player.floorShield !== 'first') {
          lid.push(player.floorShield);
        }
      }
      delete player.floorShield;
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

  const freeJokers = state.expansions?.jokerTiles ? countFreeJokers(state.bag, lid, players) : 0;
  // The rulebook has no ending for walls where nobody can complete a row anymore, so the match ends there too
  const triggersGameEnd =
    players.some((p) => hasCompletedAnyRow(p.wall)) ||
    !players.some((p) => canCompleteAnyRow(p.wall, state.variant, freeJokers));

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
  const nextState: GameState = {
    ...state,
    phase: 'round_recap',
    players,
    lid,
    ...(doubleMarkers !== undefined && { doubleMarkers }),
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
  delete nextState.pendingDoubleChoice;
  delete nextState.pendingFactorySplit;
  return nextState;
}

/** Collect eligible Double-Score Marker options for a player's upcoming single-column lines. */
function scanDoubleOptionsForHuman(
  state: GameState,
  player: PlayerState,
  playerIndex: number,
  queue: readonly { playerIndex: number; row: number }[],
  doubleMarkers: readonly TileColor[]
): DoubleChoiceOption[] {
  const simWall = player.wall.map((r) => [...r]);
  const options: DoubleChoiceOption[] = [];

  for (const item of queue) {
    if (item.playerIndex !== playerIndex) break;
    const line = player.patternLines[item.row];
    if (!line.color || line.count < line.capacity) continue;
    const isJoker = (line.jokerCount ?? 0) > 0 || line.color === 'joker';
    const cols = getLegalWallCols(simWall, state.variant, item.row, line.color, isJoker);
    if (cols.length === 0) continue;
    if (cols.length > 1) break; // Stop before any interactive wall_choice!

    const col = cols[0];
    const placedTile: Tile = isJoker ? 'joker' : line.color;
    simWall[item.row][col] = placedTile;
    const scored = scoreWallPlacement(simWall, item.row, col, state.variant);
    const markerColor = getDoubleMarkerColor(state.variant, item.row, col, line.color);
    if (markerColor && doubleMarkers.includes(markerColor)) {
      options.push({
        row: item.row,
        col,
        color: placedTile,
        markerColor,
        basePoints: scored.points,
        doubledPoints: scored.points * 2,
      });
    }
  }
  return options;
}

/** Pre-simulate an AI player's remaining completed lines to pick its Double-Score Marker row (if any). */
function decideAIDoubleRow(
  state: GameState,
  players: PlayerState[],
  playerIndex: number,
  queue: readonly { playerIndex: number; row: number }[],
  doubleMarkers: readonly TileColor[]
): number | null {
  const player = players[playerIndex];
  const simWall = player.wall.map((r) => [...r]);
  const options: DoubleChoiceOption[] = [];

  for (const item of queue) {
    if (item.playerIndex !== playerIndex) break;
    const line = player.patternLines[item.row];
    if (!line.color || line.count < line.capacity) continue;
    const isJoker = (line.jokerCount ?? 0) > 0 || line.color === 'joker';
    const cols = getLegalWallCols(simWall, state.variant, item.row, line.color, isJoker);
    if (cols.length === 0) continue;
    const col =
      cols.length > 1
        ? chooseAIWallCol(
            { ...state, players: players.map((p, idx) => (idx === playerIndex ? { ...p, wall: simWall } : p)) },
            playerIndex,
            item.row,
            line.color,
            cols,
            player.aiDifficulty ?? 'artisan',
            isJoker
          )
        : cols[0];
    const placedTile: Tile = isJoker ? 'joker' : line.color;
    simWall[item.row][col] = placedTile;
    const scored = scoreWallPlacement(simWall, item.row, col, state.variant);
    const markerColor = getDoubleMarkerColor(state.variant, item.row, col, line.color);
    if (markerColor && doubleMarkers.includes(markerColor)) {
      options.push({
        row: item.row,
        col,
        color: placedTile,
        markerColor,
        basePoints: scored.points,
        doubledPoints: scored.points * 2,
      });
    }
  }
  if (options.length === 0) return null;

  const isEndingRound =
    hasCompletedAnyRow(simWall) ||
    players.some((p, idx) => {
      if (idx === playerIndex) return false;
      if (hasCompletedAnyRow(p.wall)) return true;
      return p.wall.some(
        (wallRow, r) =>
          wallRow.filter((c) => c !== null).length === WALL_SIZE - 1 &&
          p.patternLines[r].count === p.patternLines[r].capacity
      );
    });

  return chooseAIDoubleChoice({ ...state, players, doubleMarkers: [...doubleMarkers] }, playerIndex, options, isEndingRound);
}

/** Process the wall-tiling queue; pauses with `double_choice` or `wall_choice` when a human must decide. */
function processWallQueue(
  state: GameState,
  players: PlayerState[],
  lid: Tile[],
  queue: { playerIndex: number; row: number }[],
  summaries: RoundPlayerSummary[],
  log: ActionLogEntry[],
  counter: number,
  doubleMarkers?: TileColor[],
  forcedDouble?: { playerIndex: number; row: number | null }
): GameState {
  const remaining = [...queue];
  let activeForced = forcedDouble;
  const aiDoubleDecided = new Map<number, number | null>();

  while (remaining.length > 0) {
    const peek = remaining[0];
    const playerIndex = peek.playerIndex;
    const player = players[playerIndex];

    if (activeForced && activeForced.playerIndex !== playerIndex) {
      activeForced = undefined;
    }

    // Check Double-Score Marker prompt for a human's contiguous single-column rows
    if (
      doubleMarkers &&
      doubleMarkers.length > 0 &&
      !player.usedDoubleMarker &&
      !player.isAI &&
      activeForced?.playerIndex !== playerIndex
    ) {
      const firstLine = player.patternLines[peek.row];
      if (firstLine.color && firstLine.count === firstLine.capacity) {
        const firstIsJoker = (firstLine.jokerCount ?? 0) > 0 || firstLine.color === 'joker';
        const firstCols = getLegalWallCols(player.wall, state.variant, peek.row, firstLine.color, firstIsJoker);
        if (firstCols.length === 1) {
          const options = scanDoubleOptionsForHuman(state, player, playerIndex, remaining, doubleMarkers);
          if (options.length > 0) {
            const nextState: GameState = {
              ...state,
              phase: 'double_choice',
              players,
              lid,
              doubleMarkers,
              activePlayerIndex: playerIndex,
              pendingWallChoice: null,
              pendingDoubleChoice: {
                playerIndex,
                options,
                remainingQueue: remaining,
                partialSummaries: summaries,
              },
              log,
              actionCounter: counter,
            };
            delete nextState.pendingFactorySplit;
            return nextState;
          }
        }
      }
    }

    // Pre-decide Double-Score Marker for AI player once when their turn in the queue begins
    if (
      doubleMarkers &&
      doubleMarkers.length > 0 &&
      player.isAI &&
      !player.usedDoubleMarker &&
      !aiDoubleDecided.has(playerIndex)
    ) {
      aiDoubleDecided.set(playerIndex, decideAIDoubleRow(state, players, playerIndex, remaining, doubleMarkers));
    }

    const nextItem = remaining.shift()!;
    const { row } = nextItem;
    const line = player.patternLines[row];

    if (!line.color || line.count < line.capacity) continue;

    const color = line.color;
    const jokers = line.jokerCount ?? (color === 'joker' ? line.count : 0);
    const isJoker = jokers > 0;
    const legalCols = getLegalWallCols(player.wall, state.variant, row, color, isJoker);

    if (legalCols.length === 0) {
      // Edge case in Variant/Crystal: a higher row filled the last column for this color!
      // All tiles on this line overflow to Floor (or Shield / Lid).
      const regulars = line.count - jokers;
      if (color !== 'joker') {
        for (let i = 0; i < regulars; i++) pushToFloor(player, color, lid);
      }
      for (let i = 0; i < jokers; i++) pushToFloor(player, 'joker', lid);
      log = addLog(
        log,
        counter,
        state.round,
        playerIndex,
        'penalty',
        `${player.name} had no legal wall space left for ${COLOR_NAME_EN[color]} on Row ${row + 1}, so its tiles fell to the Floor.`,
        `${player.name} não tinha mais espaço na parede para ${COLOR_NAME_PT[color]} na Linha ${row + 1}, e os azulejos caíram no Chão.`
      );
      line.color = null;
      line.count = 0;
      delete line.jokerCount;
      continue;
    }

    if (legalCols.length > 1 && !player.isAI) {
      // Pause for human player to choose which column on the Wall
      const fixedMarker =
        color !== 'joker' &&
        !player.usedDoubleMarker &&
        doubleMarkers?.includes(color)
          ? color
          : undefined;
      const nextState: GameState = {
        ...state,
        phase: 'wall_choice',
        players,
        lid,
        ...(doubleMarkers !== undefined && { doubleMarkers }),
        activePlayerIndex: playerIndex,
        pendingWallChoice: {
          playerIndex,
          row,
          color,
          ...(fixedMarker && { doubleMarkerColor: fixedMarker }),
          legalCols,
          remainingQueue: remaining,
          partialSummaries: summaries,
        },
        log,
        actionCounter: counter,
      };
      delete nextState.pendingDoubleChoice;
      delete nextState.pendingFactorySplit;
      return nextState;
    }

    const chosenCol =
      legalCols.length > 1
        ? chooseAIWallCol(
            { ...state, players },
            playerIndex,
            row,
            color,
            legalCols,
            player.aiDifficulty ?? 'artisan',
            isJoker
          )
        : legalCols[0];

    const useDouble = player.isAI
      ? aiDoubleDecided.get(playerIndex) === row
      : activeForced?.playerIndex === playerIndex && activeForced.row === row;

    const placedRes = executeWallPlacement(
      state,
      player,
      playerIndex,
      row,
      chosenCol,
      lid,
      summaries,
      doubleMarkers,
      useDouble,
      log,
      counter,
      false
    );
    log = placedRes.log;
  }

  return finishWallTilingPhase(state, players, lid, summaries, log, counter, doubleMarkers);
}

function beginWallTiling(
  state: GameState,
  players: PlayerState[],
  lid: Tile[],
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
  // With Double-Score Markers, wall-tiling proceeds clockwise from the round's First Player
  // so contested ×2 markers go to whoever acts earlier.
  const startIdx = state.expansions?.doubleScoreMarkers ? state.firstPlayerIndex : 0;
  for (let offset = 0; offset < players.length; offset++) {
    const pIdx = (startIdx + offset) % players.length;
    for (let row = 0; row < WALL_SIZE; row++) {
      const line = players[pIdx].patternLines[row];
      if (line.color && line.count === line.capacity) {
        queue.push({ playerIndex: pIdx, row });
      }
    }
  }

  const doubleMarkers = state.doubleMarkers ? [...state.doubleMarkers] : undefined;
  return processWallQueue(state, players, lid, queue, summaries, log, counter, doubleMarkers);
}

/** The table right after a draft, before turns pass or walls are tiled. Null when the move is not legal. */
export function placeDraft(state: GameState, move: DraftMove): GameState | null {
  if (state.phase !== 'drafting') return null;
  if (move.color === 'joker' && move.withJokers) return null;

  const pIdx = state.activePlayerIndex;
  const players = clonePlayers(state.players);
  const player = players[pIdx];
  const factories = state.factories.map((f) => [...f]);
  const factorySpecials = state.factorySpecials
    ? state.factorySpecials.map((s) => (s ? { ...s } : null))
    : undefined;
  const center = [...state.center];
  const lid = [...state.lid];
  let centerHasFirstMarker = state.centerHasFirstMarker;

  const isJokerOnly = move.color === 'joker';
  const useCombo = !isJokerOnly && Boolean(move.withJokers);

  // Validate source & extract tiles
  let regCount = 0;
  let jokerCount = 0;
  const spilledToCenter: Tile[] = [];
  let tookFirstMarker = false;
  let splitPending: PendingFactorySplit | undefined;

  if (move.source.kind === 'factory') {
    const f = factories[move.source.index];
    if (!f || f.length === 0) return null;
    const remaining: Tile[] = [];
    for (const tile of f) {
      if (isJokerOnly && tile === 'joker') {
        jokerCount++;
      } else if (!isJokerOnly && tile === move.color) {
        regCount++;
      } else if (useCombo && tile === 'joker') {
        jokerCount++;
      } else {
        remaining.push(tile);
      }
    }
    if (isJokerOnly && jokerCount === 0) return null;
    if (!isJokerOnly && regCount === 0) return null;
    if (useCombo && jokerCount === 0) return null;

    const special = factorySpecials?.[move.source.index] ?? null;
    if (special?.kind === 'keep') {
      factories[move.source.index] = remaining;
    } else if (special?.kind === 'split') {
      factories[move.source.index] = [];
      if (remaining.length > 0) {
        const n = factories.length;
        splitPending = {
          playerIndex: pIdx,
          factoryIndex: move.source.index,
          leftIndex: (move.source.index - 1 + n) % n,
          rightIndex: (move.source.index + 1) % n,
          remaining,
        };
      }
    } else {
      factories[move.source.index] = [];
      for (const r of remaining) {
        center.push(r);
        spilledToCenter.push(r);
      }
      if (special?.kind === 'floor_shield') {
        factorySpecials![move.source.index] = null;
        player.floorShield = 'ready';
      }
    }
  } else {
    const remaining: Tile[] = [];
    for (const tile of center) {
      if (isJokerOnly && tile === 'joker') {
        jokerCount++;
      } else if (!isJokerOnly && tile === move.color) {
        regCount++;
      } else if (useCombo && tile === 'joker') {
        jokerCount++;
      } else {
        remaining.push(tile);
      }
    }
    if (isJokerOnly && jokerCount === 0) return null;
    if (!isJokerOnly && regCount === 0) return null;
    if (useCombo && jokerCount === 0) return null;

    center.length = 0;
    center.push(...remaining);

    if (centerHasFirstMarker) {
      centerHasFirstMarker = false;
      tookFirstMarker = true;
      player.hasFirstMarker = true;
      pushToFloor(player, 'first', lid);
    }
  }

  const draftedCount = regCount + jokerCount;

  // Validate and place drafted tiles
  if (move.target.kind === 'line') {
    const leg = checkPatternLineLegality(player, state.variant, move.target.row, move.color, useCombo);
    if (!leg.legal) return null;

    const line = player.patternLines[move.target.row];
    const spaceLeft = line.capacity - line.count;
    // Place Jokers first (rightmost) so regular tiles overflow before Jokers
    const placedJokers = Math.min(jokerCount, spaceLeft);
    const placedRegular = Math.min(regCount, spaceLeft - placedJokers);
    const overflowRegular = regCount - placedRegular;
    const overflowJokers = jokerCount - placedJokers;

    if (placedRegular > 0) {
      line.color = move.color;
    } else if (!line.color) {
      line.color = 'joker';
    }
    line.count += placedJokers + placedRegular;
    const nextJokers = (line.jokerCount ?? 0) + placedJokers;
    if (nextJokers > 0) line.jokerCount = nextJokers;

    for (let i = 0; i < overflowRegular; i++) pushToFloor(player, move.color, lid);
    for (let i = 0; i < overflowJokers; i++) pushToFloor(player, 'joker', lid);
  } else {
    for (let i = 0; i < regCount; i++) pushToFloor(player, move.color, lid);
    for (let i = 0; i < jokerCount; i++) pushToFloor(player, 'joker', lid);
  }

  const nextCounter = state.actionCounter + 1;
  const srcEn = move.source.kind === 'factory' ? `Factory ${move.source.index + 1}` : 'the Center';
  const srcPt = move.source.kind === 'factory' ? `Fábrica ${move.source.index + 1}` : 'Centro';
  const dstEn = move.target.kind === 'line' ? `Row ${move.target.row + 1}` : 'the Floor';
  const dstPt = move.target.kind === 'line' ? `Linha ${move.target.row + 1}` : 'o Chão';
  const firstNoteEn = tookFirstMarker ? ' (+1st Marker)' : '';
  const firstNotePt = tookFirstMarker ? ' (+Marcador 1º)' : '';
  const tilesEn = useCombo
    ? `${regCount} ${COLOR_NAME_EN[move.color]} + ${jokerCount} Joker`
    : `${draftedCount} ${COLOR_NAME_EN[move.color]}`;
  const tilesPt = useCombo
    ? `${regCount} ${COLOR_NAME_PT[move.color]} + ${jokerCount} Coringa`
    : `${draftedCount} ${COLOR_NAME_PT[move.color]}`;

  const log = addLog(
    state.log,
    nextCounter,
    state.round,
    pIdx,
    'draft',
    `${player.name} took ${tilesEn} from ${srcEn} → ${dstEn}${firstNoteEn}.`,
    `${player.name} pegou ${tilesPt} de ${srcPt} → ${dstPt}${firstNotePt}.`
  );

  // Advance tutorial milestones when Player 1 acts
  let tutorialStep = state.tutorialStep;
  if (state.tutorialActive && pIdx === 0) {
    if (tutorialStep === 0 && move.source.kind === 'factory') tutorialStep = 1;
    else if (tutorialStep === 1 && move.source.kind === 'center') tutorialStep = 2;
    else if (tutorialStep === 1 && center.length > 0) tutorialStep = 1;
  }

  return {
    ...state,
    phase: splitPending ? 'factory_split' : 'drafting',
    players,
    factories,
    ...(factorySpecials !== undefined && { factorySpecials }),
    ...(splitPending && { pendingFactorySplit: splitPending }),
    center,
    centerHasFirstMarker,
    lid,
    tutorialStep,
    lastAction: {
      id: nextCounter,
      actorIndex: pIdx,
      source: move.source,
      color: move.color,
      ...(useCombo && { withJokers: true }),
      count: draftedCount,
      target: move.target,
      spilledToCenter,
      tookFirstMarker,
    },
    log,
    actionCounter: nextCounter,
  };
}

function resolveFactorySplit(
  state: GameState,
  assignment: Partial<Record<Tile, 'left' | 'right'>>,
  incrementCounter: boolean
): GameState {
  if (state.phase !== 'factory_split' || !state.pendingFactorySplit) return state;
  const pending = state.pendingFactorySplit;
  const distinct = getDistinctTiles(pending.remaining);

  for (const tile of distinct) {
    const dir = assignment[tile];
    if (dir !== 'left' && dir !== 'right') return state;
  }

  const factories = state.factories.map((f) => [...f]);
  let leftCount = 0;
  let rightCount = 0;
  for (const tile of pending.remaining) {
    if (assignment[tile] === 'left') {
      factories[pending.leftIndex].push(tile);
      leftCount++;
    } else {
      factories[pending.rightIndex].push(tile);
      rightCount++;
    }
  }

  const nextCounter = incrementCounter ? state.actionCounter + 1 : state.actionCounter;
  const actor = state.players[pending.playerIndex];
  const partsEn: string[] = [];
  const partsPt: string[] = [];
  if (leftCount > 0) {
    partsEn.push(`${leftCount} → Factory ${pending.leftIndex + 1}`);
    partsPt.push(`${leftCount} → Fábrica ${pending.leftIndex + 1}`);
  }
  if (rightCount > 0) {
    partsEn.push(`${rightCount} → Factory ${pending.rightIndex + 1}`);
    partsPt.push(`${rightCount} → Fábrica ${pending.rightIndex + 1}`);
  }
  const log = addLog(
    state.log,
    nextCounter,
    state.round,
    pending.playerIndex,
    'draft',
    `${actor.name} split Factory ${pending.factoryIndex + 1} leftovers: ${partsEn.join(', ')}.`,
    `${actor.name} dividiu as sobras da Fábrica ${pending.factoryIndex + 1}: ${partsPt.join(', ')}.`
  );

  const afterSplit: GameState = {
    ...state,
    phase: 'drafting',
    factories,
    log,
    actionCounter: nextCounter,
  };
  delete afterSplit.pendingFactorySplit;

  if (isDraftingPhaseComplete(afterSplit)) {
    return beginWallTiling(afterSplit, clonePlayers(afterSplit.players), [...afterSplit.lid], log, nextCounter);
  }

  const nextPlayerIndex = (pending.playerIndex + 1) % afterSplit.players.length;
  const awaitingHandoff =
    state.mode === 'pass_and_play' && state.privacyHandoff && !afterSplit.players[nextPlayerIndex].isAI;

  return {
    ...afterSplit,
    activePlayerIndex: nextPlayerIndex,
    awaitingHandoff,
  };
}

/** Resolve a pending Special Factory 4 (Split to Neighbors) assignment. */
export function applyFactorySplit(
  state: GameState,
  assignment: Partial<Record<Tile, 'left' | 'right'>>
): GameState {
  return resolveFactorySplit(state, assignment, true);
}

export function applyDraftMove(state: GameState, move: DraftMove): GameState {
  const placed = placeDraft(state, move);
  if (!placed) return state;

  if (placed.phase === 'factory_split' && placed.pendingFactorySplit) {
    if (placed.players[state.activePlayerIndex].isAI) {
      const split = chooseAIFactorySplit(placed, placed.pendingFactorySplit);
      return resolveFactorySplit(placed, split, false);
    }
    return placed;
  }

  const { players } = placed;
  if (isDraftingPhaseComplete(placed)) {
    return beginWallTiling(placed, players, placed.lid, placed.log, placed.actionCounter);
  }

  const nextPlayerIndex = (state.activePlayerIndex + 1) % players.length;
  const awaitingHandoff =
    state.mode === 'pass_and_play' && state.privacyHandoff && !players[nextPlayerIndex].isAI;

  return {
    ...placed,
    activePlayerIndex: nextPlayerIndex,
    awaitingHandoff,
  };
}

/** Resolve a pending Double-Score Marker choice (`row` to double, or `null` to save for a later round). */
export function applyDoubleChoice(state: GameState, row: number | null): GameState {
  if (state.phase !== 'double_choice' || !state.pendingDoubleChoice) return state;
  const pending = state.pendingDoubleChoice;
  if (row !== null && !pending.options.some((o) => o.row === row)) return state;

  const players = clonePlayers(state.players);
  const lid = [...state.lid];
  const doubleMarkers = state.doubleMarkers ? [...state.doubleMarkers] : undefined;
  const summaries = pending.partialSummaries.map((s) => ({
    ...s,
    placements: [...s.placements],
    floorItems: [...s.floorItems],
  }));

  const nextCounter = state.actionCounter + 1;
  return processWallQueue(
    state,
    players,
    lid,
    pending.remainingQueue,
    summaries,
    state.log,
    nextCounter,
    doubleMarkers,
    { playerIndex: pending.playerIndex, row }
  );
}

/** Resolve a pending column pick on the Wall (Gray, Crystal, or Joker-only on Standard). */
export function applyWallColumnChoice(
  state: GameState,
  col: number,
  useDoubleMarker = false
): GameState {
  if (state.phase !== 'wall_choice' || !state.pendingWallChoice) return state;
  const pending = state.pendingWallChoice;
  if (!pending.legalCols.includes(col)) return state;

  const players = clonePlayers(state.players);
  const lid = [...state.lid];
  const doubleMarkers = state.doubleMarkers ? [...state.doubleMarkers] : undefined;
  const player = players[pending.playerIndex];

  if (useDoubleMarker) {
    const markerColor = getDoubleMarkerColor(state.variant, pending.row, col, pending.color);
    if (player.usedDoubleMarker || !markerColor || !doubleMarkers?.includes(markerColor)) {
      return state;
    }
  }

  const summaries = pending.partialSummaries.map((s) => ({
    ...s,
    placements: [...s.placements],
    floorItems: [...s.floorItems],
  }));

  const nextCounter = state.actionCounter + 1;
  const { log } = executeWallPlacement(
    state,
    player,
    pending.playerIndex,
    pending.row,
    col,
    lid,
    summaries,
    doubleMarkers,
    useDoubleMarker,
    state.log,
    nextCounter,
    true
  );

  return processWallQueue(
    state,
    players,
    lid,
    pending.remainingQueue,
    summaries,
    log,
    nextCounter,
    doubleMarkers
  );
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
  const playerCount = state.players.length as PlayerCount;
  const factoryCount = FACTORY_COUNT_BY_PLAYERS[playerCount];
  const { factories, factorySpecials, bag, lid, rngState } = setupRoundFactories(
    factoryCount,
    playerCount,
    nextRound,
    state.bag,
    state.lid,
    state.rngState,
    Boolean(state.expansions?.specialFactories)
  );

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
    ...(factorySpecials !== undefined && { factorySpecials }),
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
