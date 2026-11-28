/**
 * Which AdMob ad unit IDs to use. Pure (unit-tested): the owner must NEVER be
 * served real ads while testing (clicking your own real ads can get the AdMob
 * account banned), so real IDs need BOTH a production build (app config
 * extra.adsMode === 'real', set only by the eas.json production profile) AND a
 * non-__DEV__ bundle. Everything else uses Google's official test units.
 */
export type AdsMode = 'real' | 'test';
export type AdUnits = { rewarded: string; interstitial: string; test: boolean };

/** Google's official test ad units (https://developers.google.com/admob/ios/test-ads). */
export const GOOGLE_TEST_UNITS = {
  ios: { rewarded: 'ca-app-pub-3940256099942544/1712485313', interstitial: 'ca-app-pub-3940256099942544/4411468910' },
  android: { rewarded: 'ca-app-pub-3940256099942544/5224354917', interstitial: 'ca-app-pub-3940256099942544/1033173712' },
} as const;

/** Drain It's real units. TODO(android): no Android AdMob app yet, so Android stays on test units. */
export const REAL_UNITS = {
  ios: { rewarded: 'ca-app-pub-3940256099942544/1712485313', interstitial: 'ca-app-pub-3940256099942544/4411468910' },
  android: null,
} as const;

export function adUnitsFor(mode: AdsMode | undefined, isDev: boolean, platform: 'ios' | 'android'): AdUnits {
  const real = REAL_UNITS[platform];
  if (mode === 'real' && !isDev && real) return { ...real, test: false };
  return { ...GOOGLE_TEST_UNITS[platform], test: true };
}
