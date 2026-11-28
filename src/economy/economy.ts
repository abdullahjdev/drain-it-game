/**
 * Economy rules. Pure TypeScript (no React), unit-tested in economy.test.ts.
 */

export const START_COINS = 150;
export const WIN_COINS = 40;
/** HARD levels (every 10th) pay double; 2x / 3x scale with it. */
export const HARD_WIN_COINS = 80;
export const COINS_PER_BUCKET = 5;
export const WIN_MULTIPLIERS = [1, 2, 3] as const;
export type WinMultiplier = (typeof WIN_MULTIPLIERS)[number];

export type BoosterKind = 'bucket' | 'freeze' | 'undo';
export const BOOSTER_PRICES: Record<BoosterKind, number> = { bucket: 200, freeze: 150, undo: 100 };

export const FREE_COINS_AMOUNT = 50;
export const FREE_COINS_PER_DAY = 5;

/** "Continue" after a loss is free (no ad) on the first levels: generous, and no ad is preloaded yet. */
export const FREE_CONTINUE_UP_TO_LEVEL = 3;
export function continueIsFree(levelId: number): boolean {
  return levelId <= FREE_CONTINUE_UP_TO_LEVEL;
}

/** Show an interstitial after every Nth win at or above INTERSTITIAL_FROM_LEVEL. */
export const INTERSTITIAL_EVERY_WINS = 3;
export const INTERSTITIAL_FROM_LEVEL = 4;

/** Base win reward (before the 2x / 3x ad multiplier). */
export function winCoinsFor(level: { hard: boolean }): number {
  return level.hard ? HARD_WIN_COINS : WIN_COINS;
}

/**
 * Stars for a win: 3 if at least half the time is left, 2 if at least 20%,
 * else 1. A level won after a Continue is capped at 1 star.
 */
export function starsFor(timeLeft: number, totalTime: number, usedContinue: boolean): 1 | 2 | 3 {
  if (usedContinue) return 1;
  const f = totalTime > 0 ? timeLeft / totalTime : 0;
  if (f >= 0.5) return 3;
  if (f >= 0.2) return 2;
  return 1;
}

/**
 * Called on every win. Returns the new counter and whether an interstitial is
 * due. Wins below INTERSTITIAL_FROM_LEVEL don't count.
 */
export function countWinForInterstitial(winsCounted: number, levelId: number): { winsCounted: number; due: boolean } {
  if (levelId < INTERSTITIAL_FROM_LEVEL) return { winsCounted, due: false };
  const n = winsCounted + 1;
  return { winsCounted: n, due: n % INTERSTITIAL_EVERY_WINS === 0 };
}

/** Local calendar day as YYYY-MM-DD (the device's time zone, not UTC). */
export function localDay(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Free-coins ad: remaining claims today. */
export function freeCoinsLeft(state: { date: string | null; count: number }, today: string): number {
  const used = state.date === today ? state.count : 0;
  return Math.max(0, FREE_COINS_PER_DAY - used);
}

// ---------------------------------------------------------------- retention

/** Coins for coming back after 1+ calendar day away ("Welcome back!"). */
export const WELCOME_BACK_COINS = 25;
/** App Store rating: asked once, after a 3-star win on this level or later. */
export const REVIEW_FROM_LEVEL = 8;
/** The daily reward starts on the 2nd app open, or once this level is beaten, whichever comes first. */
export const DAILY_AFTER_LEVEL = 3;
/** Streak chip on home shows from this many days. */
export const STREAK_CHIP_FROM = 2;

/** Ask for a rating after this win? (Never after a loss; the caller only asks from home.) */
export function shouldAskReview(win: { level: number; stars: number }, alreadyAsked: boolean): boolean {
  return !alreadyAsked && win.stars === 3 && win.level >= REVIEW_FROM_LEVEL;
}

/** May the daily reward show (popup or badge) yet? Not in the very first session. */
export function dailyUnlocked(launches: number, highestUnlocked: number): boolean {
  return launches >= 2 || highestUnlocked > DAILY_AFTER_LEVEL;
}

/** Whole calendar days between two local days (YYYY-MM-DD); negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const d = (s: string) => {
    const [y, m, day] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, day) / 86_400_000;
  };
  return Math.round(d(to) - d(from));
}

/** "Welcome back!" when the last open was 1+ calendar day ago (never on a first launch). */
export function isWelcomeBack(lastOpenDay: string | null, today: string): boolean {
  return lastOpenDay !== null && daysBetween(lastOpenDay, today) >= 1;
}
