import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { DraftTarget, GameState, NewGameOptions, Tile } from './types/game';
import { expansionsToKeys } from './engine/constants';
import {
  applyDoubleChoice,
  applyDraftMove,
  applyFactorySplit,
  applyWallColumnChoice,
  continueFromRoundRecap,
  createNewGame,
  createTutorialGame,
  dismissHandoff,
  toggleCoachHints,
} from './engine/gameReducer';
import { chooseAIDoubleChoice, chooseAIFactorySplit, chooseAIWallCol, type CoachAdvice } from './engine/ai';
import { thinkOfAdvice, thinkOfMove } from './engine/thinking';
import { getDailySeed, getTodayKey, previousDayKey } from './engine/daily';
import {
  createSaveId,
  listReplays,
  listSaveSlots,
  loadActiveGame,
  MAX_MANUAL_SLOTS,
  persistActiveGame,
  pushUndoHistory,
  saveReplay,
  upsertSaveSlot,
  type SavedBundle,
  type SavedReplay,
} from './engine/storage';
import { claimFirstDailyResult, getDailyStreak, loadRecords, recordFinishedMatch, type AchievementDef } from './engine/records';
import { recordAction, replayLogFromStates, rewindReplayLog, startReplayLog, type ReplayLog } from './engine/replay';
import { soundFx } from './engine/sound';
import { applyTheme, loadTheme, type ThemeId } from './theme';
import { updatePreferences, usePreferences } from './preferences';
import { EXPANSION_LABELS, toggleLocale, useLocale, WALL_LABELS } from './i18n';
import { useIsLandscapePhone, useIsPhone } from './phoneLayout';
import { draftDuration, useMotionTiming } from './motion';
import { useRoundPlayback } from './useRoundPlayback';
import { useFitTable } from './useFitTable';
import { clearResume, readResume, reloadForUpdate, useUpdateReady } from './appUpdate';
import { signInWithGoogle, signOutGoogle, subscribeAuth } from './firebase/client';
import {
  subscribeUserSaves,
  uploadCloudRecords,
  uploadCloudSave,
  type CloudSaveDoc,
} from './firebase/sync';
import { createTableAuditor, fetchTableStates, type TableWarning } from './firebase/audit';
import { postDailyScore, subscribeMyGroups, type FriendGroup } from './firebase/groups';
import {
  canConfirmMatchEnd,
  canFinalizeUnansweredEnd,
  canStandInForTurn,
  formatRoomCode,
  getSendingMove,
  isProposedEndVerified,
  isRoomMyTurn,
  normalizeRoomCode,
  parseRoomState,
  pushOnlineMove,
  reclaimOwnSeat,
  resolveOnlineMatchEnd,
  standInForAwayPlayer,
  subscribeMyRooms,
  subscribeRoom,
  type OnlineRoom,
  type SendingMove,
} from './firebase/rooms';
import { HomePage } from './components/HomePage';
import { FactoryArea, type SelectedDraft } from './components/FactoryArea';
import { PlayerBoard } from './components/PlayerBoard';
import { OpponentBoard } from './components/OpponentBoard';
import { OpponentStrip } from './components/OpponentStrip';
import { TutorialBanner } from './components/TutorialBanner';
import { TurnBar } from './components/TurnBar';
import { TileFlights, spots } from './components/TileFlights';
import { RoundRecapModal } from './components/RoundRecapModal';
import { FinalScoreModal } from './components/FinalScoreModal';
import { RulesModal } from './components/RulesModal';
import { SetupModal } from './components/SetupModal';
import { SettingsModal } from './components/SettingsModal';
import { RecordsModal } from './components/RecordsModal';
import { SavesModal } from './components/SavesModal';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ReplayModal } from './components/ReplayModal';
import { ReplaceGameModal } from './components/ReplaceGameModal';
import {
  loadSelectedEdition,
  saveSelectedEdition,
  type PlayableEditionId,
} from './editions/registry';
import { createSummerPavilionGame } from './games/summerPavilion/reducer';
import {
  loadActiveSpGame,
  persistActiveSpGame,
  type SpSavedBundle,
} from './games/summerPavilion/storage';
import type { SpGameState, SpNewGameOptions } from './games/summerPavilion/types';
import { createSintraGame } from './games/sintra/reducer';
import {
  loadActiveSintraGame,
  persistActiveSintraGame,
  type SintraSavedBundle,
} from './games/sintra/storage';
import type { SintraGameState, SintraNewGameOptions } from './games/sintra/types';
import { createDuelGame } from './games/duel/reducer';
import {
  loadActiveDuelGame,
  persistActiveDuelGame,
  type DuelSavedBundle,
} from './games/duel/storage';
import type { DuelGameState, DuelNewGameOptions } from './games/duel/types';
import { createQgGame } from './games/queensGarden/reducer';
import {
  loadActiveQgGame,
  persistActiveQgGame,
  type QgSavedBundle,
} from './games/queensGarden/storage';
import type { QgGameState, QgNewGameOptions } from './games/queensGarden/types';

const SummerPavilionApp = React.lazy(() =>
  import('./games/summerPavilion/components/SummerPavilionApp').then((m) => ({ default: m.SummerPavilionApp }))
);
const SpSetupModal = React.lazy(() =>
  import('./games/summerPavilion/components/SpSetupModal').then((m) => ({ default: m.SpSetupModal }))
);
const SpRulesModal = React.lazy(() =>
  import('./games/summerPavilion/components/SpRulesModal').then((m) => ({ default: m.SpRulesModal }))
);
const SintraApp = React.lazy(() =>
  import('./games/sintra/components/SintraApp').then((m) => ({ default: m.SintraApp }))
);
const SintraSetupModal = React.lazy(() =>
  import('./games/sintra/components/SintraSetupModal').then((m) => ({ default: m.SintraSetupModal }))
);
const SintraRulesModal = React.lazy(() =>
  import('./games/sintra/components/SintraRulesModal').then((m) => ({ default: m.SintraRulesModal }))
);
const DuelApp = React.lazy(() =>
  import('./games/duel/components/DuelApp').then((m) => ({ default: m.DuelApp }))
);
const DuelSetupModal = React.lazy(() =>
  import('./games/duel/components/DuelSetupModal').then((m) => ({ default: m.DuelSetupModal }))
);
const DuelRulesModal = React.lazy(() =>
  import('./games/duel/components/DuelRulesModal').then((m) => ({ default: m.DuelRulesModal }))
);
const QgApp = React.lazy(() =>
  import('./games/queensGarden/components/QgApp').then((m) => ({ default: m.QgApp }))
);
const QgSetupModal = React.lazy(() =>
  import('./games/queensGarden/components/QgSetupModal').then((m) => ({ default: m.QgSetupModal }))
);
const QgRulesModal = React.lazy(() =>
  import('./games/queensGarden/components/QgRulesModal').then((m) => ({ default: m.QgRulesModal }))
);

