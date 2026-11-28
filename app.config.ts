import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Dynamic layer over app.json. `extra.adsMode` decides which AdMob ad unit IDs
 * the app uses (src/config/adUnits.ts):
 * - 'real' only when APP_ADS=real, which eas.json sets for the production
 *   profile alone. Every other build (development, preview, `npx expo start`)
 *   gets Google's test ads, so the owner never sees (or clicks) real ads.
 * - __DEV__ bundles use test ads regardless.
 *
 * TODO(android): androidAppId in app.json is Google's TEST app ID until the
 * Android AdMob app exists.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  extra: {
    ...config.extra,
    adsMode: process.env.APP_ADS === 'real' ? 'real' : 'test',
  },
});
