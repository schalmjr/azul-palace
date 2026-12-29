import { hashStringToSeed, nextRand, shuffleSeeded } from '../../engine/constants';
import { pickBotNames } from '../../engine/gameReducer';
import {
  createFullSintraBag,
  SINTRA_COLORS,
  SINTRA_COLUMNS,
  SINTRA_FACTORY_COUNT_BY_PLAYERS,
  SINTRA_FACTORY_SIZE,
  SINTRA_MAX_ROUNDS,
  SINTRA_STRIP_SET,
} from './strips';
import {
  advanceBrokenGlassTrack,
  canResetGlazier,
  computeCascadingWindowScore,
  computeSintraFinalBreakdown,
  getLeftmostActiveStrip,
  getReachableColumnsForColor,
  getRoundBonusColor,
  selectSlotsToFill,
} from './rules';
import type {
  SintraColor,
  SintraGameState,
  SintraMove,
  SintraNewGameOptions,
  SintraPlayer,
  SintraStripState,
} from './types';

const PLAYER_AVATARS = ['🪟', '🎨', '🦚', '☀️'] as const;
const PLAYER_ACCENTS = ['#38bdf8', '#facc15', '#f472b6', '#fb923c'] as const;

function drawPanesFromBag(
  bag: readonly SintraColor[],
  tower: readonly SintraColor[],
  count: number,
  rngState: number
): { drawn: SintraColor[]; bag: SintraColor[]; tower: SintraColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const drawn: SintraColor[] = [];

  for (let i = 0; i < count; i++) {
    if (nextBag.length === 0) {
      if (nextTower.length === 0) break;
      const shuffled = shuffleSeeded(nextTower, nextRng);
      nextBag = shuffled.items;
      nextRng = shuffled.rngState;
      nextTower = [];
    }
    const pane = nextBag.pop();
    if (pane) drawn.push(pane);
  }

  return { drawn, bag: nextBag, tower: nextTower, rngState: nextRng };
}

function dealSintraFactories(
  factoryCount: number,
  bag: readonly SintraColor[],
  tower: readonly SintraColor[],
  rngState: number
): { factories: SintraColor[][]; bag: SintraColor[]; tower: SintraColor[]; rngState: number } {
  let nextBag = [...bag];
  let nextTower = [...tower];
  let nextRng = rngState;
  const factories: SintraColor[][] = [];

  for (let f = 0; f < factoryCount; f++) {
    const res = drawPanesFromBag(nextBag, nextTower, SINTRA_FACTORY_SIZE, nextRng);
    nextBag = res.bag;
    nextTower = res.tower;
    nextRng = res.rngState;
    factories.push(res.drawn);
  }

  return { factories, bag: nextBag, tower: nextTower, rngState: nextRng };
}

function buildShuffledPlayerStrips(rngState: number): { strips: SintraStripState[]; rngState: number } {
  const shuffled = shuffleSeeded(SINTRA_STRIP_SET, rngState);
  let nextRng = shuffled.rngState;

  const strips: SintraStripState[] = shuffled.items.map((def) => {
    const hasWildOnB = def.sideB.includes('wild');
    let sideA = [...def.sideA];
    let sideB = [...def.sideB];

    // Official rule: randomly orient strips EXCEPT the joker strip must NEVER start with wilds face-up
    if (!hasWildOnB) {
      const [r, s] = nextRand(nextRng);
      nextRng = s;
      if (r < 0.5) {
        [sideA, sideB] = [sideB, sideA];
      }
    }

    return {
      stripId: def.id,
      sideA,
      sideB,
      activeSide: 'A',
      slots: [null, null, null, null, null],
      removed: false,
    };
  });

  return { strips, rngState: nextRng };
}

/** Pick best color from a completed strip on Side B (favoring the color the player already has most of in Palace windows). */
export function chooseBestSideBColor(player: SintraPlayer, choices: readonly SintraColor[]): SintraColor {
  if (choices.length <= 1) return choices[0];
  const counts: Record<SintraColor, number> = { blue: 0, yellow: 0, pink: 0, orange: 0, white: 0 };
  for (const w of player.windows) {
    if (w.top) counts[w.top]++;
    if (w.bottom) counts[w.bottom]++;
  }
  let best = choices[0];
  let bestCount = -1;
  for (const c of choices) {
    if (counts[c] > bestCount) {
      bestCount = counts[c];
      best = c;
    }
  }
  return best;
}

