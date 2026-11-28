/**
 * Ads service, web build: a FAKE ad (AdMob has no web SDK). Same API as the
 * native ads.ts. It asks <AdHost/> (AdHost.web.tsx, mounted once in
 * app/_layout.tsx) for a full-screen "Ad playing..." overlay with a 5 s
 * countdown, then resolves.
 */
import { INTERSTITIAL_FROM_LEVEL } from '@/economy/economy';
import { isAdOpen, NO_INTERSTITIAL_AFTER_REWARDED_MS, setAdPhase, type RewardedPlacement } from './adState';
import { openGameGate, recordAtt } from './startup';

export type { RewardedPlacement } from './adState';

export type AdKind = 'rewarded' | 'interstitial';
export type AdRequest = { kind: AdKind; placement: string; resolve: (completed: boolean) => void };

// No ATT on web: the game never waits for it.
recordAtt('unavailable');
openGameGate();

export const FAKE_AD_SECONDS = 5;
let lastRewardedAt = 0;

type Presenter = (req: AdRequest) => void;
let presenter: Presenter | null = null;

/** Used by the web AdHost only. Returns an unregister function. */
export function registerAdPresenter(p: Presenter): () => void {
  presenter = p;
  return () => {
    if (presenter === p) presenter = null;
  };
}

/** No SDK on web. */
export function prepareAds(_maxMs: number): Promise<void> {
  return Promise.resolve();
}

/** No consent / SDK on web. */
export function startAds(): Promise<boolean> {
  return Promise.resolve(true);
}

/** No consent UI on web. */
export function privacyOptionsRequired(): Promise<boolean> {
  return Promise.resolve(false);
}
export function showPrivacyOptions(): Promise<void> {
  return Promise.resolve();
}

function present(kind: AdKind, placement: string): Promise<boolean> {
  if (isAdOpen() || !presenter) return Promise.resolve(false);
  const show = presenter;
  setAdPhase('showing');
  return new Promise<boolean>((resolve) => {
    show({
      kind,
      placement,
      resolve: (completed) => {
        setAdPhase('idle');
        resolve(completed);
      },
    });
  });
}

/** Resolves true if the player earned the reward. */
export async function showRewarded(placement: RewardedPlacement): Promise<boolean> {
  const ok = await present('rewarded', placement);
  lastRewardedAt = Date.now();
  return ok;
}

export async function maybeShowInterstitial(levelNumber: number): Promise<void> {
  if (levelNumber < INTERSTITIAL_FROM_LEVEL) return;
  if (Date.now() - lastRewardedAt < NO_INTERSTITIAL_AFTER_REWARDED_MS) return;
  await present('interstitial', `level_${levelNumber}`);
}
