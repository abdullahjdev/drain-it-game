/**
 * Daily reward rules. Pure TypeScript (no React). Days are local calendar
 * days as YYYY-MM-DD strings (see localDay()).
 *
 * - One claim per local calendar day.
 * - Claiming on the day after the last claim continues the streak.
 * - Missing a day resets to day 1. After day 7, restart at day 1.
 */

export type DailyState = {
  /** Day (1-7) of the last claim; 0 = never claimed. */
  streakDay: number;
  lastClaimDate: string | null;
};

export type DailyReward = { kind: 'coins'; amount: number } | { kind: 'bucket'; amount: number };

export const DAILY_REWARDS: readonly DailyReward[] = [
  { kind: 'coins', amount: 100 },
  { kind: 'coins', amount: 150 },
  { kind: 'coins', amount: 200 },
  { kind: 'coins', amount: 250 },
  { kind: 'coins', amount: 300 },
  { kind: 'coins', amount: 400 },
  { kind: 'bucket', amount: 1 },
];

export const EMPTY_DAILY: DailyState = { streakDay: 0, lastClaimDate: null };

/** The calendar day before `day` (YYYY-MM-DD), in local time. */
export function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export type DailyStatus = {
  claimable: boolean;
  /** The day (1-7) you'd claim today, or the one already claimed today. */
  day: number;
  /** Days 1..claimedUpTo show as claimed in the grid. */
  claimedUpTo: number;
  /** "N day streak" for the chip. */
  streak: number;
};

export function dailyStatus(s: DailyState, today: string): DailyStatus {
  if (s.lastClaimDate === today) {
    return { claimable: false, day: s.streakDay, claimedUpTo: s.streakDay, streak: s.streakDay };
  }
  const continues = s.lastClaimDate !== null && s.lastClaimDate === previousDay(today) && s.streakDay < 7;
  if (continues) return { claimable: true, day: s.streakDay + 1, claimedUpTo: s.streakDay, streak: s.streakDay };
  // Never claimed, missed a day, or finished day 7 yesterday: start over.
  return { claimable: true, day: 1, claimedUpTo: 0, streak: 0 };
}

/** Claim today's reward. Returns null if already claimed today. */
export function claimDaily(
  s: DailyState,
  today: string,
  multiplier = 1,
): { state: DailyState; reward: DailyReward } | null {
  const st = dailyStatus(s, today);
  if (!st.claimable) return null;
  const base = DAILY_REWARDS[st.day - 1];
  return {
    state: { streakDay: st.day, lastClaimDate: today },
    reward: { kind: base.kind, amount: base.amount * multiplier },
  };
}
