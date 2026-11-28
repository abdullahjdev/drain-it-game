import { Asset } from 'expo-asset';
import { Image } from 'expo-image';

import { photoForLevel } from '@/photos';
import { ASSETS } from '@/theme';
import { initSound } from './sound';
import { mark } from './startup';

/**
 * Preloading under the loading screen (app/_layout runs the rest: sounds, ads,
 * first-screen layout, the settled gate): the audio session, every image home
 * and the first level draw (decoded into memory), and ONE photo: the next
 * level's (not all 120). Each step
 * reports when it's done (the progress bar); a step that hangs is given up
 * after STEP_TIMEOUT_MS so the loading screen can never get stuck.
 */
const STEP_TIMEOUT_MS = 4000;

/** Everything home, the HUD and a level draw (decoded before the reveal). */
const SPRITES = [
  ...Object.values(ASSETS.icon),
  ...Object.values(ASSETS.booster),
  ASSETS.timer,
  ASSETS.closeRound,
  ...Object.values(ASSETS.block),
  ASSETS.fx.drop,
  ASSETS.fx.sparkle,
  ASSETS.fx.bubble,
  ASSETS.bucket,
  ASSETS.lock,
  ASSETS.coin,
  ASSETS.star.full,
  ASSETS.star.empty,
  ASSETS.reward,
  ...ASSETS.zones,
] as number[];

const withTimeout = (p: Promise<unknown>) =>
  Promise.race([p.catch(() => undefined), new Promise((r) => setTimeout(r, STEP_TIMEOUT_MS))]);

/** Download (dev / web) and decode into expo-image's memory cache. */
async function warmImages(modules: number[]) {
  const assets = await Asset.loadAsync(modules);
  await Image.prefetch(
    assets.map((a) => a.localUri ?? a.uri),
    'memory-disk',
  );
}

export type PreloadStep = 'sound engine' | 'images' | 'next photo';
export const PRELOAD_STEPS: readonly PreloadStep[] = ['sound engine', 'images', 'next photo'];

/** Runs every step in parallel; `onStep` fires as each one finishes. */
export function preloadAll(nextLevel: number, onStep: (s: PreloadStep) => void): Promise<void> {
  const run = (s: PreloadStep, p: () => Promise<unknown>) =>
    withTimeout(p()).then(() => {
      mark(s);
      onStep(s);
    });
  return Promise.all([
    run('sound engine', initSound),
    run('images', () => warmImages(SPRITES)),
    run('next photo', () => warmImages([photoForLevel(nextLevel).file])),
  ]).then(() => undefined);
}
