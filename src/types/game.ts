export type TileColor = 'blue' | 'yellow' | 'red' | 'black' | 'teal';

export type FloorItem = TileColor | 'first';

/** The two sides of the Crystal Mosaic expansion board. */
export type CrystalVariant = 'crystal_double' | 'crystal_bonus';

export type WallVariant = 'standard' | 'variant' | CrystalVariant;

export type AIDifficulty = 'apprentice' | 'artisan' | 'master';

export type GameMode = 'solo' | 'pass_and_play' | 'online';

export type GamePhase = 'setup' | 'drafting' | 'wall_choice' | 'round_recap' | 'game_over';

export type PlayerCount = 2 | 3 | 4;

export interface PatternLine {
  capacity: number; // 1..5
  color: TileColor | null;
  count: number;
}

export type DraftSource =
  | { kind: 'factory'; index: number }
  | { kind: 'center' };

export type DraftTarget =
  | { kind: 'line'; row: number }
  | { kind: 'floor' };

export interface DraftMove {
  source: DraftSource;
  color: TileColor;
  target: DraftTarget;
}

export interface MovePreview {
  tileCount: number;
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
  color: TileColor;
  horizontalRun: number;
  verticalRun: number;
  points: number;
  /** Set only when the space doubled the points, so other boards keep their existing state shape. */
  doubled?: true;
}

export interface RoundPlayerSummary {
  playerIndex: number;
  startScore: number;
  placements: WallTileScoring[];
  tilePoints: number;
  floorItems: FloorItem[];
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
  wall: (TileColor | null)[][]; // 5x5
  floor: FloorItem[]; // max 7 items
  hasFirstMarker: boolean;
}

export interface PendingWallChoice {
  playerIndex: number;
  row: number;
  color: TileColor;
  legalCols: number[];
  remainingQueue: { playerIndex: number; row: number }[];
  partialSummaries: RoundPlayerSummary[];
}

export interface LastActionHighlight {
  id: number;
  actorIndex: number;
  source: DraftSource;
  color: TileColor;
  count: number;
  target: DraftTarget;
  spilledToCenter: TileColor[];
  tookFirstMarker: boolean;
}

export interface GameState {
  gameId: string;
  mode: GameMode;
  variant: WallVariant;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  activePlayerIndex: number;
  firstPlayerIndex: number;
  factories: TileColor[][];
  center: TileColor[];
  centerHasFirstMarker: boolean;
  bag: TileColor[];
  lid: TileColor[];
  rngState: number;
  coachEnabled: boolean;
  privacyHandoff: boolean;
  awaitingHandoff: boolean;
  tutorialActive: boolean;
  tutorialStep: number;
  dailyKey?: string;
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
  playerCount: PlayerCount;
  playerNames?: string[];
  aiDifficulty?: AIDifficulty;
  privacyHandoff?: boolean;
  coachEnabled?: boolean;
  seed?: number;
  dailyKey?: string;
  gameId?: string;
}
