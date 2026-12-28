export type TileColor = 'blue' | 'yellow' | 'red' | 'black' | 'teal';

/** A ceramic tile that may be any of the 5 colors or a wild Joker tile. */
export type Tile = TileColor | 'joker';

export type FloorItem = Tile | 'first';

/** The two sides of the Crystal Mosaic expansion board. */
export type CrystalVariant = 'crystal_double' | 'crystal_bonus';

export type WallVariant = 'standard' | 'variant' | CrystalVariant;

/** Optional official Azul add-on modules that combine with any board variant. */
export type ExpansionKey = 'joker_tiles' | 'special_factories' | 'double_markers';

export interface GameExpansions {
  jokerTiles?: boolean;
  specialFactories?: boolean;
  doubleScoreMarkers?: boolean;
}

/** One of the 5 official Master Chocolatier Special Factory powers. */
export type SpecialFactory =
  | { kind: 'extra_tile' }
  | { kind: 'magnet'; color: TileColor }
  | { kind: 'keep' }
  | { kind: 'split' }
  | { kind: 'floor_shield' };

export type AIDifficulty = 'apprentice' | 'artisan' | 'master';

export type GameMode = 'solo' | 'pass_and_play' | 'online';

export type GamePhase =
  | 'setup'
  | 'drafting'
  | 'factory_split'
  | 'double_choice'
  | 'wall_choice'
  | 'round_recap'
  | 'game_over';

export type PlayerCount = 2 | 3 | 4;

export interface PatternLine {
  capacity: number; // 1..5
  /** Regular tile color if any non-joker is in the line, 'joker' if joker-only, null if empty. */
  color: Tile | null;
  count: number;
  /** Number of wild Joker tiles sitting on the right end of this line (omitted when 0). */
  jokerCount?: number;
}

export type DraftSource =
  | { kind: 'factory'; index: number }
  | { kind: 'center' };

export type DraftTarget =
  | { kind: 'line'; row: number }
  | { kind: 'floor' };

export interface DraftMove {
  source: DraftSource;
  color: Tile;
  /** When true (and color !== 'joker'), also takes all Joker tiles from the same source. */
  withJokers?: boolean;
  target: DraftTarget;
}

export interface MovePreview {
  tileCount: number;
  jokerCount: number;
  placedOnLine: number;
  overflowToFloor: number;
  discardedOverflow: number;
  takesFirstMarker: boolean;
  completesLine: boolean;
  estimatedWallPoints: number;
  floorPenaltyDelta: number;
  legal: boolean;
  illegalReason?: 'wall_has_color' | 'different_color' | 'line_full' | 'no_wall_col';
}

export interface WallTileScoring {
  playerIndex: number;
  row: number;
  col: number;
  color: Tile;
  horizontalRun: number;
  verticalRun: number;
  points: number;
  /** Set only when a Crystal ×2 space or Double-Score Marker doubled the points. */
  doubled?: true;
  /** Set when a Double-Score Marker of this color was claimed for this placement. */
  doubleMarkerColor?: TileColor;
}

export interface RoundPlayerSummary {
  playerIndex: number;
  startScore: number;
  placements: WallTileScoring[];
  tilePoints: number;
  floorItems: FloorItem[];
  /** Item absorbed at 0 penalty by the Special Factory Floor Shield this round, if any. */
  floorShieldItem?: FloorItem;
  floorPenalty: number;
  endScore: number;
  tookFirstMarker: boolean;
}

export interface RoundRecap {
  round: number;
  summaries: RoundPlayerSummary[];
  triggersGameEnd: boolean;
  nextFirstPlayerIndex: number;
}

export interface FinalBonusBreakdown {
  playerIndex: number;
  wallScore: number;
  completedRows: number;
  rowBonus: number;
  completedCols: number;
  colBonus: number;
  completedColors: TileColor[];
  colorBonus: number;
  totalScore: number;
}

export interface ActionLogEntry {
  id: string;
  round: number;
  actorIndex: number | null;
  kind: 'draft' | 'wall' | 'penalty' | 'round' | 'bonus' | 'tutorial';
  textEn: string;
  textPt: string;
}

export interface PlayerState {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  score: number;
  patternLines: PatternLine[];
  wall: (Tile | null)[][]; // 5x5
  floor: FloorItem[]; // max 7 items
  hasFirstMarker: boolean;
  /** Special Factory 5 (0-penalty shield): 'ready' when empty, or the FloorItem absorbed at 0 penalty. */
  floorShield?: 'ready' | FloorItem;
  /** Double-Score Markers promo: true once this player has used their once-per-game ×2 marker. */
  usedDoubleMarker?: boolean;
}

export interface PendingWallChoice {
  playerIndex: number;
  row: number;
  color: Tile;
  /** Color of an available Double-Score Marker this placement may claim, if unused by the player. */
  doubleMarkerColor?: TileColor;
  legalCols: number[];
  remainingQueue: { playerIndex: number; row: number }[];
  partialSummaries: RoundPlayerSummary[];
}

export interface PendingFactorySplit {
  playerIndex: number;
  factoryIndex: number;
  leftIndex: number;
  rightIndex: number;
  remaining: Tile[];
}

export interface DoubleChoiceOption {
  row: number;
  col: number;
  color: Tile;
  markerColor: TileColor;
  basePoints: number;
  doubledPoints: number;
}

export interface PendingDoubleChoice {
  playerIndex: number;
  options: DoubleChoiceOption[];
  remainingQueue: { playerIndex: number; row: number }[];
  partialSummaries: RoundPlayerSummary[];
}

export interface LastActionHighlight {
  id: number;
  actorIndex: number;
  source: DraftSource;
  color: Tile;
  withJokers?: boolean;
  count: number;
  target: DraftTarget;
  spilledToCenter: Tile[];
  tookFirstMarker: boolean;
}

export interface GameState {
  gameId: string;
  mode: GameMode;
  variant: WallVariant;
  /** Present only when at least one official expansion module is enabled. */
  expansions?: GameExpansions;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  activePlayerIndex: number;
  firstPlayerIndex: number;
  factories: Tile[][];
  /** Parallel to `factories` when Special Factories is enabled: null for a normal coaster. */
  factorySpecials?: (SpecialFactory | null)[];
  /** Available color Double-Score Markers remaining in the shared supply (when enabled). */
  doubleMarkers?: TileColor[];
  center: Tile[];
  centerHasFirstMarker: boolean;
  bag: Tile[];
  lid: Tile[];
  rngState: number;
  coachEnabled: boolean;
  privacyHandoff: boolean;
  awaitingHandoff: boolean;
  tutorialActive: boolean;
  tutorialStep: number;
  dailyKey?: string;
  pendingFactorySplit?: PendingFactorySplit | null;
  pendingDoubleChoice?: PendingDoubleChoice | null;
  pendingWallChoice: PendingWallChoice | null;
  lastRoundRecap: RoundRecap | null;
  finalBonuses: FinalBonusBreakdown[] | null;
  winnerIndices: number[];
  lastAction: LastActionHighlight | null;
  log: ActionLogEntry[];
  actionCounter: number;
}

export interface NewGameOptions {
  mode: GameMode;
  variant: WallVariant;
  expansions?: GameExpansions;
  playerCount: PlayerCount;
  playerNames?: string[];
  aiDifficulty?: AIDifficulty;
  privacyHandoff?: boolean;
  coachEnabled?: boolean;
  seed?: number;
  dailyKey?: string;
  gameId?: string;
}
