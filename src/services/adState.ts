import { create } from 'zustand';

import { music } from './music';

/**
 * What the ads layer is doing, for the UI: while an ad is loading or showing,
 * <AdHost/> blocks all input, GameScreen pauses its timer, music pauses (only
 * while showing) and sound/haptics calls are skipped (the ad owns the screen).
 */
export type AdPhase = 'idle' | 'loading' | 'showing';
export type AdNotice = { id: number; text: string };

type AdState = { phase: AdPhase; notice: AdNotice | null };

export const useAdState = create<AdState>()(() => ({ phase: 'idle', notice: null }));

export function setAdPhase(phase: AdPhase) {
  if (useAdState.getState().phase === phase) return;
  useAdState.setState({ phase });
  music.setAdPlaying(phase === 'showing');
}

/** An ad is loading or on screen: no sounds, haptics or input. */
export function isAdOpen(): boolean {
  return useAdState.getState().phase !== 'idle';
}

/** A friendly toast shown by <AdHost/> (e.g. "No video available right now"). */
export function showAdNotice(text: string) {
  useAdState.setState({ notice: { id: Date.now(), text } });
}

export function clearAdNotice() {
  useAdState.setState({ notice: null });
}

export const NO_VIDEO_TEXT = 'No video available right now, try again in a moment';
/** Rewarded: give up if no ad is ready this long after the request. */
export const REWARDED_READY_TIMEOUT_MS = 3000;
/** Never show an interstitial within this long after a rewarded ad. */
export const NO_INTERSTITIAL_AFTER_REWARDED_MS = 60_000;

export type RewardedPlacement =
  | 'booster_bucket'
  | 'booster_freeze'
  | 'booster_undo'
  | 'continue'
  | 'win_2x'
  | 'win_3x'
  | 'daily_2x'
  | 'free_coins'
  | 'test';
