import type { AIDifficulty } from '../../types/game';

/** The 5 translucent stained-glass pane colors (20 each = 100 total). */
export type SintraColor = 'blue' | 'yellow' | 'pink' | 'orange' | 'white';

/** Pattern space on a strip: either a specific color or a gray wild/joker space. */
export type SintraPatternSlot = SintraColor | 'wild';

/** Palace Board side: Side A (4 Ornaments) or Side B (Completed Windows × Color Multiplier). */
export type SintraBoardSide = 'A' | 'B';

export type SintraPhase = 'play' | 'choose_window_pane' | 'handoff' | 'game_over';

export type SintraGameMode = 'solo' | 'pass_and_play';

export interface SintraStripDef {
  id: string;
  sideA: readonly [SintraPatternSlot, SintraPatternSlot, SintraPatternSlot, SintraPatternSlot, SintraPatternSlot];
  sideB: readonly [SintraPatternSlot, SintraPatternSlot, SintraPatternSlot, SintraPatternSlot, SintraPatternSlot];
}

export interface SintraStripState {
  stripId: string;
  sideA: SintraPatternSlot[];
  sideB: SintraPatternSlot[];
  /** Currently facing side (starts on 'A'; flips to 'B' after 1st completion). */
  activeSide: 'A' | 'B';
  /** Placed glass panes on the 5 vertical spaces of the active side. */
  slots: (SintraColor | null)[];
  /** Removed from the board after being completed a 2nd time. */
  removed: boolean;
}

export interface SintraWindowColumn {
  top: SintraColor | null;
  bottom: SintraColor | null;
}

export interface SintraPlayer {
  id: string;
  name: string;
  isAI: boolean;
  aiDifficulty?: AIDifficulty;
  avatar: string;
  accentColor: string;
  /** In-game score (never drops below 0). */
  score: number;
  /** 8 vertical pattern strips (indices 0..7 left-to-right). */
  strips: SintraStripState[];
  /** 8 Palace windows below the strips (indices 0..7). */
  windows: SintraWindowColumn[];
  /** Current column index (0..7) above which the Glazier pawn stands. */
  glazierPos: number;
  /** Position on the Broken Glass track (0..8 -> penalties 0,-1,-2,-4,-6,-8,-11,-14,-18). */
  brokenStep: number;
  /** Total penalty already deducted mid-game from wrapping past -18 (for tie-break & stats). */
  wrappedBrokenPenalty: number;
  /** Whether this player currently holds the Starting Player tile for next round. */
  hasFirstPlayerToken: boolean;
}

export interface SintraPendingWindowChoice {
  playerIndex: number;
  columnIndex: number;
  /** Distinct colors present on the just-completed 5-pane strip. */
  choices: SintraColor[];
  /** All 5 panes on the completed strip (4 will go to tower, 1 to window). */
  completedPanes: SintraColor[];
  roundBonusPoints: number;
}

export interface SintraFinalBreakdown {
  playerId: string;
  inGameScore: number;
  leftoverPaneCount: number;
  leftoverBonus: number;
  brokenGlassPenalty: number;
  totalBrokenLoss: number;
  palaceBonus: number;
  /** Detail for Side A ornaments or Side B multiplier. */
  palaceDetail: string;
  total: number;
}

export interface SintraGameState {
  edition: 'sintra';
  gameId: string;
  mode: SintraGameMode;
  boardSide: SintraBoardSide;
  round: number; // 1..6
  phase: SintraPhase;
  players: SintraPlayer[];
  currentPlayerIndex: number;
  firstPlayerIndex: number;
  /** Remaining round bonus indicator panes: index 0 is current round's bonus color! */
  roundIndicator: SintraColor[];
  /** Factory displays: 5 (2P), 7 (3P), or 9 (4P), up to 4 panes each. */
  factories: SintraColor[][];
  /** Center of the table. */
  center: SintraColor[];
  /** Whether the Starting Player tile is still in the center of the table. */
  centerHasFirstPlayerToken: boolean;
  /** Draw bag. */
  bag: SintraColor[];
  /** Glass Tower discard. */
  tower: SintraColor[];
  /** Set when Side B completes a multi-color strip and needs the player to pick which color stays in the window. */
  pendingWindowChoice?: SintraPendingWindowChoice;
  finalBreakdowns?: SintraFinalBreakdown[];
  winnerIndices: number[];
  coachEnabled: boolean;
  privacyHandoff: boolean;
  rngState: number;
  turnNumber: number;
  log: string[];
}

export interface SintraNewGameOptions {
  mode: SintraGameMode;
  boardSide: SintraBoardSide;
  playerCount: 2 | 3 | 4;
  aiDifficulty: AIDifficulty;
  privacyHandoff: boolean;
  coachEnabled: boolean;
  playerNames?: string[];
  seed?: number;
}

export type SintraMove =
  | {
      kind: 'draft';
      source: 'factory' | 'center';
      factoryIndex?: number;
      color: SintraColor;
      /** Target column index (0..7), or 'floor' ONLY when no reachable strip can accept even 1 pane. */
      targetColumn: number | 'floor';
    }
  | {
      kind: 'reset_glazier';
    };
