import type { AIDifficulty } from '../../types/game';

/** The 5 round acrylic tile colors in Azul Duel (13 each = 65 tiles in the bag). */
export type DuelColor = 'blue' | 'cyan' | 'yellow' | 'red' | 'black';

/** Printed space on a 2×2 Dome-Plate: specific color, multicolor joker, or auto-fill special space. */
export type DuelSpaceType = DuelColor | 'joker' | 'special';

/** Placed tile on the 6×6 ceiling grid: one of the 5 colors or a gold 'special' tile. */
export type DuelPlacedTile = DuelColor | 'special';

export type DuelGameMode = 'solo' | 'pass_and_play';

export type DuelTabletPreset = 'starter' | 'random';

export type DuelRotation = 0 | 1 | 2 | 3; // 0°, 90°, 180°, 270° clockwise

export type DuelScoringTabletId =
  | 'complete_columns'
  | 'complete_rows'
  | 'complete_diagonals'
  | 'corner_domes'
  | 'all_jokers'
  | 'empty_specials'
  | 'outer_ring'
  | 'diverse_rows';

export interface DuelDomePlateDef {
  id: string;
  /** Kind shown on the back of the plate: 'joker' (rainbow) or 'special' (auto-fill star). */
  kind: 'joker' | 'special';
  /** 2×2 cells in [topLeft, topRight, bottomLeft, bottomRight] order at rotation 0. */
  cells: readonly [DuelSpaceType, DuelSpaceType, DuelSpaceType, DuelSpaceType];
}

export interface DuelPlacedDome {
  plateId: string;
  kind: 'joker' | 'special';
  rotation: DuelRotation;
  /** Rotated 2×2 space definitions [TL, TR, BL, BR]. */
  spaces: [DuelSpaceType, DuelSpaceType, DuelSpaceType, DuelSpaceType];
  /** Placed tiles on the 2×2 cells [TL, TR, BL, BR]. */
  tiles: [DuelPlacedTile | null, DuelPlacedTile | null, DuelPlacedTile | null, DuelPlacedTile | null];
}

export interface DuelPatternLine {
  capacity: number; // 1..6
  color: DuelColor | null;
  count: number;
}

export interface DuelFactory {
  id: number;
  /** Factory 0 is the Large Factory (5 tiles, unstacked Moon whose first taker gets the First Player token). */
  isLarge: boolean;
  /** Tiles currently on the Day (Sun) side. */
  sun: DuelColor[];
  /**
   * Tiles on the Night (Moon) side.
   * For small factories, index `moon.length - 1` is the TOP of the LIFO stack!
   * For the large factory, all Moon tiles are unstacked and freely accessible.
   */
  moon: DuelColor[];
  /** Bonus chip placed under small factories (null for large factory or once claimed). */
  bonusChip: DuelColor | null;
  /** True once a small factory's sun & moon are completely empty, revealing its bonus chip. */
  bonusRevealed: boolean;
}

export interface DuelPlayer {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  avatar: string;
  accentColor: string;
  /** Starts at 5 points so players can optionally spend points to draw from the Dome-Plate deck. */
  score: number;
  /** 6 Sun Pattern Lines (lengths 1..6). */
  lines: DuelPatternLine[];
  /** 3×3 ceiling grid of Dome-Plates (indices 0..8, row-major: domeRow = Math.floor(i/3), domeCol = i%3). */
  domes: (DuelPlacedDome | null)[];
  /** Collected Bonus Chips available for completing started pattern lines in Phase 2. */
  bonusChips: DuelColor[];
  /** Broken tiles accumulated this round (max 4 slots: -1, -2, -3, -4). */
  brokenTiles: DuelColor[];
  /** Holds the Starting Player token this round (-2 pts at end of round; wins tie-breaker after Round 5). */
  hasFirstPlayerToken: boolean;
  /** Remaining Dome-Plate tokens to spend this round (2 in Rounds 1–4, 0 in Round 5). */
  domeTokensLeft: number;
  /** Bonus chips claimed this round (max 2 per round). */
  bonusTakenThisRound: number;
  /** True once this player has passed in Phase 1 (cannot take further actions this round). */
  passed: boolean;
}

export interface DuelPendingDomePlace {
  playerIndex: number;
  plate: DuelDomePlateDef;
}

