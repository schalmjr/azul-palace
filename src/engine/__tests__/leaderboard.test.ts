import { beforeEach, describe, expect, it, vi } from 'vitest';
import { todayStandings, weekStandings, weekStartKey } from '../leaderboard';
import { claimFirstDailyResult, loadRecords, saveRecords, type MatchRecord } from '../records';

const score = (uid: string, day: string, points: number, won = false) => ({ uid, day, score: points, won });

describe('friends standings', () => {
  const members = ['ana', 'bia', 'caio', 'duda'];
  const scores = [
    score('ana', '2027-01-02', 40),
    score('bia', '2027-01-02', 55, true),
    score('caio', '2027-01-02', 55),
    score('ana', '2027-01-01', 60, true),
    score('ana', '2026-12-26', 90),
    score('gone', '2027-01-02', 99),
  ];

  it('ranks today, shares ranks on ties, and lists who has not played', () => {
    const rows = todayStandings(members, scores, '2027-01-02');
    expect(rows.map((r) => [r.uid, r.rank, r.points, r.won])).toEqual([
      ['bia', 1, 55, true],
      ['caio', 1, 55, false],
      ['ana', 3, 40, false],
      ['duda', null, 0, false],
    ]);
  });

  it('adds up exactly seven days across a year end', () => {
    expect(weekStartKey('2027-01-02')).toBe('2026-12-27');
    const [first] = weekStandings(members, scores, '2027-01-02');
    expect(first).toMatchObject({ uid: 'ana', rank: 1, points: 100, daysPlayed: 2 });
  });
});

describe('the daily result friends see', () => {
  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
    });
  });
  const match = (id: string, playedAt: number, uid?: string) =>
    ({ id, playedAt, dailyKey: '2027-01-02', myScore: playedAt, ...(uid ? { uid } : {}) }) as MatchRecord;

  it('is the first one finished, not the best', () => {
    saveRecords({ matches: [match('b', 20, 'ana'), match('a', 10, 'ana')], unlocked: {} });
    expect(claimFirstDailyResult('2027-01-02', 'ana')!.id).toBe('a');
    expect(claimFirstDailyResult('2027-01-01', 'ana')).toBeNull();
  });

  it('is never posted by two accounts sharing a device', () => {
    saveRecords({ matches: [match('own', 30, 'bia'), match('signed-out', 10)], unlocked: {} });
    expect(claimFirstDailyResult('2027-01-02', 'ana')!.id).toBe('signed-out');
    expect(loadRecords().matches.find((m) => m.id === 'signed-out')!.uid).toBe('ana');
    expect(claimFirstDailyResult('2027-01-02', 'bia')!.id).toBe('own');
  });
});