export function createSintraGame(options: SintraNewGameOptions): SintraGameState {
  const seed = options.seed ?? hashStringToSeed(`sintra-${Date.now()}-${Math.random()}`);
  const botNames = pickBotNames(options.playerCount - 1, seed, options.playerNames ?? []);

  let rngState = seed;
  const players: SintraPlayer[] = [];

  for (let i = 0; i < options.playerCount; i++) {
    const isAI = options.mode === 'solo' && i > 0;
    const customName = options.playerNames?.[i]?.trim();
    const defaultName = isAI ? botNames[i - 1] : i === 0 ? 'You' : `Player ${i + 1}`;
    const stripRes = buildShuffledPlayerStrips(rngState);
    rngState = stripRes.rngState;

    players.push({
      id: `sintra-p${i + 1}`,
      name: customName || defaultName,
      isAI,
      ...(isAI ? { aiDifficulty: options.aiDifficulty } : {}),
      avatar: PLAYER_AVATARS[i % PLAYER_AVATARS.length],
      accentColor: PLAYER_ACCENTS[i % PLAYER_ACCENTS.length],
      score: 0,
      strips: stripRes.strips,
      windows: Array.from({ length: SINTRA_COLUMNS }, () => ({ top: null, bottom: null })),
      glazierPos: 0,
      brokenStep: 0,
      wrappedBrokenPenalty: 0,
      hasFirstPlayerToken: false,
    });
  }

  // Official Round Indicator setup:
  // Take 1 pane of each of the 5 colors -> shuffle onto Rounds II..VI.
  // Put remaining 95 panes in bag, draw 1 random pane onto Round I.
  const fullBag = createFullSintraBag();
  const roundsTwoToSixRes = shuffleSeeded(SINTRA_COLORS, rngState);
  rngState = roundsTwoToSixRes.rngState;

  // Remove 1 of each color from fullBag (leaving 95 panes)
  const remaining95 = [...fullBag];
  for (const c of SINTRA_COLORS) {
    const idx = remaining95.indexOf(c);
    if (idx !== -1) remaining95.splice(idx, 1);
  }

  const shuffledBag = shuffleSeeded(remaining95, rngState);
  let bag = shuffledBag.items;
  rngState = shuffledBag.rngState;

  const roundOnePane = bag.pop()!;
  const roundIndicator: SintraColor[] = [roundOnePane, ...roundsTwoToSixRes.items];

  const factoryCount = SINTRA_FACTORY_COUNT_BY_PLAYERS[options.playerCount];
  const dealt = dealSintraFactories(factoryCount, bag, [], rngState);
  bag = dealt.bag;
  rngState = dealt.rngState;

  const gameId = `sintra-${seed.toString(36)}-${Date.now().toString(36).slice(-4)}`;

  return {
    edition: 'sintra',
    gameId,
    mode: options.mode,
    boardSide: options.boardSide,
    round: 1,
    phase: 'play',
    players,
    currentPlayerIndex: 0,
    firstPlayerIndex: 0,
    roundIndicator,
    factories: dealt.factories,
    center: [],
    centerHasFirstPlayerToken: true,
    bag,
    tower: [],
    winnerIndices: [],
    coachEnabled: options.coachEnabled,
    privacyHandoff: options.mode === 'pass_and_play' ? options.privacyHandoff : false,
    rngState,
    turnNumber: 1,
    log: [`Round 1 begins! Bonus color: ${roundIndicator[0]}.`],
  };
}