/** Face-down Dome-Plates being bought from the pile at 1 pt each (keep one, return the rest). */
export interface DuelPendingDomeDraw {
  playerIndex: number;
  /** Plates drawn and not yet kept or returned. */
  plates: DuelDomePlateDef[];
  /** Fronts stay hidden until the player stops drawing. */
  revealed: boolean;
  /** Plate the player keeps; the others then go under the pile in the order picked. */
  kept: DuelDomePlateDef | null;
}

export interface DuelPendingStackOrder {
  playerIndex: number;
  factoryIndex: number;
  /** Leftover tiles from a small factory's Sun side waiting to be stacked onto its Moon side. */
  leftovers: DuelColor[];
}

export interface DuelPendingTilingChoice {
  playerIndex: number;
  rowIndex: number;
  color: DuelColor;
  /** Candidate column indices (0..5) in `rowIndex` that can accept `color`. */
  validCols: number[];
}

export interface DuelTabletScore {
  tabletId: DuelScoringTabletId;
  points: number;
}

export interface DuelFinalBreakdown {
  playerId: string;
  inGameScore: number;
  tablets: DuelTabletScore[];
  tabletTotal: number;
  total: number;
  hasFirstPlayerToken: boolean;
}

export type DuelPhase =
  | 'setup_dome'
  | 'play'
  | 'draw_dome'
  | 'place_dome'
  | 'stack_moon'
  | 'tiling_choice'
  | 'handoff'
  | 'game_over';

export interface DuelGameState {
  edition: 'duel';
  gameId: string;
  mode: DuelGameMode;
  round: number; // 1..5
  phase: DuelPhase;
  players: [DuelPlayer, DuelPlayer];
  currentPlayerIndex: 0 | 1;
  firstPlayerIndex: 0 | 1;
  /** Setup dome draft tracker: Player 2 picks first, then Player 1. */
  setupDomesRemaining: number;
  /** 5 Factories: index 0 is Large (Sun 5, 1st player token on its Moon), indices 1..4 are Small (Sun 4 + face-down chip). */
  factories: DuelFactory[];
  /** True while the Starting Player token still sits on the Large Factory. */
  largeFactoryHasFirstToken: boolean;
  /** 3 face-up Dome-Plates available on the central board (not refreshed until next round). */
  domeMarket: (DuelDomePlateDef | null)[];
  /** Remaining face-down Dome-Plate deck. */
  domeDeck: DuelDomePlateDef[];
  /** Remaining unused Bonus Chips deck (20 total -> 4 per round × 5 rounds). */
  bonusChipDeck: DuelColor[];
  /** 3 active Endgame Scoring Tablets for this match. */
  scoringTablets: DuelScoringTabletId[];
  /** Colored tiles in the draw bag (65 total conserved across bag + tower + factories + lines + domes + broken + pendingStack). */
  bag: DuelColor[];
  /** Discarded colored tiles in the Tower. */
  tower: DuelColor[];
  /** Active interactive sub-step payloads. */
  pendingDraw?: DuelPendingDomeDraw;
  pendingDome?: DuelPendingDomePlace;
  pendingStack?: DuelPendingStackOrder;
  pendingTiling?: DuelPendingTilingChoice;
  finalBreakdowns?: [DuelFinalBreakdown, DuelFinalBreakdown];
  winnerIndex: 0 | 1 | null;
  coachEnabled: boolean;
  privacyHandoff: boolean;
  rngState: number;
  turnNumber: number;
  log: string[];
}

export interface DuelNewGameOptions {
  mode: DuelGameMode;
  aiDifficulty: AIDifficulty;
  tabletPreset: DuelTabletPreset;
  privacyHandoff: boolean;
  coachEnabled: boolean;
  playerNames?: [string, string];
  seed?: number;
}

export type DuelAction =
  | { kind: 'draft_sun'; factoryIndex: number; color: DuelColor; targetLine: number | 'broken' }
  | { kind: 'draft_moon'; color: DuelColor; targetLine: number | 'broken' }
  | { kind: 'take_bonus_chip'; factoryIndex: number }
  | { kind: 'claim_dome_market'; marketIndex: number }
  | { kind: 'claim_dome_deck' }
  | { kind: 'pass' };
