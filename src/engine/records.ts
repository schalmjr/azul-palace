import type { AIDifficulty, GameMode, GameState, WallVariant } from '../types/game';
import { countCompletedCols, countCompletedRows, getCompletedColors } from './rules';
import { previousDayKey } from './daily';

export interface MatchRecord {
  id: string;
  playedAt: number;
  mode: GameMode;
  variant: WallVariant;
  playerCount: number;
  aiDifficulty?: AIDifficulty;
  dailyKey?: string;
  /** Google account the match was played or claimed under. Missing when played signed out. */
  uid?: string;
  myScore: number;
  topScore: number;
  won: boolean;
  rounds: number;
  completedRows: number;
  completedCols: number;
  completedColors: number;
  floorPenaltiesTotal: number;
}

export interface AchievementDef {
  id: string;
  icon: string;
  titleEn: string;
  titlePt: string;
  descEn: string;
  descPt: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_match', icon: '🏛️', titleEn: 'First Mosaic', titlePt: 'Primeiro Mosaico', descEn: 'Finish your first game of Azul Palace.', descPt: 'Complete sua primeira partida de Azul Palace.' },
  { id: 'first_win', icon: '👑', titleEn: 'Royal Artisan', titlePt: 'Artesão Real', descEn: 'Win a match in any mode.', descPt: 'Vença uma partida em qualquer modo.' },
  { id: 'score_60', icon: '✨', titleEn: 'Golden Wall', titlePt: 'Parede Dourada', descEn: 'Score 60 or more points in a single game.', descPt: 'Faça 60 ou mais pontos em uma única partida.' },
  { id: 'score_85', icon: '🌟', titleEn: 'Master of Évora', titlePt: 'Mestre de Évora', descEn: 'Score 85 or more points in a single game.', descPt: 'Faça 85 ou mais pontos em uma única partida.' },
  { id: 'score_100', icon: '💎', titleEn: 'Centurion Tiler', titlePt: 'Azulejista Centenário', descEn: 'Break 100 points in a single game.', descPt: 'Ultrapasse 100 pontos em uma única partida.' },
  { id: 'beat_artisan', icon: '🎯', titleEn: 'Rival Outcrafted', titlePt: 'Rival Superado', descEn: 'Defeat the Artisan AI.', descPt: 'Derrote a IA Artesão.' },
  { id: 'beat_master', icon: '🏆', titleEn: 'Grandmaster Tiler', titlePt: 'Grão-Mestre', descEn: 'Defeat the Master AI.', descPt: 'Derrote a IA Mestre.' },
  { id: 'col_complete', icon: '🧱', titleEn: 'Pillar Builder', titlePt: 'Construtor de Pilares', descEn: 'Complete a full vertical column (+7 pts).', descPt: 'Complete uma coluna vertical inteira (+7 pts).' },
  { id: 'two_cols', icon: '🏛️', titleEn: 'Colonnade', titlePt: 'Colunata', descEn: 'Complete 2 or more vertical columns in one game.', descPt: 'Complete 2 ou mais colunas verticais em um jogo.' },
  { id: 'full_color', icon: '💠', titleEn: 'Azulejo Collector', titlePt: 'Colecionador de Azulejos', descEn: 'Place all 5 tiles of one color on your wall (+10 pts).', descPt: 'Coloque todos os 5 azulejos de uma cor na parede (+10 pts).' },
  { id: 'two_colors', icon: '🌈', titleEn: 'Chromatic Royalty', titlePt: 'Realeza Cromática', descEn: 'Complete 2 full color sets in one game.', descPt: 'Complete 2 conjuntos inteiros de cores em um jogo.' },
  { id: 'two_rows', icon: '📐', titleEn: 'Double Horizon', titlePt: 'Horizonte Duplo', descEn: 'Finish with 2 or more completed horizontal rows.', descPt: 'Termine com 2 ou mais linhas horizontais completas.' },
  { id: 'variant_win', icon: '🎨', titleEn: 'Freeform Architect', titlePt: 'Arquiteto Livre', descEn: 'Win a match on the Gray Artisan Variant wall.', descPt: 'Vença uma partida na Parede Cinza (Variante).' },
  { id: 'daily_done', icon: '📅', titleEn: 'Daily Devotion', titlePt: 'Devoção Diária', descEn: 'Complete a Daily Palace Challenge.', descPt: 'Complete um Desafio Diário do Palácio.' },
  { id: 'daily_streak_3', icon: '🔥', titleEn: 'Three-Day Kiln', titlePt: 'Forno de Três Dias', descEn: 'Complete Daily Challenges 3 days in a row.', descPt: 'Complete Desafios Diários 3 dias seguidos.' },
  { id: 'veteran_10', icon: '🎖️', titleEn: 'Palace Keeper', titlePt: 'Guardião do Palácio', descEn: 'Play 10 full matches of Azul Palace.', descPt: 'Jogue 10 partidas completas de Azul Palace.' },
];