function maybeSintraHandoff(state: SintraGameState, prevPlayerIndex: number): SintraGameState {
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

export function dismissSintraHandoff(state: SintraGameState): SintraGameState {
  if (state.phase !== 'handoff') return state;
  return { ...state, phase: 'play' };
}

export function toggleSintraCoachHints(state: SintraGameState): SintraGameState {
  return { ...state, coachEnabled: !state.coachEnabled };
}

function finalizeTurnOrRound(state: SintraGameState, prevPlayerIndex: number): SintraGameState {
  const allEmpty = state.factories.every((f) => f.length === 0) && state.center.length === 0;
  if (!allEmpty) {
    const nextIdx = (prevPlayerIndex + 1) % state.players.length;
    return maybeSintraHandoff(
      { ...state, phase: 'play', currentPlayerIndex: nextIdx, pendingWindowChoice: undefined },
      prevPlayerIndex
    );
  }

  // End of Round: drop top round indicator pane into the Glass Tower
  const [finishedRoundPane, ...remainingIndicator] = state.roundIndicator;
  const nextTower = finishedRoundPane ? [...state.tower, finishedRoundPane] : [...state.tower];

  if (state.round >= SINTRA_MAX_ROUNDS || remainingIndicator.length === 0) {
    // End of Game!
    const breakdowns = state.players.map((p) => computeSintraFinalBreakdown(state.boardSide, p));
    const finalPlayers = state.players.map((p, i) => ({
      ...p,
      score: breakdowns[i].total,
    }));

    const topScore = Math.max(...finalPlayers.map((p) => p.score));
    const topContenders = finalPlayers
      .map((p, i) => ({ i, score: p.score, brokenLoss: breakdowns[i].totalBrokenLoss }))
      .filter((x) => x.score === topScore);

    // Official tie-breaker: fewest total points lost on Broken Glass Track
    const minBrokenLoss = Math.min(...topContenders.map((x) => x.brokenLoss));
    const winnerIndices = topContenders
      .filter((x) => x.brokenLoss === minBrokenLoss)
      .map((x) => x.i);

    const winnerNames = winnerIndices.map((i) => finalPlayers[i].name).join(' & ');

    return {
      ...state,
      phase: 'game_over',
      players: finalPlayers,
      roundIndicator: remainingIndicator,
      tower: nextTower,
      pendingWindowChoice: undefined,
      finalBreakdowns: breakdowns,
      winnerIndices,
      log: [...state.log.slice(-40), `Game Over! Winner: ${winnerNames} (${topScore} pts).`],
    };
  }

  // Prepare Next Round (Glaziers do NOT reset automatically!)
  const nextRound = state.round + 1;
  const factoryCount = SINTRA_FACTORY_COUNT_BY_PLAYERS[state.players.length as 2 | 3 | 4];
  const dealt = dealSintraFactories(factoryCount, state.bag, nextTower, state.rngState);

  // Rare edge guard: if bag + tower had 0 panes left to place on any factory, end game cleanly
  if (dealt.factories.every((f) => f.length === 0)) {
    const breakdowns = state.players.map((p) => computeSintraFinalBreakdown(state.boardSide, p));
    const finalPlayers = state.players.map((p, i) => ({
      ...p,
      score: breakdowns[i].total,
    }));
    const topScore = Math.max(...finalPlayers.map((p) => p.score));
    const topContenders = finalPlayers
      .map((p, i) => ({ i, score: p.score, brokenLoss: breakdowns[i].totalBrokenLoss }))
      .filter((x) => x.score === topScore);
    const minBrokenLoss = Math.min(...topContenders.map((x) => x.brokenLoss));
    const winnerIndices = topContenders
      .filter((x) => x.brokenLoss === minBrokenLoss)
      .map((x) => x.i);
    const winnerNames = winnerIndices.map((i) => finalPlayers[i].name).join(' & ');

    return {
      ...state,
      phase: 'game_over',
      players: finalPlayers,
      roundIndicator: remainingIndicator,
      bag: dealt.bag,
      tower: dealt.tower,
      pendingWindowChoice: undefined,
      finalBreakdowns: breakdowns,
      winnerIndices,
      log: [...state.log.slice(-40), `No glass panes left to refill factories. Winner: ${winnerNames} (${topScore} pts).`],
    };
  }

  const nextPlayers = state.players.map((p) => ({
    ...p,
    hasFirstPlayerToken: false,
  }));

  const nextState: SintraGameState = {
    ...state,
    round: nextRound,
    phase: 'play',
    players: nextPlayers,
    currentPlayerIndex: state.firstPlayerIndex,
    roundIndicator: remainingIndicator,
    factories: dealt.factories,
    center: [],
    centerHasFirstPlayerToken: true,
    bag: dealt.bag,
    tower: dealt.tower,
    pendingWindowChoice: undefined,
    rngState: dealt.rngState,
    turnNumber: state.turnNumber + 1,
    log: [
      ...state.log.slice(-40),
      `Round ${nextRound} begins! Bonus color: ${remainingIndicator[0]}. ${nextPlayers[state.firstPlayerIndex].name} starts.`,
    ],
  };

  return maybeSintraHandoff(nextState, prevPlayerIndex);
}

function resolveCompletedStrip(
  state: SintraGameState,
  playerIndex: number,
  columnIndex: number,
  completedPanes: readonly SintraColor[],
  chosenPaneColor: SintraColor,
  roundBonusPoints: number
): SintraGameState {
  const player = state.players[playerIndex];
  const windowPts = computeCascadingWindowScore(player, columnIndex);
  const totalEarned = windowPts + roundBonusPoints;

  // Discard 4 panes to tower, move 1 chosenPaneColor to Palace Window below
  const discarded = [...completedPanes];
  const keepIdx = discarded.indexOf(chosenPaneColor);
  if (keepIdx !== -1) discarded.splice(keepIdx, 1);

  const nextWindows = player.windows.map((w, idx) => {
    if (idx !== columnIndex) return w;
    return w.top === null
      ? { top: chosenPaneColor, bottom: null }
      : { top: w.top, bottom: chosenPaneColor };
  });

  const isSecondCompletion = player.windows[columnIndex].top !== null;

  const nextStrips = player.strips.map((s, idx) => {
    if (idx !== columnIndex) return s;
    if (isSecondCompletion) {
      return { ...s, slots: [null, null, null, null, null], removed: true };
    }
    return {
      ...s,
      activeSide: (s.activeSide === 'A' ? 'B' : 'A') as 'A' | 'B',
      slots: [null, null, null, null, null],
    };
  });

  // If the removed strip was the leftmost remaining strip, slide Glazier to the new leftmost active strip.
  // (If active strips still exist to the left, Glazier remains above the empty space per official rules.)
  let nextGlazierPos = player.glazierPos;
  if (isSecondCompletion) {
    const leftmostAfter = nextStrips.findIndex((s) => !s.removed);
    if (leftmostAfter !== -1 && nextGlazierPos < leftmostAfter) {
      nextGlazierPos = leftmostAfter;
    }
  }

  const updatedPlayer: SintraPlayer = {
    ...player,
    score: player.score + totalEarned,
    strips: nextStrips,
    windows: nextWindows,
    glazierPos: nextGlazierPos,
  };

  const players = state.players.map((p, i) => (i === playerIndex ? updatedPlayer : p));
  const bonusStr = roundBonusPoints > 0 ? ` (+${roundBonusPoints} color bonus)` : '';
  const flipStr = isSecondCompletion ? 'Window completed!' : 'Strip flipped!';
  const logEntry = `${player.name} scored +${totalEarned} pts on col ${columnIndex + 1}${bonusStr} — ${flipStr}`;

  const nextState: SintraGameState = {
    ...state,
    players,
    tower: [...state.tower, ...discarded],
    pendingWindowChoice: undefined,
    log: [...state.log.slice(-40), logEntry],
  };

  return finalizeTurnOrRound(nextState, playerIndex);
}

/** Finish Side B pane selection after completing a multi-color strip. */
export function applySintraWindowPaneChoice(state: SintraGameState, chosenColor: SintraColor): SintraGameState {
  if (state.phase !== 'choose_window_pane' || !state.pendingWindowChoice) return state;
  const pending = state.pendingWindowChoice;
  if (!pending.choices.includes(chosenColor)) return state;

  return resolveCompletedStrip(
    state,
    pending.playerIndex,
    pending.columnIndex,
    pending.completedPanes,
    chosenColor,
    pending.roundBonusPoints
  );
}

/** Execute Action A (Draft & Place) or Action B (Reset Glazier). */
export function applySintraMove(state: SintraGameState, move: SintraMove): SintraGameState {
  if (state.phase !== 'play') return state;
  const pIdx = state.currentPlayerIndex;
  const player = state.players[pIdx];

  if (move.kind === 'reset_glazier') {
    if (!canResetGlazier(player)) return state;
    const leftmost = getLeftmostActiveStrip(player);
    const players = state.players.map((p, i) => (i === pIdx ? { ...p, glazierPos: leftmost } : p));
    const logEntry = `${player.name} reset their Glazier to column ${leftmost + 1}.`;
    return finalizeTurnOrRound(
      {
        ...state,
        players,
        turnNumber: state.turnNumber + 1,
        log: [...state.log.slice(-40), logEntry],
      },
      pIdx
    );
  }

  // Action A: Draft & Place
  const sourceTiles =
    move.source === 'factory' ? (state.factories[move.factoryIndex ?? -1] ?? []) : state.center;
  const picked = sourceTiles.filter((t) => t === move.color);
  if (picked.length === 0) return state;

  const reachable = getReachableColumnsForColor(player, move.color);
  if (move.targetColumn === 'floor') {
    if (reachable.length > 0) return state; // Official rule: must place if any reachable matching slot exists!
  } else {
    if (!reachable.includes(move.targetColumn)) return state;
  }

  let factories = state.factories.map((f) => [...f]);
  let center = [...state.center];
  let centerHasFirstPlayerToken = state.centerHasFirstPlayerToken;
  let firstPlayerIndex = state.firstPlayerIndex;

  if (move.source === 'factory') {
    const fIdx = move.factoryIndex!;
    const leftovers = factories[fIdx].filter((t) => t !== move.color);
    factories[fIdx] = [];
    center = [...center, ...leftovers];
  } else {
    center = center.filter((t) => t !== move.color);
  }

  let tookToken = false;
  let brokenSteps = 0;
  if (move.source === 'center' && centerHasFirstPlayerToken) {
    centerHasFirstPlayerToken = false;
    firstPlayerIndex = pIdx;
    tookToken = true;
    brokenSteps += 1;
  }

  let nextGlazierPos = player.glazierPos;
  let nextStrips = player.strips;
  let brokenPanes: SintraColor[] = [];
  let completedCol: number | null = null;
  let completedPanes: SintraColor[] = [];

  if (move.targetColumn === 'floor') {
    brokenPanes = [...picked];
    brokenSteps += brokenPanes.length;
  } else {
    const col = move.targetColumn;
    nextGlazierPos = col;
    const strip = player.strips[col];
    const fillIndices = selectSlotsToFill(strip, move.color, picked.length);
    const nextSlots = [...strip.slots];
    for (const idx of fillIndices) {
      nextSlots[idx] = move.color;
    }
    const overflowCount = picked.length - fillIndices.length;
    if (overflowCount > 0) {
      brokenPanes = Array(overflowCount).fill(move.color);
      brokenSteps += overflowCount;
    }

    if (nextSlots.every((s) => s !== null)) {
      completedCol = col;
      completedPanes = nextSlots as SintraColor[];
      // Temporarily clear slots on the strip; the 5 panes are held either in pendingWindowChoice or resolved right below!
      nextStrips = player.strips.map((s, idx) =>
        idx === col ? { ...s, slots: [null, null, null, null, null] } : s
      );
    } else {
      nextStrips = player.strips.map((s, idx) => (idx === col ? { ...s, slots: nextSlots } : s));
    }
  }

  const brokenRes = advanceBrokenGlassTrack(
    player.score,
    player.brokenStep,
    player.wrappedBrokenPenalty,
    brokenSteps
  );

  const players = state.players.map((p, i) => {
    if (i === pIdx) {
      return {
        ...p,
        score: brokenRes.score,
        strips: nextStrips,
        glazierPos: nextGlazierPos,
        brokenStep: brokenRes.brokenStep,
        wrappedBrokenPenalty: brokenRes.wrappedBrokenPenalty,
        hasFirstPlayerToken: tookToken ? true : p.hasFirstPlayerToken,
      };
    }
    return tookToken ? { ...p, hasFirstPlayerToken: false } : p;
  });

  const srcLabel = move.source === 'factory' ? `Factory ${(move.factoryIndex ?? 0) + 1}` : 'Center';
  const targetLabel = move.targetColumn === 'floor' ? 'Broken Glass' : `col ${move.targetColumn + 1}`;
  const brokenNote = brokenPanes.length > 0 ? ` (${brokenPanes.length} broken)` : '';
  const tokenNote = tookToken ? ' [1st Player]' : '';
  const logEntry = `${player.name} drafted ${picked.length} ${move.color} from ${srcLabel} → ${targetLabel}${brokenNote}${tokenNote}.`;

  const midState: SintraGameState = {
    ...state,
    players,
    firstPlayerIndex,
    factories,
    center,
    centerHasFirstPlayerToken,
    tower: [...state.tower, ...brokenPanes],
    turnNumber: state.turnNumber + 1,
    log: [...state.log.slice(-40), logEntry],
  };

  if (completedCol !== null) {
    const bonusColor = getRoundBonusColor(midState);
    const roundBonusPoints = bonusColor ? completedPanes.filter((c) => c === bonusColor).length : 0;
    const distinctChoices = Array.from(new Set(completedPanes));

    // Side B with 2+ distinct colors & human player -> let the player choose which color goes into the Palace Window!
    if (midState.boardSide === 'B' && distinctChoices.length > 1 && !player.isAI) {
      return {
        ...midState,
        phase: 'choose_window_pane',
        pendingWindowChoice: {
          playerIndex: pIdx,
          columnIndex: completedCol,
          choices: distinctChoices,
          completedPanes,
          roundBonusPoints,
        },
      };
    }

    const chosenColor =
      midState.boardSide === 'B'
        ? chooseBestSideBColor(players[pIdx], distinctChoices)
        : distinctChoices[0];

    return resolveCompletedStrip(midState, pIdx, completedCol, completedPanes, chosenColor, roundBonusPoints);
  }

  return finalizeTurnOrRound(midState, pIdx);
}
