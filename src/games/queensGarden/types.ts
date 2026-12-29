import type { AIDifficulty } from '../../types/game';

/** The 6 botanical tile colors in Azul: Queen's Garden. */
export type QgColor = 'purple' | 'blue' | 'green' | 'lime' | 'yellow' | 'lavender';

/** The 6 botanical patterns (values 1..6 = both placement cost and scoring value). */
export type QgPattern = 'tree' | 'bird' | 'butterfly' | 'flower' | 'star' | 'mosaic';

export type QgFeature = 'fountain' | 'statue' | 'pavilion' | 'bench';

export type QgGameMode = 'solo' | 'pass_and_play';

export type QgPhase = 'play' | 'handoff' | 'game_over';

export interface QgHexTile {
  id: string;
  color: QgColor;
  pattern: QgPattern;
}

export interface QgExpansionDef {
  id: string;
  /** The printed (color, pattern) hexagon revealed when this expansion flips face-up. */
  color: QgColor;
  pattern: QgPattern;
}

export interface QgDisplayCluster {
  id: string;
  expansion: QgExpansionDef;
  /** Tiles currently sitting on top of this face-down expansion. */
  tiles: QgHexTile[];
  /** True once all tiles have been taken off this expansion, revealing its printed (color, pattern). */
  flipped: boolean;
}

export interface QgGardenCell {
  key: string; // `${q},${r}`
  q: number;
  r: number;
  /** 0 for the starting fountain board, 1..6 for the expansion around it. */
  dockIndex: number;
  /** Non-null if this hex holds an ornamental garden feature (cannot place a tile on top). */
  feature?: QgFeature;
  /** Whether this feature has already awarded its encirclement Joker bonus. */
  featureScored?: boolean;
  /** Placed tile OR printed hex from a face-up expansion. */
  tile: QgHexTile | null;
}

export interface QgPlayer {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  avatar: string;
  accentColor: string;
  /** Starts at 15 points! */
  score: number;
  /** Hex garden cells keyed by `${q},${r}`. */
  cells: Record<string, QgGardenCell>;
  /** Which expansion docks (1..6) have been installed. */
  unlockedDocks: number[];
  /** Tiles stored on the Storage Board (tiles.length + jokers <= 12). */
  storageTiles: QgHexTile[];
  /** Stored face-up Garden Expansions (max 2). */
  storageExpansions: QgExpansionDef[];
  /** Joker tokens stored on the Storage Board (starts at 3; counts toward 12-tile storage limit). */
  jokers: number;
  passed: boolean;
  hasFirstPlayerToken: boolean;
}

export interface QgWheelTarget {
  kind: 'color' | 'pattern';
  color?: QgColor;
  pattern?: QgPattern;
  pointsPerHex: number;
}

export interface QgFinalBreakdown {
  playerId: string;
  inGameScore: number;
  jokerBonus: number;
  storagePenalty: number;
  colorGroupPoints: number;
  patternGroupPoints: number;
  sixGroupBonus: number;
  total: number;
}

export interface QgGameState {
  edition: 'queens_garden';
  gameId: string;
  mode: QgGameMode;
  round: number; // 1..4
  phase: QgPhase;
  players: QgPlayer[];
  currentPlayerIndex: number;
  firstPlayerIndex: number;
  /** True while the First Player token hasn't been claimed yet this round (first to pass takes it & loses -1 pt). */
  firstPlayerAvailable: boolean;
  /** Current round's face-down expansion stack (top element = index 0 holds `stackTopTiles`). */
  roundStack: QgExpansionDef[];
  /** Up to 4 tiles sitting on top of `roundStack[0]`. */
  stackTopTiles: QgHexTile[];
  /** Future rounds' stacks (length = 4 - round). */
  futureStacks: QgExpansionDef[][];
  /** Open display clusters created when tiles are taken off the round stack. */
  displayClusters: QgDisplayCluster[];
  /** Remaining face-down expansions available to buy for -6 pts. */
  supplyExpansions: QgExpansionDef[];
  /** Draw bag of 108 colored tiles. */
  bag: QgHexTile[];
  /** Discarded tiles in the Tower. */
  tower: QgHexTile[];
  finalBreakdowns?: QgFinalBreakdown[];
  winnerIndices: number[];
  coachEnabled: boolean;
  privacyHandoff: boolean;
  rngState: number;
  turnNumber: number;
  log: string[];
}

export interface QgNewGameOptions {
  mode: QgGameMode;
  playerCount: 2 | 3 | 4;
  aiDifficulty: AIDifficulty;
  privacyHandoff: boolean;
  coachEnabled: boolean;
  playerNames?: string[];
  seed?: number;
}

/**
 * Where to take a hexagon from when identical ones lie in several places:
 * `color:pattern` -> display cluster id, or 'stack' for the round stack.
 */
export type QgTakeChoice = Record<string, string>;

export type QgAction =
  | { kind: 'acquire_color'; color: QgColor; take?: QgTakeChoice }
  | { kind: 'acquire_pattern'; pattern: QgPattern; take?: QgTakeChoice }
  | { kind: 'place_tile'; tileIndex: number; targetKey: string }
  | { kind: 'place_expansion'; expansionIndex: number; dockIndex: number; petalIndex?: number }
  | { kind: 'buy_facedown_expansion'; dockIndex: number }
  | {
      kind: 'pass';
      /** Stored hexagons to give up while passing, each costing its pattern value in points. */
      discardTiles?: number[];
      discardExpansions?: number[];
    };
