import type { AIDifficulty } from '../../types/game';

/** The 6 diamond tile colors of Azul: Summer Pavilion (22 tiles each = 132 total). */
export type SpTileColor = 'purple' | 'green' | 'orange' | 'yellow' | 'blue' | 'red';

/** Player board side: Colored Stars (A-side) or Monochrome Stars (B-side). */
export type SpBoardSide = 'colored' | 'monochrome';

/** Geometric identifier for each of the 7 six-pointed stars on a player board. */
export type SpStarId = 'center' | 'purple' | 'green' | 'orange' | 'red' | 'blue' | 'yellow';

/** Bonus emblems surrounded by diamond spaces on each player board. */
export type SpBonusKind = 'pillar' | 'statue' | 'window';

export interface SpSlotRef {
  starId: SpStarId;
  slotIndex: number; // 0..5 clockwise around star
}

export interface SpBonusSpaceDef {
  id: string;
  kind: SpBonusKind;
  rewardCount: 1 | 2 | 3;
  adjacent: readonly SpSlotRef[];
  x: number;
  y: number;
}

export type SpPhase = 'draft' | 'place' | 'bonus_pick' | 'handoff' | 'game_over';

export type SpGameMode = 'solo' | 'pass_and_play';

export interface SpPlayer {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  avatar: string;
  accentColor: string;
  /** Score starts at 5 and never drops below 1 on penalties. */
  score: number;
  /** Active tiles next to the player's board available to spend in Phase 2. */
  pool: SpTileColor[];
  /** Up to 4 tiles stored in the board's corners between rounds. */
  cornerStorage: SpTileColor[];
  /** Placed tiles on each of the 7 stars (6 slots per star). */
  stars: Record<SpStarId, (SpTileColor | null)[]>;
  /** Bonus space IDs already surrounded and triggered by this player. */
  claimedBonuses: string[];
  /** Whether the player has passed in Phase 2 of the current round. */
  passed: boolean;
  /** Whether this player currently holds the Start Player token for Phase 2 & next round. */
  hasFirstPlayerToken: boolean;
}

export interface SpCompletedStarBonus {
  starId: SpStarId;
  kind: 'multicolor' | SpTileColor;
  points: number;
}

export interface SpFinalBreakdown {
  playerId: string;
  inGameScore: number;
  completedStars: SpCompletedStarBonus[];
  completedNumbers: { value: 1 | 2 | 3 | 4; points: number }[];
  unusedCornerPenalty: number;
  total: number;
}

export interface SpLastPlacement {
  playerIndex: number;
  starId: SpStarId;
  slotIndex: number;
  color: SpTileColor;
  points: number;
  triggeredBonuses: string[];
}

export interface SpGameState {
  edition: 'summer_pavilion';
  gameId: string;
  mode: SpGameMode;
  boardSide: SpBoardSide;
  round: number; // 1..6
  phase: SpPhase;
  /** Next phase after dismissing the optional Pass & Play handoff curtain. */
  handoffNextPhase?: 'draft' | 'place';
  players: SpPlayer[];
  currentPlayerIndex: number;
  /** Index of the player who starts Phase 2 & next round (set when Center is first drafted). */
  firstPlayerIndex: number;
  /** Factory displays: 5 (2P), 7 (3P), or 9 (4P), each filled with up to 4 tiles. */
  factories: SpTileColor[][];
  /** Tiles spilled to the center of the table during Phase 1. */
  center: SpTileColor[];
  /** Whether the Start Player token is still unclaimed in the center. */
  centerHasFirstPlayerToken: boolean;
  /** Central 10-space bonus Supply on the scoring board (null = empty slot awaiting refill). */
  supply: (SpTileColor | null)[];
  /** Draw bag (132 tiles total across the entire game). */
  bag: SpTileColor[];
  /** Discard tower (reshuffled into bag when bag empties). */
  tower: SpTileColor[];
  /** Number of bonus tiles the active player still needs to pick from Supply right now. */
  pendingBonusPicks: number;
  /** Bonus IDs that triggered the current pending bonus pick window (for UI messaging). */
  pendingBonusSourceIds: string[];
  /** Most recent placement (for UI pulse/highlight). */
  lastPlacement?: SpLastPlacement;
  /** End-of-game scoring breakdown (populated when phase === 'game_over'). */
  finalBreakdowns?: SpFinalBreakdown[];
  winnerIndices: number[];
  coachEnabled: boolean;
  privacyHandoff: boolean;
  rngState: number;
  turnNumber: number;
  log: string[];
}

export interface SpNewGameOptions {
  mode: SpGameMode;
  boardSide: SpBoardSide;
  playerCount: 2 | 3 | 4;
  aiDifficulty: AIDifficulty;
  privacyHandoff: boolean;
  coachEnabled: boolean;
  playerNames?: string[];
  seed?: number;
}

export interface SpDraftMove {
  source: 'factory' | 'center';
  factoryIndex?: number;
  /** Chosen color to take (non-wild, OR wildColor only if the source contains ONLY wild tiles). */
  color: SpTileColor;
}

export interface SpPlaceMove {
  starId: SpStarId;
  slotIndex: number;
  /** The tile color being placed onto the board (must match star color on colored side). */
  tileColor: SpTileColor;
  /** How many wild tiles are used toward the space's cost (0..cost-1, or cost when tileColor === wildColor). */
  wildCount: number;
}

export interface SpPassMove {
  /** Up to 4 tiles from player's pool to keep in corner storage (ignored on Round 6 where all leftovers are penalized). */
  keepTiles: SpTileColor[];
}
