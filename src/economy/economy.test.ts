import { describe, expect, it } from 'vitest';

import { claimDaily, dailyStatus, EMPTY_DAILY, previousDay, type DailyState } from './daily';
import { continueIsFree, countWinForInterstitial, dailyUnlocked, daysBetween, freeCoinsLeft, isWelcomeBack, localDay, shouldAskReview, starsFor, winCoinsFor } from './economy';

describe('stars', () => {
  it('3 stars at ≥50% time left, 2 at ≥20%, else 1', () => {
    expect(starsFor(45, 90, false)).toBe(3);
    expect(starsFor(44.9, 90, false)).toBe(2);
    expect(starsFor(18, 90, false)).toBe(2);
    expect(starsFor(17.9, 90, false)).toBe(1);
    expect(starsFor(0, 90, false)).toBe(1);
  });

  it('a win after Continue is capped at 1 star', () => {
    expect(starsFor(80, 90, true)).toBe(1);
  });
});

describe('interstitial cadence', () => {
  it('every 3rd win from level 4 on; lower levels do not count', () => {
    let n = 0;
    const due: number[] = [];
    for (const level of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const r = countWinForInterstitial(n, level);
      n = r.winsCounted;
      if (r.due) due.push(level);
    }
    expect(due).toEqual([6, 9]);
  });
});

describe('localDay / previousDay', () => {
  it('uses the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDay(new Date(2026, 0, 6, 0, 1))).toBe('2026-01-06');
  });

  it('previousDay crosses month and year boundaries', () => {
    expect(previousDay('2026-03-01')).toBe('2026-02-28');
    expect(previousDay('2028-03-01')).toBe('2028-02-29');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });
});

describe('daily reward', () => {
  const claim = (s: DailyState, day: string, mult = 1) => {
    const r = claimDaily(s, day, mult);
    if (!r) throw new Error(`nothing to claim on ${day}`);
    return r;
  };

  it('first launch: day 1 claimable (100 coins)', () => {
    expect(dailyStatus(EMPTY_DAILY, '2026-05-01')).toMatchObject({ claimable: true, day: 1, claimedUpTo: 0 });
    expect(claim(EMPTY_DAILY, '2026-05-01').reward).toEqual({ kind: 'coins', amount: 100 });
  });

  it('one claim per local day', () => {
    const s = claim(EMPTY_DAILY, '2026-05-01').state;
    expect(dailyStatus(s, '2026-05-01')).toMatchObject({ claimable: false, day: 1, claimedUpTo: 1 });
    expect(claimDaily(s, '2026-05-01')).toBeNull();
  });

  it('consecutive days advance; day 7 is a free bucket; then back to day 1', () => {
    let s: DailyState = EMPTY_DAILY;
    const rewards: string[] = [];
    for (let d = 1; d <= 8; d++) {
      const r = claim(s, `2026-05-0${d}`);
      s = r.state;
      rewards.push(`${r.reward.kind}:${r.reward.amount}`);
    }
    expect(rewards).toEqual([
      'coins:100',
      'coins:150',
      'coins:200',
      'coins:250',
      'coins:300',
      'coins:400',
      'bucket:1',
      'coins:100',
    ]);
  });

  it('missing a day resets to day 1', () => {
    let s = claim(EMPTY_DAILY, '2026-05-01').state;
    s = claim(s, '2026-05-02').state;
    expect(dailyStatus(s, '2026-05-04')).toMatchObject({ claimable: true, day: 1, streak: 0 });
  });

  it('2x doubles the reward (coins and the day-7 bucket)', () => {
    expect(claim(EMPTY_DAILY, '2026-05-01', 2).reward).toEqual({ kind: 'coins', amount: 200 });
    const day6: DailyState = { streakDay: 6, lastClaimDate: '2026-05-06' };
    expect(claim(day6, '2026-05-07', 2).reward).toEqual({ kind: 'bucket', amount: 2 });
  });
});

describe('free coins', () => {
  it('max 5 per day, resets the next day', () => {
    expect(freeCoinsLeft({ date: null, count: 0 }, '2026-05-01')).toBe(5);
    expect(freeCoinsLeft({ date: '2026-05-01', count: 5 }, '2026-05-01')).toBe(0);
    expect(freeCoinsLeft({ date: '2026-05-01', count: 5 }, '2026-05-02')).toBe(5);
  });
});

describe('win reward', () => {
  it('HARD levels pay 80, others 40', () => {
    expect(winCoinsFor({ hard: false })).toBe(40);
    expect(winCoinsFor({ hard: true })).toBe(80);
  });
});

describe('retention', () => {
  it('asks for a rating once, after a 3-star win on level 8+', () => {
    expect(shouldAskReview({ level: 8, stars: 3 }, false)).toBe(true);
    expect(shouldAskReview({ level: 7, stars: 3 }, false)).toBe(false);
    expect(shouldAskReview({ level: 20, stars: 2 }, false)).toBe(false);
    expect(shouldAskReview({ level: 20, stars: 3 }, true)).toBe(false);
  });

  it('daily reward waits for the 2nd open or beating level 3', () => {
    expect(dailyUnlocked(1, 1)).toBe(false);
    expect(dailyUnlocked(1, 3)).toBe(false);
    expect(dailyUnlocked(1, 4)).toBe(true);
    expect(dailyUnlocked(2, 1)).toBe(true);
  });

  it('welcome back after 1+ calendar day', () => {
    expect(isWelcomeBack(null, '2026-09-30')).toBe(false);
    expect(isWelcomeBack('2026-09-30', '2026-09-30')).toBe(false);
    expect(isWelcomeBack('2026-09-29', '2026-09-30')).toBe(true);
    expect(isWelcomeBack('2026-02-28', '2026-03-01')).toBe(true);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // across a DST change
  });
});

describe('continue', () => {
  it('is free (no ad) on levels 1-3 only', () => {
    expect([1, 2, 3, 4, 10].map(continueIsFree)).toEqual([true, true, true, false, false]);
  });
});
