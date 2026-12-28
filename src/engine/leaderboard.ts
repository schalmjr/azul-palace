import { previousDayKey } from './daily';

export interface DailyScore {
  uid: string;
  day: string;
  score: number;
  won: boolean;
}

export interface Standing {
  uid: string;
  /** Tied players share a rank. Null until the player has a score. */
  rank: number | null;
  points: number;
  daysPlayed: number;
  /** Whether the player won today's match. Always false in the week table. */
  won: boolean;
}

export const WEEK_DAYS = 7;

/** First day of the seven that end with `today`. Day keys sort as text, so this bounds a query too. */
export function weekStartKey(today: string): string {
  let day = today;
  for (let i = 1; i < WEEK_DAYS; i++) day = previousDayKey(day);
  return day;
}

function rank(members: string[], scores: DailyScore[], showWon: boolean): Standing[] {
  const rows = members.map((uid) => {
    const mine = scores.filter((s) => s.uid === uid);
    return {
      uid,
      points: mine.reduce((sum, s) => sum + s.score, 0),
      daysPlayed: mine.length,
      won: showWon && mine.some((s) => s.won),
    };
  });
  const played = rows.filter((r) => r.daysPlayed > 0).sort((a, b) => b.points - a.points);
  return [
    ...played.map((r) => ({ ...r, rank: played.findIndex((p) => p.points === r.points) + 1 })),
    ...rows.filter((r) => r.daysPlayed === 0).map((r) => ({ ...r, rank: null })),
  ];
}

export function todayStandings(members: string[], scores: DailyScore[], today: string): Standing[] {
  return rank(members, scores.filter((s) => s.day === today), true);
}

/** Points added up over the last seven days, so turning up every day beats one lucky score. */
export function weekStandings(members: string[], scores: DailyScore[], today: string): Standing[] {
  const start = weekStartKey(today);
  return rank(members, scores.filter((s) => s.day >= start && s.day <= today), false);
}