export interface RecordsStore {
  matches: MatchRecord[];
  unlocked: Record<string, number>; // achievementId -> timestamp
}

const RECORDS_KEY = 'azul-palace-records-v1';

export function loadRecords(): RecordsStore {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return { matches: [], unlocked: {} };
    const parsed = JSON.parse(raw) as Partial<RecordsStore>;
    return {
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      unlocked: parsed.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : {},
    };
  } catch {
    return { matches: [], unlocked: {} };
  }
}

export function saveRecords(store: RecordsStore): void {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(store));
  } catch {
    // Ignore
  }
}

export function getDailyStreak(matches: MatchRecord[], todayKey: string): { playedToday: boolean; streak: number; todayScore: number | null } {
  const dailyMap = new Map<string, number>();
  for (const m of matches) {
    if (m.dailyKey) {
      const prev = dailyMap.get(m.dailyKey);
      if (prev === undefined || m.myScore > prev) dailyMap.set(m.dailyKey, m.myScore);
    }
  }
  const playedToday = dailyMap.has(todayKey);
  const todayScore = dailyMap.get(todayKey) ?? null;

  let streak = 0;
  let cursor = playedToday ? todayKey : previousDayKey(todayKey);
  while (dailyMap.has(cursor)) {
    streak++;
    cursor = previousDayKey(cursor);
  }

  return { playedToday, streak, todayScore };
}

/**
 * The player's first finished Daily for a day, which is the one friends see: every replay deals the same tiles.
 * A match played signed out is claimed for `uid`, so another account on this device cannot post it too.
 */
export function claimFirstDailyResult(dayKey: string, uid: string): MatchRecord | null {
  const store = loadRecords();
  const mine = store.matches
    .filter((m) => m.dailyKey === dayKey && (!m.uid || m.uid === uid))
    .sort((a, b) => a.playedAt - b.playedAt);
  const first = mine[0];
  if (!first) return null;
  if (!first.uid) {
    first.uid = uid;
    saveRecords(store);
  }
  return first;
}

export function recordFinishedMatch(state: GameState, myIndex = 0, uid?: string): { newlyUnlocked: AchievementDef[]; store: RecordsStore } {
  const store = loadRecords();
  if (store.matches.some((m) => m.id === state.gameId)) {
    return { newlyUnlocked: [], store };
  }

  const me = state.players[myIndex] ?? state.players[0];
  const topScore = Math.max(...state.players.map((p) => p.score));
  const won = state.winnerIndices.includes(myIndex);
  const completedRows = countCompletedRows(me.wall);
  const completedCols = countCompletedCols(me.wall);
  const completedColors = getCompletedColors(me.wall).length;

  const match: MatchRecord = {
    id: state.gameId,
    playedAt: Date.now(),
    mode: state.mode,
    variant: state.variant,
    playerCount: state.players.length,
    aiDifficulty: state.players.find((p) => p.isAI)?.aiDifficulty,
    dailyKey: state.dailyKey,
    ...(uid ? { uid } : {}),
    myScore: me.score,
    topScore,
    won,
    rounds: state.round,
    completedRows,
    completedCols,
    completedColors,
    floorPenaltiesTotal: 0,
  };

  store.matches = [match, ...store.matches].slice(0, 100);

  const newlyUnlocked: AchievementDef[] = [];
  const unlock = (id: string) => {
    if (!store.unlocked[id]) {
      store.unlocked[id] = Date.now();
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  unlock('first_match');
  if (won) unlock('first_win');
  if (me.score >= 60) unlock('score_60');
  if (me.score >= 85) unlock('score_85');
  if (me.score >= 100) unlock('score_100');
  if (won && match.aiDifficulty === 'artisan') unlock('beat_artisan');
  if (won && match.aiDifficulty === 'master') unlock('beat_master');
  if (completedCols >= 1) unlock('col_complete');
  if (completedCols >= 2) unlock('two_cols');
  if (completedColors >= 1) unlock('full_color');
  if (completedColors >= 2) unlock('two_colors');
  if (completedRows >= 2) unlock('two_rows');
  if (won && state.variant === 'variant') unlock('variant_win');
  if (state.dailyKey) {
    unlock('daily_done');
    if (getDailyStreak(store.matches, state.dailyKey).streak >= 3) {
      unlock('daily_streak_3');
    }
  }
  if (store.matches.length >= 10) unlock('veteran_10');

  saveRecords(store);
  return { newlyUnlocked, store };
}