export const App: React.FC = () => {
  const locale = useLocale();
  const pt = locale === 'pt-BR';
  const isLandscapePhone = useIsLandscapePhone();
  const isPhone = useIsPhone() || isLandscapePhone;
  const motionTiming = useMotionTiming();
  const prefs = usePreferences();

  // Initial deep-link check (?table=ABCDEF)
  const [initialInvite] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return normalizeRoomCode(params.get('table') ?? '') ?? '';
  });

  // Friends leaderboard invite (?friends=ABCDEF)
  const [friendsInvite, setFriendsInvite] = useState<string>(
    () => normalizeRoomCode(new URLSearchParams(window.location.search).get('friends') ?? '') ?? ''
  );

  // Edition selection (Classic | Sintra | Summer Pavilion | Duel)
  const [selectedEdition, setSelectedEdition] = useState<PlayableEditionId>(() => loadSelectedEdition());
  const handleSelectEdition = (id: PlayableEditionId) => {
    setSelectedEdition(id);
    saveSelectedEdition(id);
  };

  // Local active match & undo history (Classic)
  const [saveId, setSaveId] = useState<string>(() => loadActiveGame()?.id ?? createSaveId());
  const [localBundle, setLocalBundle] = useState<SavedBundle | null>(() => loadActiveGame()?.bundle ?? null);

  // Local active match & undo history (Summer Pavilion)
  const [spBundle, setSpBundle] = useState<SpSavedBundle | null>(() => loadActiveSpGame());
  const [spSetupOpen, setSpSetupOpen] = useState(false);
  const [spRulesOpen, setSpRulesOpen] = useState(false);

  // Local active match & undo history (Stained Glass of Sintra)
  const [sintraBundle, setSintraBundle] = useState<SintraSavedBundle | null>(() => loadActiveSintraGame());
  const [sintraSetupOpen, setSintraSetupOpen] = useState(false);
  const [sintraRulesOpen, setSintraRulesOpen] = useState(false);

  // Local active match & undo history (Azul Duel)
  const [duelBundle, setDuelBundle] = useState<DuelSavedBundle | null>(() => loadActiveDuelGame());
  const [duelSetupOpen, setDuelSetupOpen] = useState(false);
  const [duelRulesOpen, setDuelRulesOpen] = useState(false);

  // Local active match & undo history (Queen's Garden)
  const [qgBundle, setQgBundle] = useState<QgSavedBundle | null>(() => loadActiveQgGame());
  const [qgSetupOpen, setQgSetupOpen] = useState(false);
  const [qgRulesOpen, setQgRulesOpen] = useState(false);

  // These editions have no save slots, so a match in progress is only replaced after asking
  const [pendingEditionStart, setPendingEditionStart] = useState<{ start: () => void } | null>(null);
  const replaceEditionMatch = (
    bundle: { state: { phase: string; round: number }; history: readonly unknown[] } | null | undefined,
    start: () => void
  ) => {
    if (
      bundle &&
      bundle.state.phase !== 'game_over' &&
      (bundle.history.length > 0 || bundle.state.round > 1)
    ) {
      setPendingEditionStart({ start });
    } else {
      start();
    }
  };

  const handleStartSpGame = (options: SpNewGameOptions) => {
    replaceEditionMatch(spBundle, () => {
      const nextState = createSummerPavilionGame(options);
      persistActiveSpGame(nextState, []);
      setSpBundle({ version: 2, savedAt: Date.now(), state: nextState, history: [] });
      setSelectedEdition('summer_pavilion');
      saveSelectedEdition('summer_pavilion');
      setScreen('summer_pavilion');
    });
  };

  const handleUpdateSpGame = (nextState: SpGameState, nextHistory: SpGameState[]) => {
    persistActiveSpGame(nextState, nextHistory);
    setSpBundle({ version: 2, savedAt: Date.now(), state: nextState, history: nextHistory });
  };

  const handleStartSintraGame = (options: SintraNewGameOptions) => {
    replaceEditionMatch(sintraBundle, () => {
      const nextState = createSintraGame(options);
      persistActiveSintraGame(nextState, []);
      setSintraBundle({ version: 2, savedAt: Date.now(), state: nextState, history: [] });
      setSelectedEdition('sintra');
      saveSelectedEdition('sintra');
      setScreen('sintra');
    });
  };

  const handleUpdateSintraGame = (nextState: SintraGameState, nextHistory: SintraGameState[]) => {
    persistActiveSintraGame(nextState, nextHistory);
    setSintraBundle({ version: 2, savedAt: Date.now(), state: nextState, history: nextHistory });
  };

  const handleStartDuelGame = (options: DuelNewGameOptions) => {
    replaceEditionMatch(duelBundle, () => {
      const nextState = createDuelGame(options);
      persistActiveDuelGame(nextState, []);
      setDuelBundle({ version: 2, savedAt: Date.now(), state: nextState, history: [] });
      setSelectedEdition('duel');
      saveSelectedEdition('duel');
      setScreen('duel');
    });
  };

  const handleUpdateDuelGame = (nextState: DuelGameState, nextHistory: DuelGameState[]) => {
    persistActiveDuelGame(nextState, nextHistory);
    setDuelBundle({ version: 2, savedAt: Date.now(), state: nextState, history: nextHistory });
  };

  const handleStartQgGame = (options: QgNewGameOptions) => {
    replaceEditionMatch(qgBundle, () => {
      const nextState = createQgGame(options);
      persistActiveQgGame(nextState, []);
      setQgBundle({ version: 2, savedAt: Date.now(), state: nextState, history: [] });
      setSelectedEdition('queens_garden');
      saveSelectedEdition('queens_garden');
      setScreen('queens_garden');
    });
  };

  const handleUpdateQgGame = (nextState: QgGameState, nextHistory: QgGameState[]) => {
    persistActiveQgGame(nextState, nextHistory);
    setQgBundle({ version: 2, savedAt: Date.now(), state: nextState, history: nextHistory });
  };

  // After reloading into a new version, go back to the game that was open
  const [resume] = useState(readResume);
  useEffect(clearResume, []);
  const [screen, setScreen] = useState<'home' | 'game' | 'sintra' | 'summer_pavilion' | 'queens_garden' | 'duel'>(() =>
    resume === 'local' && localBundle ? 'game' : 'home'
  );

  // Visual theme & audio
  const [theme, setTheme] = useState<ThemeId>(() => loadTheme());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundFx.isEnabled());

  // Firebase Auth, Cloud Sync, and Online Multiplayer
  const [user, setUser] = useState<User | null>(null);
  const [authNeedsBrowser, setAuthNeedsBrowser] = useState(false);
  const [cloudSaves, setCloudSaves] = useState<CloudSaveDoc[]>([]);
  const [myRooms, setMyRooms] = useState<OnlineRoom[]>([]);
  const [groups, setGroups] = useState<FriendGroup[] | null>(null);
  const [groupsFailed, setGroupsFailed] = useState(false);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() => (resume === 'local' ? null : resume));
  const [activeRoom, setActiveRoom] = useState<OnlineRoom | null>(null);
  const [lastSent, setLastSent] = useState<SendingMove | null>(null);

  // Modals & transient UI
  const [setupOpen, setSetupOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [savesOpen, setSavesOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState<boolean>(() => Boolean(initialInvite));
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(() => Boolean(friendsInvite));
  const [watchedReplay, setWatchedReplay] = useState<SavedReplay | null>(null);
  const [finishedReplay, setFinishedReplay] = useState<SavedReplay | null>(null);
  const [finalModalOpen, setFinalModalOpen] = useState(false);
  const [newAchievements, setNewAchievements] = useState<AchievementDef[]>([]);
  const [selected, setSelected] = useState<SelectedDraft | null>(null);
  const [requestedViewingIndex, setViewingIndex] = useState<number>(0);
  const [isLanding, setIsLanding] = useState(false);
  const [showCoachMove, setShowCoachMove] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState<{ state: GameState; replay?: ReplayLog } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const toastTimerRef = useRef<number | undefined>(undefined);
  const recordedGamesRef = useRef<Set<string>>(new Set());

  const notify = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  // Apply theme on mount & change
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Auth listener & scoped Firestore subscriptions (ONLY after auth resolves!)
  useEffect(() => {
    let unsubSaves: (() => void) | null = null;
    let unsubRooms: (() => void) | null = null;
    let unsubGroups: (() => void) | null = null;

    const unsubAuth = subscribeAuth((nextUser) => {
      setUser(nextUser);
      unsubSaves?.();
      unsubRooms?.();
      unsubGroups?.();
      unsubSaves = null;
      unsubRooms = null;
      unsubGroups = null;
      setGroups(null);
      setGroupsFailed(false);

      if (!nextUser) {
        setCloudSaves([]);
        setMyRooms([]);
        return;
      }

      unsubSaves = subscribeUserSaves(
        nextUser.uid,
        (saves) => setCloudSaves(saves),
        () => {}
      );
      unsubRooms = subscribeMyRooms(
        nextUser.uid,
        (rooms) => setMyRooms(rooms),
        () => {}
      );
      unsubGroups = subscribeMyGroups(nextUser.uid, setGroups, () => setGroupsFailed(true));
    });

    return () => {
      unsubSaves?.();
      unsubRooms?.();
      unsubGroups?.();
      unsubAuth();
    };
  }, []);

  // Subscribe to currently selected online room
  useEffect(() => {
    if (!user || !activeRoomCode) {
      setActiveRoom(null);
      return;
    }
    // Open the board when a table is picked or its match starts, but leave the player
    // wherever they are when later moves arrive.
    let prevStatus: OnlineRoom['status'] | null = null;
    const unsub = subscribeRoom(
      activeRoomCode,
      (room) => {
        setActiveRoom(room);
        const matchStarted = room?.status === 'playing' && (prevStatus === null || prevStatus === 'lobby');
        // After an update, a finished match returns to its result or to the question of confirming it
        const resumedEnding =
          activeRoomCode === resume && prevStatus === null && (room?.status === 'pending_over' || room?.status === 'over');
        if (matchStarted || resumedEnding) {
          setScreen('game');
        }
        prevStatus = room?.status ?? null;
      },
      () => {}
    );
    return () => unsub();
  }, [user, activeRoomCode, resume]);

  // Replay the table's moves through the game rules and warn about any that break them
  const [tableWarnings, setTableWarnings] = useState<TableWarning[]>([]);
  const auditTable = useMemo(() => createTableAuditor(), [user?.uid, activeRoomCode]);
  useEffect(() => {
    setTableWarnings([]);
  }, [auditTable]);
  useEffect(() => {
    if (!activeRoom || activeRoom.code !== activeRoomCode || activeRoom.status === 'lobby') return;
    let current = true;
    // A failed read is retried with the next table update
    auditTable(activeRoom).then(
      (found) => current && setTableWarnings(found),
      () => {}
    );
    return () => {
      current = false;
    };
  }, [auditTable, activeRoom, activeRoomCode]);

  // Resolve the active GameState (either online room or local game)
  const isOnlineGame = Boolean(activeRoom && activeRoom.status !== 'lobby' && activeRoom.stateJson);
  const onlineState = useMemo(
    () => (activeRoom ? parseRoomState(activeRoom) : null),
    [activeRoom]
  );
  // Show the player's own move right away instead of leaving the line empty until the server answers
  const sendingMove = getSendingMove(activeRoom, lastSent);
  const state: GameState | null = isOnlineGame ? sendingMove?.state ?? onlineState : localBundle?.state ?? null;
  // What the table shows: the end-of-round scoring plays on it before the recap opens
  const { shown, frame: playbackFrame, skip: skipPlayback } = useRoundPlayback(state, motionTiming);
  const isScoring = playbackFrame !== null;
  // The requested seat can outlive its game when switching to a table with fewer players
  const viewingIndex = state?.players[requestedViewingIndex]
    ? requestedViewingIndex
    : state?.activePlayerIndex ?? 0;

  // Away timers depend on the clock, not on new data, so re-check them while waiting on others
  const waitingOnOthers = isOnlineGame && (activeRoom?.status === 'playing' || activeRoom?.status === 'pending_over');
  useEffect(() => {
    if (!waitingOnOthers) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [waitingOnOthers, activeRoom]);

  // Persist local game to localStorage (and debounced cloud sync if signed in)
  useEffect(() => {
    if (!localBundle) return;
    persistActiveGame(saveId, localBundle);
  }, [saveId, localBundle]);

  useEffect(() => {
    if (!user || !localBundle || localBundle.state.mode === 'online') return;
    const timer = window.setTimeout(() => {
      const label = localBundle.state.dailyKey
        ? `Daily ${localBundle.state.dailyKey}`
        : `${localBundle.state.players.map((p) => p.name).join(' vs ')}`;
      void uploadCloudSave('active', saveId, label, localBundle.state).catch(() => {});
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [user, saveId, localBundle]);

  // Keep viewing player synced with active turn in local games (or own seat in online games)
  useEffect(() => {
    if (!state || isScoring) return;
    if (isOnlineGame && activeRoom && user) {
      const mySeat = activeRoom.owners.indexOf(user.uid);
      if (isRoomMyTurn(activeRoom, user.uid)) setViewingIndex(activeRoom.turn);
      else if (mySeat >= 0) setViewingIndex(mySeat);
    } else if (!state.players[state.activePlayerIndex]?.isAI) {
      // Let the tiles land before the board switches to the next player
      const landing =
        motionTiming && state.lastAction && !state.awaitingHandoff
          ? draftDuration(motionTiming, state.lastAction.count)
          : 0;
      const next = state.activePlayerIndex;
      setIsLanding(landing > 0);
      const timer = window.setTimeout(() => {
        setViewingIndex(next);
        setIsLanding(false);
      }, landing);
      return () => {
        window.clearTimeout(timer);
        setIsLanding(false);
      };
    }
  }, [state?.activePlayerIndex, state?.round, isOnlineGame, activeRoom?.turn, user?.uid, isScoring]);

  // Sound for each step of the end-of-round scoring
  useEffect(() => {
    if (!playbackFrame) return;
    if (playbackFrame.kind === 'tiles' && playbackFrame.placements.length > 0) {
      soundFx.playWallScore(Math.max(...playbackFrame.placements.map((pl) => pl.points)));
    } else if (playbackFrame.kind !== 'before') {
      soundFx.playFloorDrop();
    }
  }, [playbackFrame]);

  // Record finished match & open Final Score Modal once (for online games, only after opponent confirmation!)
  useEffect(() => {
    if (!state || state.phase !== 'game_over') return;
    if (isOnlineGame && activeRoom?.status !== 'over') return;
    if (recordedGamesRef.current.has(state.gameId)) return;
    recordedGamesRef.current.add(state.gameId);

    const myIdx =
      isOnlineGame && activeRoom && user
        ? Math.max(0, activeRoom.owners.indexOf(user.uid))
        : 0;
    const { newlyUnlocked, store } = recordFinishedMatch(state, myIdx, user?.uid);
    setNewAchievements(newlyUnlocked);
    setFinalModalOpen(true);
    soundFx.playVictory();
    if (user) {
      void uploadCloudRecords(store).catch(() => {});
    }

    const keepReplay = (log: SavedReplay['log'] | null | undefined) => {
      if (!log || log.actions.length === 0) return;
      const replay = { gameId: state.gameId, myIndex: myIdx, log };
      saveReplay(replay);
      setFinishedReplay(replay);
    };
    if (isOnlineGame && activeRoom) {
      fetchTableStates(activeRoom.code).then((states) => keepReplay(replayLogFromStates(states)), () => {});
    } else {
      keepReplay(localBundle?.replay);
    }
  }, [state?.phase, state?.gameId, isOnlineGame, activeRoom?.status, activeRoom, user]);

  // Show friends the first Daily result of today and yesterday, which may have been played offline or signed out
  const postedScoresRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user || !groups || groups.length === 0) return;
    const today = getTodayKey();
    for (const day of [today, previousDayKey(today)]) {
      const result = claimFirstDailyResult(day, user.uid);
      if (!result) continue;
      for (const { code } of groups) {
        const key = `${user.uid}/${code}/${day}`;
        if (postedScoresRef.current.has(key)) continue;
        postedScoresRef.current.add(key);
        // A failed post is tried again the next time this runs
        postDailyScore(code, { day, score: result.myScore, won: result.won }).catch(() =>
          postedScoresRef.current.delete(key)
        );
      }
    }
  }, [user, groups, finalModalOpen]);

  // Automated AI turn execution (local games only)
  useEffect(() => {
    if (screen !== 'game' || isOnlineGame || !state) return;
    const active = state.players[state.activePlayerIndex];
    if (!active?.isAI) return;

    const delay = prefs.motion === 'off' ? 120 : prefs.motion === 'fast' ? 320 : 720;

    if (state.phase === 'drafting') {
      // Think during the pause before the move, so a longer thought does not add to it
      let current = true;
      const pause = new Promise((resolve) => window.setTimeout(resolve, delay));
      void Promise.all([thinkOfMove(state, active.aiDifficulty ?? 'artisan'), pause]).then(([move]) => {
        if (!current || !move) return;
        const next = applyDraftMove(state, move);
        setLocalBundle((prev) =>
          prev ? { state: next, history: prev.history, replay: recordAction(prev.replay, state, next) } : null
        );
        if (move.target.kind === 'floor') soundFx.playFloorDrop();
        else soundFx.playTilePlace(2);
      });
      return () => {
        current = false;
      };
    }

    if (state.phase === 'factory_split' && state.pendingFactorySplit) {
      const timer = window.setTimeout(() => {
        const split = chooseAIFactorySplit(state, state.pendingFactorySplit!);
        const next = applyFactorySplit(state, split);
        setLocalBundle((prev) =>
          prev ? { state: next, history: prev.history, replay: recordAction(prev.replay, state, next) } : null
        );
        soundFx.playTilePlace(1);
      }, delay);
      return () => window.clearTimeout(timer);
    }

    if (state.phase === 'double_choice' && state.pendingDoubleChoice) {
      const timer = window.setTimeout(() => {
        const pending = state.pendingDoubleChoice!;
        const chosenRow = chooseAIDoubleChoice(state, pending.playerIndex, pending.options, false);
        const next = applyDoubleChoice(state, chosenRow);
        setLocalBundle((prev) =>
          prev ? { state: next, history: prev.history, replay: recordAction(prev.replay, state, next) } : null
        );
        soundFx.playWallScore(3);
      }, delay);
      return () => window.clearTimeout(timer);
    }

    if (state.phase === 'wall_choice' && state.pendingWallChoice) {
      const timer = window.setTimeout(() => {
        const pending = state.pendingWallChoice!;
        const line = state.players[pending.playerIndex].patternLines[pending.row];
        const isJoker = (line.jokerCount ?? 0) > 0 || pending.color === 'joker';
        const col = chooseAIWallCol(
          state,
          pending.playerIndex,
          pending.row,
          pending.color,
          pending.legalCols,
          active.aiDifficulty ?? 'artisan',
          isJoker
        );
        const next = applyWallColumnChoice(state, col);
        setLocalBundle((prev) =>
          prev ? { state: next, history: prev.history, replay: recordAction(prev.replay, state, next) } : null
        );
        soundFx.playWallScore(2);
      }, delay);
      return () => window.clearTimeout(timer);
    }
  }, [screen, isOnlineGame, state, prefs.motion]);

  // Sign-In handler
  const handleSignIn = async () => {
    const res = await signInWithGoogle();
    if (res.ok) {
      setAuthNeedsBrowser(false);
      notify(pt ? `Bem-vindo, ${res.user.displayName?.split(' ')[0] || ''}!` : `Signed in as ${res.user.displayName?.split(' ')[0] || 'Artisan'}!`);
    } else {
      if (res.needsBrowserOpen) setAuthNeedsBrowser(true);
      notify(
        pt
          ? 'Não foi possível abrir o login aqui. Tente abrir no navegador.'
          : 'Could not complete popup sign-in here. Try "Open in Browser to Sign In".'
      );
    }
  };

  // Start match helpers. Returns false when the player must first decide what happens to their current match.
  const startLocalState = (nextState: GameState, replay?: ReplayLog): boolean => {
    const current = localBundle?.state;
    if (current && current.phase !== 'game_over' && current.actionCounter > 1) {
      setPendingStart({ state: nextState, replay });
      return false;
    }
    replaceLocalGame(nextState, replay);
    return true;
  };

  const handleSaveAndReplace = () => {
    if (!localBundle || !pendingStart) return;
    const current = localBundle.state;
    const id = createSaveId();
    upsertSaveSlot({
      id,
      name: `${pt ? 'Rodada' : 'Round'} ${current.round} · ${current.players.map((p) => p.name).join(', ')}`.slice(0, 60),
      kind: 'manual',
      savedAt: Date.now(),
      bundle: { state: current, history: [], replay: localBundle.replay },
    });
    // Storage can be full or blocked: keep the current match unless the save really landed
    if (!listSaveSlots().some((s) => s.id === id)) {
      notify(pt ? 'Não foi possível salvar a partida atual.' : 'Could not save your current match.');
      return;
    }
    replaceLocalGame(pendingStart.state, pendingStart.replay);
    notify(pt ? 'Partida anterior salva em Jogos Salvos.' : 'Previous match saved under Saves.');
  };

  const replaceLocalGame = (nextState: GameState, replay = startReplayLog(nextState)) => {
    setPendingStart(null);
    setActiveRoomCode(null);
    setActiveRoom(null);
    setSaveId(createSaveId());
    setLocalBundle({ state: nextState, history: [], replay });
    setSelected(null);
    setShowCoachMove(false);
    setViewingIndex(0);
    setFinalModalOpen(false);
    setScreen('game');
    soundFx.playTilePlace(3);
  };

  const handleStartNew = (options: NewGameOptions) => {
    startLocalState(createNewGame(options));
  };

  const handleStartTutorial = () => {
    startLocalState(createTutorialGame());
  };

  const handleStartDaily = () => {
    const today = getTodayKey();
    startLocalState(
      createNewGame({
        mode: 'solo',
        variant: 'standard',
        playerCount: 2,
        aiDifficulty: 'artisan',
        coachEnabled: false,
        seed: getDailySeed(today),
        dailyKey: today,
        gameId: `daily-${today}-${Date.now().toString(36)}`,
      })
    );
  };

  // Commit a player action (local or online)
  const commitNextState = async (next: GameState, recordUndo = true) => {
    setSelected(null);
    setShowCoachMove(false);

    if (isOnlineGame && activeRoom) {
      const sent: SendingMove = { code: activeRoom.code, moves: activeRoom.moves, state: next };
      // A match end is only a proposal until another player confirms it, so it is not shown early
      if (next.phase !== 'game_over') setLastSent(sent);
      try {
        await pushOnlineMove(sent.code, sent.moves, next);
      } catch (err) {
        setLastSent((current) => (current === sent ? null : current));
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'STALE_MOVE') {
          notify(pt ? 'A mesa foi atualizada — tente novamente.' : 'Table updated — please retry your move.');
        } else {
          notify(
            pt
              ? 'Sua jogada não foi enviada e foi desfeita. Verifique a conexão e tente novamente.'
              : 'Your move could not be sent, so it was taken back. Check your connection and try again.'
          );
        }
      }
      return;
    }

    setLocalBundle((prev) => {
      if (!prev) return { state: next, history: [] };
      return {
        state: next,
        history: recordUndo ? pushUndoHistory(prev.history, prev.state) : prev.history,
        replay: recordAction(prev.replay, prev.state, next),
      };
    });
  };

  // Determine whether the local user is allowed to act right now
  const canInteractNow = useMemo(() => {
    if (!state) return false;
    if (state.awaitingHandoff) return false;
    const active = state.players[state.activePlayerIndex];
    if (!active || active.isAI) return false;
    if (isOnlineGame) {
      if (!activeRoom || !user || sendingMove) return false;
      return isRoomMyTurn(activeRoom, user.uid);
    }
    return true;
  }, [state, isOnlineGame, activeRoom, user, sendingMove]);

  // Coach suggestion for active human player
  const coachActive = Boolean(state?.coachEnabled && canInteractNow && state.phase === 'drafting');
  const [coachThought, setCoachThought] = useState<{ state: GameState; advice: CoachAdvice | null } | null>(null);
  useEffect(() => {
    if (!state || !coachActive) return;
    let current = true;
    void thinkOfAdvice(state).then((advice) => current && setCoachThought({ state, advice }));
    return () => {
      current = false;
    };
  }, [state, coachActive]);
  // Advice for an earlier position must never show on the current one
  const coachAdvice = coachActive && coachThought?.state === state ? coachThought.advice : null;

  const handleSelectTile = (draft: SelectedDraft | null) => {
    setSelected(draft);
    if (draft) {
      soundFx.playTileSelect();
      if (state) setViewingIndex(state.activePlayerIndex);
    }
  };

  const handleToggleWithJokers = () => {
    if (!state || !selected || selected.color === 'joker') return;
    const pool =
      selected.source.kind === 'factory' ? state.factories[selected.source.index] ?? [] : state.center;
    const jokersHere = pool.filter((t) => t === 'joker').length;
    if (jokersHere === 0) return;
    const regCount = pool.filter((t) => t === selected.color).length;
    soundFx.playTileSelect();
    if (selected.withJokers) {
      setSelected({ source: selected.source, color: selected.color, count: regCount });
    } else {
      setSelected({
        source: selected.source,
        color: selected.color,
        withJokers: true,
        count: regCount + jokersHere,
        jokerCount: jokersHere,
      });
    }
  };

  const handlePlaceTarget = (target: DraftTarget) => {
    if (!state || !selected || !canInteractNow) return;
    const next = applyDraftMove(state, {
      source: selected.source,
      color: selected.color,
      ...(selected.withJokers && { withJokers: true }),
      target,
    });
    if (next === state) return;

    if (next.phase === 'round_recap' && !motionTiming) {
      soundFx.playWallScore(4);
    } else if (target.kind === 'floor') {
      soundFx.playFloorDrop();
    } else {
      soundFx.playTilePlace(selected.count);
    }
    void commitNextState(next, true);
  };

  const handleApplyFactorySplit = (assignment: Partial<Record<Tile, 'left' | 'right'>>) => {
    if (!state || !canInteractNow) return;
    const next = applyFactorySplit(state, assignment);
    if (next === state) return;
    soundFx.playTilePlace(2);
    void commitNextState(next, true);
  };

  const handleApplyDoubleChoice = (row: number | null) => {
    if (!state || !canInteractNow) return;
    const next = applyDoubleChoice(state, row);
    if (next === state) return;
    soundFx.playWallScore(row !== null ? 5 : 2);
    void commitNextState(next, true);
  };

  const handleChooseWallCol = (col: number, useDouble = false) => {
    if (!state || !canInteractNow) return;
    const next = applyWallColumnChoice(state, col, useDouble);
    if (next === state) return;
    soundFx.playWallScore(useDouble ? 5 : 3);
    void commitNextState(next, true);
  };

  const handleContinueRecap = () => {
    if (!state) return;
    const next = continueFromRoundRecap(state);
    soundFx.playTilePlace(2);
    void commitNextState(next, false);
  };

  const handleUndo = () => {
    if (isOnlineGame || !localBundle || localBundle.history.length === 0) return;
    const prevState = localBundle.history[localBundle.history.length - 1];
    setLocalBundle({
      state: prevState,
      history: localBundle.history.slice(0, -1),
      replay: rewindReplayLog(localBundle.replay, prevState),
    });
    setSelected(null);
    soundFx.playTileSelect();
  };

  // After a reload the finished match's replay comes from this device's storage
  const finalReplay = useMemo(() => {
    if (!state || state.phase !== 'game_over') return null;
    return finishedReplay?.gameId === state.gameId
      ? finishedReplay
      : listReplays().find((r) => r.gameId === state.gameId) ?? null;
  }, [state?.phase, state?.gameId, finishedReplay]);

  const canUndo = !isOnlineGame && !isScoring && Boolean(localBundle && localBundle.history.length > 0);

  // Away stand-in controls for Online Tables
  const showStandIn = Boolean(
    isOnlineGame && activeRoom && user && canStandInForTurn(activeRoom, user.uid, now)
  );
  const showReclaim = Boolean(
    isOnlineGame &&
      activeRoom &&
      activeRoom.status === 'playing' &&
      user &&
      activeRoom.owners.includes(user.uid) &&
      activeRoom.seats[activeRoom.owners.indexOf(user.uid)] !== user.uid
  );

  const canFinalize = Boolean(
    isOnlineGame && activeRoom && user && canFinalizeUnansweredEnd(activeRoom, user.uid, now)
  );
  const canDispute = useMemo(() => Boolean(activeRoom && !isProposedEndVerified(activeRoom)), [activeRoom]);

  const runRoomAction = (action: Promise<void>) => {
    action.catch(() =>
      notify(pt ? 'Não foi possível atualizar a mesa. Tente novamente.' : 'Could not update the table. Please try again.')
    );
  };

  const isGameScreen = screen === 'game' && Boolean(state && shown);
  const fitsScreen = isPhone && prefs.phoneView !== 'scroll' && isGameScreen;
  const wantsOpponent = fitsScreen && prefs.phoneView === 'both' && !state?.awaitingHandoff;
  const screenRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLElement>(null);
  const showsOpponent = useFitTable(screenRef, tableRef, fitsScreen, wantsOpponent);

  // The second board on phones follows whoever is playing, or the player card that was tapped
  const [watchedIndex, setWatchedIndex] = useState(1);
  useEffect(() => {
    if (state && state.activePlayerIndex !== viewingIndex) setWatchedIndex(state.activePlayerIndex);
  }, [state?.activePlayerIndex, viewingIndex]);
  const opponentIndex = state
    ? [watchedIndex, state.lastAction?.actorIndex ?? -1, (viewingIndex + 1) % state.players.length].find(
        (idx) => idx !== viewingIndex && state.players[idx]
      ) ?? 0
    : 0;
  const opponentBoard = wantsOpponent && shown && <OpponentBoard state={shown} playerIndex={opponentIndex} />;

  // A new version replaces the page right away on the home screen, and on request during a game
  const updateReady = useUpdateReady();
  const isAnyGameActive =
    isGameScreen ||
    (screen === 'summer_pavilion' && Boolean(spBundle)) ||
    (screen === 'sintra' && Boolean(sintraBundle)) ||
    (screen === 'queens_garden' && Boolean(qgBundle)) ||
    (screen === 'duel' && Boolean(duelBundle));
  // Checked after every render on purpose: closing a dialog must also let the update through
  useEffect(() => {
    if (updateReady && !isAnyGameActive && !document.querySelector('dialog[open]')) reloadForUpdate(null);
  });

  // Player cards and online table buttons
  const statusRow = state && shown && (
    <div
      className={`flex items-center justify-between gap-2 flex-wrap ${
        wantsOpponent && shown.players.length === 2 ? 'cards-if-one-board' : ''
      }`}
    >
      <OpponentStrip
        state={shown}
        compact={isPhone}
        viewingIndex={showsOpponent ? opponentIndex : viewingIndex}
        onSelectPlayer={(idx) => {
          if (!showsOpponent) setViewingIndex(idx);
          else if (idx !== viewingIndex) setWatchedIndex(idx);
        }}
      />

      <div className="flex items-center gap-2 flex-wrap empty:hidden">
        {showStandIn && activeRoom && (
          <button
            type="button"
            onClick={() => runRoomAction(standInForAwayPlayer(activeRoom.code))}
            className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Jogar no lugar do jogador ausente' : 'Stand in for away player'}
          </button>
        )}
        {showReclaim && activeRoom && (
          <button
            type="button"
            onClick={() => runRoomAction(reclaimOwnSeat(activeRoom.code))}
            className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            {pt ? 'Retomar meu lugar' : 'Reclaim my seat'}
          </button>
        )}
        {isOnlineGame && activeRoom && user && canConfirmMatchEnd(activeRoom, user.uid) && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => runRoomAction(resolveOnlineMatchEnd(activeRoom.code, true))}
              className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer bg-emerald-500 text-slate-950"
            >
              ✓ {pt ? 'Confirmar Fim da Partida' : 'Confirm Match Result'}
            </button>
            {canDispute && (
              <button
                type="button"
                onClick={() => runRoomAction(resolveOnlineMatchEnd(activeRoom.code, false))}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-400/50 text-rose-300 cursor-pointer"
              >
                {pt ? 'Contestar' : 'Dispute'}
              </button>
            )}
          </div>
        )}
        {canFinalize && activeRoom && (
          <button
            type="button"
            onClick={() => runRoomAction(resolveOnlineMatchEnd(activeRoom.code, true))}
            className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer bg-emerald-500 text-slate-950"
          >
            ✓ {pt ? 'Ninguém respondeu — Encerrar Partida' : 'No answer — Finish Match'}
          </button>
        )}
        {isOnlineGame && activeRoom?.status === 'pending_over' && user && !canFinalize && !canConfirmMatchEnd(activeRoom, user.uid) && (
          <span className="text-xs font-semibold px-3 py-1.5 rounded-xl" style={{ background: 'var(--bg-surface-alt)', color: 'var(--text-secondary)' }}>
            ⏳ {pt ? 'Aguardando outro jogador confirmar o placar…' : 'Waiting for another player to confirm final scores…'}
          </span>
        )}
        {state.phase === 'game_over' && (!isOnlineGame || activeRoom?.status === 'over') && (
          <button
            type="button"
            onClick={() => setFinalModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
          >
            🏆 {pt ? 'Ver Placar Final' : 'View Final Scores'}
          </button>
        )}
      </div>
    </div>
  );

  // Render Home Screen, Summer Pavilion, or Classic Game
  return (
    <div
      ref={screenRef}
      className={`flex flex-col ${fitsScreen ? 'fixed inset-x-0 top-0' : 'min-h-[100dvh]'} ${
        isPhone && isGameScreen ? 'touch-manipulation' : ''
      }`}
    >
      {screen === 'summer_pavilion' && spBundle ? (
        <React.Suspense fallback={null}>
          <SummerPavilionApp
            state={spBundle.state}
            history={spBundle.history}
            paused={settingsOpen || pendingEditionStart !== null}
            onUpdateState={handleUpdateSpGame}
            onStartNewGame={handleStartSpGame}
            onBackHome={() => setScreen('home')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </React.Suspense>
      ) : screen === 'sintra' && sintraBundle ? (
        <React.Suspense fallback={null}>
          <SintraApp
            state={sintraBundle.state}
            history={sintraBundle.history}
            paused={settingsOpen || pendingEditionStart !== null}
            onUpdateState={handleUpdateSintraGame}
            onStartNewGame={handleStartSintraGame}
            onBackHome={() => setScreen('home')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </React.Suspense>
      ) : screen === 'duel' && duelBundle ? (
        <React.Suspense fallback={null}>
          <DuelApp
            state={duelBundle.state}
            history={duelBundle.history}
            paused={settingsOpen || pendingEditionStart !== null}
            onUpdateState={handleUpdateDuelGame}
            onStartNewGame={handleStartDuelGame}
            onBackHome={() => setScreen('home')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </React.Suspense>
      ) : screen === 'queens_garden' && qgBundle ? (
        <React.Suspense fallback={null}>
          <QgApp
            state={qgBundle.state}
            history={qgBundle.history}
            paused={settingsOpen || pendingEditionStart !== null}
            onUpdateState={handleUpdateQgGame}
            onStartNewGame={handleStartQgGame}
            onBackHome={() => setScreen('home')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </React.Suspense>
      ) : screen === 'home' || !state || !shown ? (
        <HomePage
          selectedEdition={selectedEdition}
          onSelectEdition={handleSelectEdition}
          activeGame={localBundle?.state ?? null}
          activeSintraGame={sintraBundle?.state ?? null}
          activeSpGame={spBundle?.state ?? null}
          activeQgGame={qgBundle?.state ?? null}
          activeDuelGame={duelBundle?.state ?? null}
          user={user}
          myRooms={myRooms}
          onContinue={() => {
            setActiveRoomCode(null);
            setActiveRoom(null);
            setScreen('game');
          }}
          onContinueSintra={() => setScreen('sintra')}
          onContinueSp={() => setScreen('summer_pavilion')}
          onContinueQg={() => setScreen('queens_garden')}
          onContinueDuel={() => setScreen('duel')}
          onStartTutorial={handleStartTutorial}
          onStartDaily={handleStartDaily}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenSetup={() => setSetupOpen(true)}
          onOpenSintraSetup={() => setSintraSetupOpen(true)}
          onOpenSpSetup={() => setSpSetupOpen(true)}
          onOpenQgSetup={() => setQgSetupOpen(true)}
          onOpenDuelSetup={() => setDuelSetupOpen(true)}
          onOpenOnline={() => setOnlineOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onOpenSintraRules={() => setSintraRulesOpen(true)}
          onOpenSpRules={() => setSpRulesOpen(true)}
          onOpenQgRules={() => setQgRulesOpen(true)}
          onOpenDuelRules={() => setDuelRulesOpen(true)}
          onOpenSaves={() => setSavesOpen(true)}
          onOpenRecords={() => setRecordsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : (
        <>
          {/* Compact Adaptive Top Bar */}
          <header
            className={`shrink-0 sticky top-0 z-30 border-b backdrop-blur-md ${isPhone ? 'px-2' : 'px-3 sm:px-5 py-2'}`}
            style={{
              background: 'color-mix(in srgb, var(--bg-surface) 90%, transparent)',
              borderColor: 'var(--border-subtle)',
              paddingTop: isPhone ? 'env(safe-area-inset-top, 0px)' : 'max(0.5rem, env(safe-area-inset-top, 0px))',
            }}
          >
            <div className={`max-w-7xl mx-auto flex items-center justify-between gap-2 ${isPhone ? 'phone-header' : 'flex-wrap'}`}>
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setScreen('home')}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold border hover:bg-white/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  aria-label={pt ? 'Voltar ao Início' : 'Back to Home'}
                >
                  ←{isPhone ? '' : pt ? ' Início' : ' Home'}
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display font-bold text-sm sm:text-base" style={{ color: 'var(--text-primary)' }}>
                      {pt ? `Rodada ${state.round}` : `Round ${state.round}`}
                    </span>
                    {state.variant !== 'standard' && (
                      <span
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase"
                        style={{ background: 'var(--bg-slot)', color: 'var(--text-muted)' }}
                      >
                        {WALL_LABELS[pt ? 'pt-BR' : 'en'][state.variant].short}
                      </span>
                    )}
                    {expansionsToKeys(state.expansions).map((key) => (
                      <span
                        key={key}
                        title={EXPANSION_LABELS[locale][key].name}
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                        style={{ background: 'rgba(234, 179, 8, 0.16)', color: 'var(--accent-primary)' }}
                      >
                        {isPhone ? EXPANSION_LABELS[locale][key].icon : `${EXPANSION_LABELS[locale][key].icon} ${EXPANSION_LABELS[locale][key].short}`}
                      </span>
                    ))}
                    {isOnlineGame && activeRoom && (
                      <button
                        type="button"
                        onClick={() => setOnlineOpen(true)}
                        className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full cursor-pointer"
                        style={{ background: 'rgba(56, 189, 248, 0.2)', color: 'var(--accent-secondary)' }}
                      >
                        🌍 {formatRoomCode(activeRoom.code)}
                      </button>
                    )}
                  </div>
                  {isPhone && (
                    <div className="text-[11px] whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      <span data-spot={spots.bag} title={pt ? 'Azulejos restantes na sacola' : 'Tiles remaining in the bag'}>
                        🎒 {shown.bag.length}
                      </span>{' '}
                      <span title={pt ? 'Azulejos descartados na tampa da caixa' : 'Discarded tiles in the box lid'}>
                        📦 {shown.lid.length}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="toolbar flex items-center gap-1.5">
                {canUndo && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    title={pt ? 'Desfazer última jogada' : 'Undo last move'}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border hover:bg-white/10 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    ↩ {isPhone ? '' : pt ? 'Desfazer' : 'Undo'}
                  </button>
                )}

                {!isOnlineGame && (
                  <button
                    type="button"
                    onClick={() =>
                      setLocalBundle((prev) =>
                        prev ? { ...prev, state: toggleCoachHints(prev.state) } : null
                      )
                    }
                    title={pt ? 'Alternar dicas do Treinador' : 'Toggle Coach Hints'}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      state.coachEnabled ? 'ring-1 ring-amber-400' : 'opacity-70'
                    }`}
                    style={{
                      borderColor: state.coachEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    💡 {isPhone ? '' : pt ? 'Dicas' : 'Coach'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRulesOpen(true)}
                  aria-label={pt ? 'Regras' : 'Rules'}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border hover:bg-white/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  📖
                </button>
                <button
                  type="button"
                  onClick={() => setSavesOpen(true)}
                  aria-label={pt ? 'Salvos' : 'Saves'}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border hover:bg-white/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  💾
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label={pt ? 'Configurações' : 'Settings'}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border hover:bg-white/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  ⚙️
                </button>
                <button
                  type="button"
                  onClick={toggleLocale}
                  aria-label="Toggle language"
                  className="px-2 py-1.5 rounded-xl text-[11px] font-bold border hover:bg-white/10 cursor-pointer hidden sm:inline-flex"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  {pt ? 'PT' : 'EN'}
                </button>
              </div>
            </div>
          </header>

          {/* Main Tabletop Area */}
          <main
            ref={tableRef}
            className={`flex-1 w-full max-w-7xl mx-auto ${
              isPhone ? 'phone-table flex flex-col' : 'px-3 sm:px-5 py-3 sm:py-5 pb-8 space-y-3 sm:space-y-4'
            }`}
            onPointerDown={isScoring ? skipPlayback : undefined}
          >
            <TileFlights state={shown} frame={playbackFrame} timing={motionTiming} />
            {updateReady && (
              <div
                role="status"
                className="rounded-xl px-3 py-1 border flex items-center justify-between gap-2 text-xs"
                style={{ background: 'var(--bg-surface-alt)', borderColor: 'var(--accent-primary)' }}
              >
                <span>{pt ? 'Nova versão do jogo disponível.' : 'A new version of the game is ready.'}</span>
                <button
                  type="button"
                  onClick={() => reloadForUpdate(isOnlineGame ? activeRoomCode : 'local')}
                  className="shrink-0 min-h-8 px-2.5 rounded-lg font-bold cursor-pointer"
                  style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                >
                  {pt ? 'Atualizar' : 'Update'}
                </button>
              </div>
            )}
            {!isLandscapePhone && statusRow}
            {!isLandscapePhone && opponentBoard}

            {isOnlineGame && activeRoom && tableWarnings.some((w) => w.uid !== user?.uid) && (
              <div
                role="alert"
                className="rounded-xl px-3.5 py-2.5 border border-rose-500/60 bg-rose-500/15 text-xs sm:text-sm space-y-1"
                style={{ color: 'var(--text-primary)' }}
              >
                <strong>⚠️ {pt ? 'Jogada fora das regras' : 'A move broke the rules'}</strong>
                {tableWarnings
                  .filter((w) => w.uid !== user?.uid)
                  .map((w) => {
                    const name = activeRoom.names[activeRoom.owners.indexOf(w.uid)] ?? '?';
                    return (
                      <p key={`${w.uid}-${w.round}`}>
                        {pt
                          ? `${name} enviou um tabuleiro na Rodada ${w.round} que não segue as regras do jogo. O placar pode não ser válido.`
                          : `${name} sent a board in Round ${w.round} that doesn't follow the game rules. The score may not be valid.`}
                      </p>
                    );
                  })}
              </div>
            )}

            {/* Guided Tutorial Banner */}
            {state.tutorialActive && (
              <TutorialBanner
                state={state}
                hasSelection={selected !== null}
                compact={isPhone}
                onDismiss={() =>
                  setLocalBundle((prev) =>
                    prev ? { ...prev, state: { ...prev.state, tutorialActive: false } } : null
                  )
                }
              />
            )}

            {/* Privacy Handoff Screen (Pass & Play) */}
            {state.awaitingHandoff ? (
              <div className="surface-card rounded-2xl p-8 text-center max-w-md mx-auto my-8 space-y-4 shadow-2xl">
                <div className="text-3xl" aria-hidden="true">🤝</div>
                <h2 className="text-xl font-display font-bold">
                  {pt
                    ? `Passe o aparelho para ${state.players[state.activePlayerIndex].name}`
                    : `Pass the device to ${state.players[state.activePlayerIndex].name}`}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setLocalBundle((prev) => (prev ? { ...prev, state: dismissHandoff(prev.state) } : null))
                  }
                  className="px-6 py-3 rounded-xl font-bold text-sm cursor-pointer shadow-lg"
                  style={{ background: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}
                >
                  {pt ? 'Estou pronto — Mostrar Tabuleiro' : "I'm Ready — Show Board"}
                </button>
              </div>
            ) : (
              /* Core 2-Column Desktop / Stacked Mobile Tabletop Grid */
              <div
                className={
                  isLandscapePhone
                    ? 'flex-1 grid grid-cols-2 gap-2 items-stretch'
                    : isPhone
                      ? 'phone-stack flex-1'
                      : 'grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start'
                }
              >
                {/* Left Column: Factories + Center + Coach + Action Log */}
                <div className={isPhone ? 'phone-stack flex-1' : 'lg:col-span-5 space-y-4'}>
                  {isLandscapePhone && statusRow}
                  {isLandscapePhone && opponentBoard}
                  <FactoryArea
                    state={shown}
                    interactive={canInteractNow && state.phase === 'drafting'}
                    interactiveSplit={canInteractNow && state.phase === 'factory_split'}
                    selected={selected}
                    coachHighlight={
                      showCoachMove && coachAdvice
                        ? {
                            source: coachAdvice.move.source,
                            color: coachAdvice.move.color,
                            withJokers: coachAdvice.move.withJokers,
                          }
                        : null
                    }
                    onSelect={handleSelectTile}
                    onApplySplit={handleApplyFactorySplit}
                    compact={isPhone}
                  />

                  {/* Coach Hint Card */}
                  {coachActive && !isPhone && (
                    <div
                      className="surface-card rounded-2xl p-3.5 space-y-2"
                      style={{ borderColor: showCoachMove ? 'var(--border-strong)' : 'var(--border-subtle)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                          💡 {pt ? 'Treinador Azul' : 'Azul Coach'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCoachMove((v) => !v)}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer hover:bg-white/10"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                        >
                          {showCoachMove
                            ? pt
                              ? 'Ocultar Sugestão'
                              : 'Hide Suggestion'
                            : pt
                              ? 'Sugerir Melhor Jogada'
                              : 'Suggest Best Move'}
                        </button>
                      </div>
                      {showCoachMove ? (
                        <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {coachAdvice ? (pt ? coachAdvice.reasonPt : coachAdvice.reasonEn) : pt ? 'Pensando…' : 'Thinking…'}
                        </p>
                      ) : (
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {selected
                            ? pt
                              ? 'Agora toque em uma Linha de Padrão (ou no Chão) no seu tabuleiro.'
                              : 'Now tap a highlighted Pattern Line (or the Floor) on your board.'
                            : pt
                              ? 'Toque em qualquer cor de uma Fábrica ou do Centro para ver prévia de pontos.'
                              : 'Tap any tile color in a Factory or Center to preview line fit & points.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Chronological Action Log (Desktop & Tablet) */}
                  <div className={`surface-card rounded-2xl p-3.5 ${isPhone ? 'hidden' : ''}`}>
                    <h2 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                      {pt ? 'Registro da Partida' : 'Table Log'}
                    </h2>
                    <ul className="space-y-1.5 max-h-40 overflow-y-auto text-xs pr-1" style={{ color: 'var(--text-secondary)' }}>
                      {state.log.slice(0, 14).map((entry) => (
                        <li key={entry.id} className="leading-snug">
                          <span className="font-mono opacity-55 mr-1.5">R{entry.round}</span>
                          {pt ? entry.textPt : entry.textEn}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Right Column: Active / Inspected Player Board */}
                <div className={isPhone ? 'phone-stack' : 'lg:col-span-7 space-y-3'}>
                  {state.phase !== 'game_over' && !(isPhone && state.tutorialActive) && (
                    <TurnBar
                      state={state}
                      canInteract={canInteractNow}
                      viewingIndex={viewingIndex}
                      landing={isLanding}
                      selected={selected}
                      coach={
                        isPhone && coachActive
                          ? {
                              advice: coachAdvice,
                              revealed: showCoachMove,
                              onToggle: () => setShowCoachMove((v) => !v),
                            }
                          : null
                      }
                      onToggleWithJokers={handleToggleWithJokers}
                      onCancelSelection={() => setSelected(null)}
                      onViewActive={() => setViewingIndex(state.activePlayerIndex)}
                    />
                  )}

                  <PlayerBoard
                    state={shown}
                    player={shown.players[viewingIndex] ?? shown.players[0]}
                    playerIndex={viewingIndex}
                    isActiveTurn={
                      viewingIndex === state.activePlayerIndex &&
                      (state.phase === 'drafting' ||
                        state.phase === 'factory_split' ||
                        state.phase === 'double_choice' ||
                        state.phase === 'wall_choice')
                    }
                    interactive={canInteractNow && viewingIndex === state.activePlayerIndex && state.phase === 'drafting'}
                    canChooseWall={canInteractNow}
                    selected={selected}
                    coachTarget={showCoachMove && coachAdvice ? coachAdvice.move.target : null}
                    onPlaceTarget={handlePlaceTarget}
                    onChooseWallCol={handleChooseWallCol}
                    onChooseDouble={handleApplyDoubleChoice}
                    compact={isPhone}
                    showCorner={wantsOpponent && shown.players.length === 2}
                  />

                  {/* Desktop Live Opponent Boards (all other players visible simultaneously) */}
                  {!isPhone && shown.players.length > 1 && (() => {
                    const otherIndices = shown.players
                      .map((_, i) => i)
                      .filter((i) => i !== viewingIndex);
                    const multi = otherIndices.length > 1;
                    return (
                      <section
                        aria-label={
                          multi
                            ? pt
                              ? 'Tabuleiros dos outros jogadores'
                              : "Other players' boards"
                            : pt
                              ? 'Tabuleiro do adversário'
                              : "Opponent's board"
                        }
                        className="space-y-2 pt-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 px-0.5">
                          <h2
                            className="text-xs font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {multi
                              ? pt
                                ? 'Outros Tabuleiros'
                                : "Other Players' Boards"
                              : pt
                                ? 'Tabuleiro do Adversário'
                                : "Opponent's Board"}
                          </h2>
                          <button
                            type="button"
                            aria-expanded={prefs.showDesktopOpponents}
                            onClick={() => updatePreferences({ showDesktopOpponents: !prefs.showDesktopOpponents })}
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-lg border hover:bg-white/10 cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                          >
                            {prefs.showDesktopOpponents
                              ? pt
                                ? 'Ocultar'
                                : 'Hide'
                              : pt
                                ? 'Mostrar'
                                : 'Show'}
                          </button>
                        </div>
                        {prefs.showDesktopOpponents && (
                          <div className={`grid gap-3 ${multi ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                            {otherIndices.map((idx) => (
                              <OpponentBoard
                                key={shown.players[idx].id}
                                state={shown}
                                playerIndex={idx}
                                desktop
                                onInspect={() => setViewingIndex(idx)}
                              />
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  })()}
                </div>
              </div>
            )}
          </main>

          {/* Round Recap Modal */}
          {!isScoring && (
            <RoundRecapModal
              state={state}
              canContinue={!isOnlineGame || canInteractNow}
              onContinue={handleContinueRecap}
            />
          )}

          {/* Final Score Modal */}
          <FinalScoreModal
            open={finalModalOpen}
            state={state}
            newAchievements={newAchievements}
            onClose={() => setFinalModalOpen(false)}
            onPlayAgain={() => {
              setFinalModalOpen(false);
              if (state.dailyKey) handleStartDaily();
              else setSetupOpen(true);
            }}
            onWatchReplay={finalReplay ? () => setWatchedReplay(finalReplay) : undefined}
            onOpenLeaderboard={state.dailyKey ? () => setLeaderboardOpen(true) : undefined}
            onGoHome={() => {
              setFinalModalOpen(false);
              setScreen('home');
            }}
          />
        </>
      )}

      {/* Shared Global Modals */}
      <SetupModal open={setupOpen} onClose={() => setSetupOpen(false)} onStart={handleStartNew} />
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onChangeTheme={(next) => {
          setTheme(next);
          applyTheme(next);
        }}
        soundEnabled={soundEnabled}
        onToggleSound={(next) => {
          setSoundEnabled(next);
          soundFx.setEnabled(next);
        }}
      />
      <RecordsModal open={recordsOpen} onClose={() => setRecordsOpen(false)} onWatchReplay={setWatchedReplay} />
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => {
          setLeaderboardOpen(false);
          if (friendsInvite) {
            // Otherwise every reload would open the invite again
            setFriendsInvite('');
            const url = new URL(window.location.href);
            url.searchParams.delete('friends');
            window.history.replaceState(null, '', url);
          }
        }}
        user={user}
        groups={groups}
        unavailable={groupsFailed}
        initialInviteCode={friendsInvite}
        authNeedsBrowser={authNeedsBrowser}
        playedToday={getDailyStreak(loadRecords().matches, getTodayKey()).playedToday}
        onSignIn={handleSignIn}
        onPlayDaily={() => {
          setLeaderboardOpen(false);
          setFinalModalOpen(false);
          handleStartDaily();
        }}
      />
      <ReplayModal replay={watchedReplay} onClose={() => setWatchedReplay(null)} />
      <SavesModal
        open={savesOpen}
        onClose={() => setSavesOpen(false)}
        currentBundle={localBundle}
        user={user}
        cloudSaves={cloudSaves}
        authNeedsBrowser={authNeedsBrowser}
        onSignIn={handleSignIn}
        onSignOut={async () => {
          await signOutGoogle();
          notify(pt ? 'Você saiu da sua conta Google.' : 'Signed out.');
        }}
        onLoadGame={(loaded, replay) => {
          if (startLocalState(loaded, replay)) notify(pt ? 'Partida carregada!' : 'Match loaded!');
        }}
        onNotify={notify}
      />
      <ReplaceGameModal
        open={pendingStart !== null}
        canSave={pendingStart !== null && listSaveSlots().length < MAX_MANUAL_SLOTS}
        onSaveAndStart={handleSaveAndReplace}
        onStartWithoutSaving={() => pendingStart && replaceLocalGame(pendingStart.state, pendingStart.replay)}
        onClose={() => setPendingStart(null)}
      />
      <ReplaceGameModal
        open={pendingEditionStart !== null}
        canSave={false}
        onStartWithoutSaving={() => {
          pendingEditionStart?.start();
          setPendingEditionStart(null);
        }}
        onClose={() => setPendingEditionStart(null)}
      />
      <OnlineLobbyModal
        open={onlineOpen}
        onClose={() => setOnlineOpen(false)}
        user={user}
        myRooms={myRooms}
        activeRoom={activeRoom}
        initialInviteCode={initialInvite}
        authNeedsBrowser={authNeedsBrowser}
        onSignIn={handleSignIn}
        onSelectRoom={(code) => {
          setActiveRoomCode(code);
          const found = myRooms.find((r) => r.code === code);
          if (found && found.status !== 'lobby') {
            setScreen('game');
          }
        }}
        onNotify={notify}
      />
      <React.Suspense fallback={null}>
        {spSetupOpen && (
          <SpSetupModal
            open={spSetupOpen}
            onClose={() => setSpSetupOpen(false)}
            onStart={handleStartSpGame}
          />
        )}
        {spRulesOpen && (
          <SpRulesModal
            open={spRulesOpen}
            onClose={() => setSpRulesOpen(false)}
          />
        )}
        {sintraSetupOpen && (
          <SintraSetupModal
            open={sintraSetupOpen}
            onClose={() => setSintraSetupOpen(false)}
            onStart={handleStartSintraGame}
          />
        )}
        {sintraRulesOpen && (
          <SintraRulesModal
            open={sintraRulesOpen}
            onClose={() => setSintraRulesOpen(false)}
          />
        )}
        {duelSetupOpen && (
          <DuelSetupModal
            open={duelSetupOpen}
            onClose={() => setDuelSetupOpen(false)}
            onStart={handleStartDuelGame}
          />
        )}
        {duelRulesOpen && (
          <DuelRulesModal
            open={duelRulesOpen}
            onClose={() => setDuelRulesOpen(false)}
          />
        )}
        {qgSetupOpen && (
          <QgSetupModal
            open={qgSetupOpen}
            onClose={() => setQgSetupOpen(false)}
            onStart={handleStartQgGame}
          />
        )}
        {qgRulesOpen && (
          <QgRulesModal
            open={qgRulesOpen}
            onClose={() => setQgRulesOpen(false)}
          />
        )}
      </React.Suspense>

      {/* Floating Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-6 left-1/2 z-50 px-4 py-2.5 rounded-2xl border shadow-2xl text-xs sm:text-sm font-semibold animate-toast max-w-[90vw] text-center"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
