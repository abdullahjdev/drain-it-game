import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { claimDaily as claimDailyRule, EMPTY_DAILY, type DailyReward, type DailyState } from '@/economy/daily';
import {
  countWinForInterstitial,
  FREE_COINS_AMOUNT,
  freeCoinsLeft,
  isWelcomeBack,
  shouldAskReview,
  START_COINS,
  type BoosterKind,
} from '@/economy/economy';
import { persistStorage } from '@/services/storage';

export type Settings = { sound: boolean; music: boolean; vibration: boolean };
/** One-time FTUE / retention flags. */
export type Flags = {
  /** Level 1's finger hint was shown (and the level-1 auto-hint with it). */
  seenTutorial: boolean;
  /** "Full buckets get carried away!" was shown. */
  seenBucketHint: boolean;
  /** The booster spotlight was shown. */
  seenBoosterHint: boolean;
  /** Level 4's free +Bucket was granted. */
  freeBucketGiven: boolean;
  /** The App Store rating prompt was requested. */
  reviewAsked: boolean;
};
export type Inventory = Record<BoosterKind, number>;

type Persisted = {
  coins: number;
  /** Highest level the player may play (1 = fresh install). */
  highestUnlocked: number;
  /** Best stars per level id. */
  stars: Record<number, number>;
  boosters: Inventory;
  daily: DailyState;
  settings: Settings;
  flags: Flags;
  freeCoins: { date: string | null; count: number };
  /** Wins counted toward the next interstitial (levels ≥ 4). */
  winsForInterstitial: number;
  /** Levels whose "Bigger tank!" banner was already shown (6, 21, 51). */
  bigTanksSeen: number[];
  /** App opens so far (the daily reward waits for the 2nd). */
  launches: number;
  /** Local day of the last app open (for "Welcome back!"). */
  lastOpenDay: string | null;
  /** A win earned the rating prompt; asked on home when the popup queue allows (maybe a later open). */
  reviewDue: boolean;
};

type Transient = {
  /** Set when a win unlocks a new level; the map animates that node, then clears it. */
  justUnlocked: number | null;
  /** This app open is a "Welcome back!" (set by recordLaunch). */
  welcomeBack: boolean;
};

type Actions = {
  addCoins: (n: number) => void;
  /** Returns false (and changes nothing) if the player can't afford it. */
  spendCoins: (n: number) => boolean;
  recordWin: (levelId: number, stars: number) => { interstitialDue: boolean };
  /** Takes one from the inventory; false if none. */
  useBooster: (k: BoosterKind) => boolean;
  addBooster: (k: BoosterKind, n?: number) => void;
  claimDaily: (today: string, multiplier: number) => DailyReward | null;
  claimFreeCoins: (today: string) => boolean;
  setSetting: (k: keyof Settings, v: boolean) => void;
  markTutorialSeen: () => void;
  setFlag: (k: keyof Flags) => void;
  /** Once per app open, after hydration. */
  recordLaunch: (today: string) => void;
  clearReviewDue: () => void;
  clearWelcomeBack: () => void;
  markBigTankSeen: (levelId: number) => void;
  clearJustUnlocked: () => void;
  devResetProgress: () => void;
  /** Dev: unlock up to `levelId` (for playtesting tiers). */
  devJumpTo: (levelId: number) => void;
  devResetDaily: () => void;
};

export type ProgressState = Persisted & Transient & Actions;

const INITIAL: Persisted = {
  coins: START_COINS,
  highestUnlocked: 1,
  stars: {},
  boosters: { bucket: 0, freeze: 0, undo: 0 },
  daily: EMPTY_DAILY,
  settings: { sound: true, music: true, vibration: true },
  flags: { seenTutorial: false, seenBucketHint: false, seenBoosterHint: false, freeBucketGiven: false, reviewAsked: false },
  freeCoins: { date: null, count: 0 },
  winsForInterstitial: 0,
  bigTanksSeen: [],
  launches: 0,
  lastOpenDay: null,
  reviewDue: false,
};

export const useProgress = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...INITIAL,
      justUnlocked: null,
      welcomeBack: false,

      addCoins: (n) => set((s) => ({ coins: Math.max(0, s.coins + n) })),
      spendCoins: (n) => {
        if (get().coins < n) return false;
        set((s) => ({ coins: s.coins - n }));
        return true;
      },
      recordWin: (levelId, stars) => {
        const s = get();
        const best = Math.max(s.stars[levelId] ?? 0, stars);
        const next = levelId + 1;
        const unlocked = next > s.highestUnlocked;
        const inter = countWinForInterstitial(s.winsForInterstitial, levelId);
        set({
          stars: { ...s.stars, [levelId]: best },
          highestUnlocked: unlocked ? next : s.highestUnlocked,
          justUnlocked: unlocked ? next : s.justUnlocked,
          winsForInterstitial: inter.winsCounted,
          reviewDue: s.reviewDue || shouldAskReview({ level: levelId, stars }, s.flags.reviewAsked),
        });
        return { interstitialDue: inter.due };
      },
      useBooster: (k) => {
        if (get().boosters[k] <= 0) return false;
        set((s) => ({ boosters: { ...s.boosters, [k]: s.boosters[k] - 1 } }));
        return true;
      },
      addBooster: (k, n = 1) => set((s) => ({ boosters: { ...s.boosters, [k]: s.boosters[k] + n } })),
      claimDaily: (today, multiplier) => {
        const r = claimDailyRule(get().daily, today, multiplier);
        if (!r) return null;
        set((s) => ({
          daily: r.state,
          coins: r.reward.kind === 'coins' ? s.coins + r.reward.amount : s.coins,
          boosters: r.reward.kind === 'bucket' ? { ...s.boosters, bucket: s.boosters.bucket + r.reward.amount } : s.boosters,
        }));
        return r.reward;
      },
      claimFreeCoins: (today) => {
        const s = get();
        if (freeCoinsLeft(s.freeCoins, today) <= 0) return false;
        const used = s.freeCoins.date === today ? s.freeCoins.count : 0;
        set({ coins: s.coins + FREE_COINS_AMOUNT, freeCoins: { date: today, count: used + 1 } });
        return true;
      },
      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),
      markTutorialSeen: () => set((s) => ({ flags: { ...s.flags, seenTutorial: true } })),
      setFlag: (k) => set((s) => (s.flags[k] ? s : { flags: { ...s.flags, [k]: true } })),
      recordLaunch: (today) =>
        set((s) => ({ launches: s.launches + 1, lastOpenDay: today, welcomeBack: isWelcomeBack(s.lastOpenDay, today) })),
      clearReviewDue: () => set({ reviewDue: false }),
      clearWelcomeBack: () => set({ welcomeBack: false }),
      markBigTankSeen: (levelId) =>
        set((s) => (s.bigTanksSeen.includes(levelId) ? s : { bigTanksSeen: [...s.bigTanksSeen, levelId] })),
      clearJustUnlocked: () => set({ justUnlocked: null }),
      // Like a fresh install, except it keeps the settings (sound etc.).
      devResetProgress: () => set((s) => ({ ...INITIAL, settings: s.settings, justUnlocked: null, welcomeBack: false })),
      devJumpTo: (levelId) => set((s) => ({ highestUnlocked: Math.max(s.highestUnlocked, levelId) })),
      devResetDaily: () => set({ daily: EMPTY_DAILY, freeCoins: { date: null, count: 0 } }),
    }),
    {
      name: 'progress',
      version: 1,
      storage: createJSONStorage(() => persistStorage),
      partialize: (s): Persisted => ({
        coins: s.coins,
        highestUnlocked: s.highestUnlocked,
        stars: s.stars,
        boosters: s.boosters,
        daily: s.daily,
        settings: s.settings,
        flags: s.flags,
        freeCoins: s.freeCoins,
        winsForInterstitial: s.winsForInterstitial,
        bigTanksSeen: s.bigTanksSeen,
        launches: s.launches,
        lastOpenDay: s.lastOpenDay,
        reviewDue: s.reviewDue,
      }),
      // New fields added later get their defaults instead of undefined.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Persisted>;
        return { ...current, ...INITIAL, ...p, flags: { ...INITIAL.flags, ...p.flags } };
      },
    },
  ),
);

/** True once saved progress has been loaded (the splash waits for this). */
export function useProgressHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useProgress.persist.onFinishHydration(onChange),
    () => useProgress.persist.hasHydrated(),
  );
}
