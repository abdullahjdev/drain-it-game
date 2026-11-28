/**
 * Ads service (native: AdMob via react-native-google-mobile-ads; web uses the
 * fake in ads.web.ts). Game code only ever calls showRewarded(placement) and
 * maybeShowInterstitial(level); the rest is internal.
 *
 * Rules:
 * - ATT first (App Review 2.1): while the iOS tracking status is undetermined,
 *   nothing touches AdMob until the player answered our own
 *   requestTrackingPermissionsAsync() (order in services/adFlow.ts, unit-tested):
 *   after the loading screen, app active + 600 ms → UMP info update + GDPR form
 *   if required → ATT prompt → any answer → SDK init + preloads. The game gate
 *   (startup.ts) holds Level 1's intro/timer until then. initSdk() and every
 *   ad load refuse to run before that.
 * - ATT already decided (or Android): consent first: startAds() runs UMP
 *   (GDPR form for UK/EU), then the request configuration, then initialize(),
 *   then preloads one rewarded + one interstitial. Called from home once the
 *   loading screen is gone, or lazily by the first ad request.
 * - No consent to request ads → no ads. No personalisation consent → non-personalized ads.
 * - Test ad units unless this is a production build (src/config/adUnits.ts).
 * - Rewarded resolves true only when the reward was earned; no ad ready within
 *   3 s → friendly toast, false. Interstitials never wait (skipped if not ready).
 * - While an ad loads/shows: input blocked, timer + music paused, no sound or
 *   haptics (adState). Every failure resolves false; nothing here throws.
 */
import Constants from 'expo-constants';
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync, type PermissionResponse } from 'expo-tracking-transparency';
import { AppState, Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  AdsConsentStatus,
  InterstitialAd,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';

import { adUnitsFor, type AdsMode } from '@/config/adUnits';
import { INTERSTITIAL_FROM_LEVEL } from '@/economy/economy';
import { adFlowStep, adsAllowed, INITIAL_AD_FLOW, type AdFlowEffect, type AdFlowEvent, type AttStatus } from './adFlow';
import { heavyAllowed, mark, openGameGate, recordAtt, whenAppShown, whenHeavyAllowed } from './startup';
import {
  isAdOpen,
  NO_INTERSTITIAL_AFTER_REWARDED_MS,
  NO_VIDEO_TEXT,
  REWARDED_READY_TIMEOUT_MS,
  setAdPhase,
  showAdNotice,
  type RewardedPlacement,
} from './adState';

export type { RewardedPlacement } from './adState';

const log = (...a: unknown[]) => {
  if (__DEV__) console.log('[ads]', ...a);
};

const UNITS = adUnitsFor(
  (Constants.expoConfig?.extra as { adsMode?: AdsMode } | undefined)?.adsMode,
  __DEV__,
  Platform.OS === 'android' ? 'android' : 'ios',
);
/** Retry a failed load after 5 s, 15 s, 30 s, then every 60 s. */
const RETRY_MS = [5_000, 15_000, 30_000, 60_000];
/** A reward can arrive just after CLOSED on some SDK versions: wait this long before deciding. */
const REWARD_GRACE_MS = 150;
/** Retry consent/initialize after a failure (e.g. offline) no sooner than this. */
const START_RETRY_MS = 30_000;

/** UMP consent info update in the ATT flow: give up (and ask ATT anyway) after this long. */
const CONSENT_INFO_MAX_MS = 8000;

const timeout = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

// ---------------------------------------------------------------- ATT flow (services/adFlow.ts)

let flow = INITIAL_AD_FLOW;
const flowListeners = new Set<() => void>();

function dispatch(e: AdFlowEvent) {
  const out = adFlowStep(flow, e);
  flow = out.state;
  out.effects.forEach(runEffect);
  flowListeners.forEach((l) => l());
}

function runEffect(fx: AdFlowEffect) {
  switch (fx.type) {
    case 'settleTimer':
      setTimeout(() => dispatch({ type: 'settled', id: fx.id }), fx.ms);
      return;
    case 'consent':
      void askConsent().finally(() => dispatch({ type: 'consentDone' }));
      return;
    case 'requestAtt':
      void askAtt();
      return;
    case 'openGameGate':
      openGameGate();
      return;
    case 'initAds':
      void startAds();
      return;
  }
}

const toAtt = (r: PermissionResponse): AttStatus => (r.status === 'granted' ? 'granted' : r.status === 'denied' ? 'denied' : 'undetermined');

/** UMP info update + the GDPR form if required (EU/UK): Google's order, before ATT. Never throws. */
async function askConsent() {
  mark('ads: consent start');
  try {
    const info = await timeout(AdsConsent.requestInfoUpdate(), CONSENT_INFO_MAX_MS, null);
    log('consent info', info?.status ?? 'timed out', 'canRequestAds', info?.canRequestAds);
    if (info) await AdsConsent.loadAndShowConsentFormIfRequired();
  } catch (e) {
    log('consent failed', e);
  }
  mark('ads: consent done');
}

async function askAtt() {
  recordAtt('requesting', true);
  mark('ads: ATT requested');
  let status: AttStatus;
  try {
    status = toAtt(await requestTrackingPermissionsAsync());
  } catch (e) {
    // Can't ask (shouldn't happen on iOS 14+): don't hold the game or the ads forever.
    log('ATT request failed', e);
    status = 'unavailable';
  }
  recordAtt(status);
  log('ATT', status);
  if (status !== 'undetermined') mark(`ads: ATT answered (${status})`);
  dispatch({ type: 'attResult', status });
}

// The flow starts with the module (imported by app/_layout): read the ATT status
// (cheap, no prompt), track AppState and the loading screen's reveal.
const attRead: Promise<void> = (
  Platform.OS === 'ios' ? getTrackingPermissionsAsync().then(toAtt, () => 'undetermined' as const) : Promise.resolve('unavailable' as const)
).then((status) => {
  recordAtt(status);
  mark(`ads: ATT status ${status}`);
  dispatch({ type: 'attRead', status });
});
dispatch({ type: 'appState', active: AppState.currentState === 'active' });
AppState.addEventListener('change', (st) => dispatch({ type: 'appState', active: st === 'active' }));
void whenAppShown().then(() => {
  dispatch({ type: 'appState', active: AppState.currentState === 'active' });
  dispatch({ type: 'shown' });
});

/** ATT undetermined: resolves with startAds() once answered, or false if the prompt couldn't be shown. */
function afterAtt(): Promise<boolean> {
  return new Promise((resolve) => {
    const check = () => {
      if (adsAllowed(flow)) {
        flowListeners.delete(check);
        resolve(startAds());
      } else if (flow.step !== 'reading' && flow.gameGateOpen) {
        flowListeners.delete(check);
        resolve(false);
      }
    };
    flowListeners.add(check);
    check();
  });
}

// ---------------------------------------------------------------- consent + init

let started: Promise<boolean> | null = null;
let startFailedAt = 0;
/** No consent for personalised ads (or unknown): request non-personalized ads only. */
let nonPersonalized = true;

/** Personalisation from the consent result (UMP user choices when consent applies). */
async function applyConsent(info: { status: AdsConsentStatus; canRequestAds: boolean }) {
  if (info.status === AdsConsentStatus.NOT_REQUIRED) nonPersonalized = false;
  else {
    try {
      nonPersonalized = !(await AdsConsent.getUserChoices()).selectPersonalisedAds;
    } catch {
      nonPersonalized = true;
    }
  }
}

let sdk: Promise<void> | null = null;
/** Request configuration + initialize(), once. Only after consent allows ads. */
function initSdk(): Promise<void> {
  if (!adsAllowed(flow)) return Promise.reject(new Error('ATT not answered yet'));
  sdk ??= (async () => {
    await mobileAds().setRequestConfiguration({
      maxAdContentRating: MaxAdContentRating.G,
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
    });
    await mobileAds().initialize();
    mark('ads: SDK initialized');
    log('initialized with', UNITS.test ? 'TEST ad units' : 'REAL ad units', nonPersonalized ? '(non-personalized)' : '(personalized)');
  })().catch((e) => {
    sdk = null;
    throw e;
  });
  return sdk;
}

/**
 * Under the loading screen (no UI): refresh the consent status WITHOUT showing
 * any form; if ads are already allowed (returning players, most non-EU
 * players), initialize the SDK and preload both ads, so their heavy native web
 * views are built before the reveal. Waits for both ads (loaded or failed) up
 * to `maxMs`. If consent still has to be asked, nothing heavy happens here:
 * startAds() does it after the reveal's quiet window. ATT undetermined: nothing
 * at all (the ATT flow starts AdMob after the prompt).
 */
export async function prepareAds(maxMs: number): Promise<void> {
  const deadline = Date.now() + maxMs;
  try {
    await timeout(attRead, maxMs, undefined);
    if (!adsAllowed(flow)) return mark('ads: ATT undetermined, AdMob waits for the prompt');
    mark('ads: prepare start');
    const info = await timeout(
      AdsConsent.requestInfoUpdate().catch(() => AdsConsent.getConsentInfo()),
      Math.max(0, deadline - Date.now()),
      null,
    );
    if (!info) return log('prepare: consent info timed out');
    log('prepare: consent', info.status, 'canRequestAds', info.canRequestAds);
    if (!info.canRequestAds) return mark('ads: consent needed (asked after reveal)');
    await applyConsent(info);
    const inited = await timeout(
      initSdk().then(() => true),
      Math.max(0, deadline - Date.now()),
      false,
    );
    // Too slow: don't request ads before init; startAds() preloads later (after the quiet window).
    if (!inited) return mark('ads: SDK init still running (preload after reveal)');
    rewarded.load();
    interstitial.load();
    const left = Math.max(0, deadline - Date.now());
    await Promise.all([rewarded.waitReady(left), interstitial.waitReady(left)]);
    mark(`ads: preloaded (rewarded ${rewarded.isReady ? 'ok' : 'no'}, interstitial ${interstitial.isReady ? 'ok' : 'no'})`);
  } catch (e) {
    log('prepare failed', e);
  }
}

/**
 * Idempotent. Resolves true once ads may be requested. ATT undetermined: waits
 * for the ATT flow (false if the prompt couldn't be shown). Then runs UMP
 * gatherConsent (the GDPR form, only if still needed), then the SDK + preloads
 * if prepareAds() couldn't. Called from home after the reveal's quiet window,
 * by the ATT flow once answered, or by the first ad request.
 */
export function startAds(): Promise<boolean> {
  if (!adsAllowed(flow)) return afterAtt();
  if (started) return started;
  if (Date.now() - startFailedAt < START_RETRY_MS) return Promise.resolve(false);
  started = start().then((ok) => {
    if (!ok) {
      started = null;
      startFailedAt = Date.now();
    }
    return ok;
  });
  return started;
}

async function start(): Promise<boolean> {
  try {
    mark('ads: consent start');
    let info;
    try {
      info = await AdsConsent.gatherConsent();
    } catch (e) {
      // Offline or a form error: fall back to the consent saved last time.
      log('gatherConsent failed', e);
      info = await AdsConsent.getConsentInfo();
    }
    mark('ads: consent done');
    log('consent', info.status, 'canRequestAds', info.canRequestAds);
    if (!info.canRequestAds) return false;
    if (!sdk) await applyConsent(info);
    await whenHeavyAllowed();
    await initSdk();
    // No-ops if prepareAds() already loaded them.
    rewarded.load();
    interstitial.load();
    return true;
  } catch (e) {
    log('start failed', e);
    return false;
  }
}

/**
 * GDPR: users must be able to change their ad consent later. True when UMP says
 * a "Privacy options" entry point is required (e.g. EEA/UK users).
 */
export async function privacyOptionsRequired(): Promise<boolean> {
  try {
    const info = await AdsConsent.getConsentInfo();
    return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch {
    return false;
  }
}

/** Shows Google's privacy options form (change or withdraw ad consent). */
export async function showPrivacyOptions(): Promise<void> {
  try {
    await AdsConsent.showPrivacyOptionsForm();
  } catch (e) {
    log('privacy options form failed', e);
  }
}

// ---------------------------------------------------------------- one preloaded ad

type FullscreenAd = RewardedAd | InterstitialAd;

/**
 * One preloaded fullscreen ad: loads, retries with backoff, reloads after each
 * show. show() resolves when the ad is closed (or failed): true = completed
 * (rewarded: reward earned).
 */
class Slot {
  private ad: FullscreenAd | null = null;
  private ready = false;
  private loading = false;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private waiters = new Set<(ready: boolean) => void>();
  private pending: ((ok: boolean) => void) | null = null;
  private earned = false;

  constructor(
    private readonly name: string,
    private readonly create: () => FullscreenAd,
    private readonly rewarded: boolean,
  ) {}

  private instance(): FullscreenAd {
    if (this.ad) return this.ad;
    const ad = this.create();
    const loaded = () => {
      log(this.name, 'loaded');
      mark(`ads: first ${this.name} loaded`);
      this.ready = true;
      this.loading = false;
      this.retries = 0;
      this.notify(true);
    };
    if (ad instanceof RewardedAd) {
      ad.addAdEventListener(RewardedAdEventType.LOADED, loaded);
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, (r) => {
        log(this.name, 'earned reward', r);
        this.earned = true;
      });
    } else ad.addAdEventListener(AdEventType.LOADED, loaded);
    // Both formats emit the common AdEventTypes; TS can't call a method on the union.
    const common = ad as InterstitialAd;
    common.addAdEventListener(AdEventType.OPENED, () => log(this.name, 'opened'));
    common.addAdEventListener(AdEventType.CLOSED, () => {
      log(this.name, 'closed', this.rewarded ? (this.earned ? '(reward earned)' : '(no reward)') : '');
      this.ready = false;
      setTimeout(() => this.finish(this.rewarded ? this.earned : true), this.rewarded ? REWARD_GRACE_MS : 0);
      this.load();
    });
    common.addAdEventListener(AdEventType.ERROR, (e) => {
      log(this.name, 'error', e?.message ?? e);
      this.ready = false;
      this.loading = false;
      this.notify(false);
      this.finish(false); // a show-phase error ends the pending show
      this.scheduleRetry();
    });
    this.ad = ad;
    return ad;
  }

  load() {
    if (this.ready || this.loading) return;
    // App Review 2.1: no ad request before the ATT prompt was answered (startAds loads once it is).
    if (!adsAllowed(flow)) return;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    // PERF: a load builds a native web view. Never during the quiet window right
    // after the loading screen lifts; try again when it's over.
    if (!heavyAllowed()) {
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.load();
      }, 250);
      return;
    }
    try {
      this.loading = true;
      this.instance().load();
    } catch (e) {
      log(this.name, 'load threw', e);
      this.loading = false;
      this.scheduleRetry();
    }
  }

  private scheduleRetry() {
    if (this.retryTimer) return;
    const wait = RETRY_MS[Math.min(this.retries, RETRY_MS.length - 1)];
    this.retries++;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.load();
    }, wait);
  }

  private notify(ready: boolean) {
    for (const w of this.waiters) w(ready);
    this.waiters.clear();
  }

  get isReady() {
    return this.ready;
  }

  /** Resolves true as soon as an ad is ready, false after `ms` (or a load error). */
  waitReady(ms: number): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    this.load();
    return new Promise((resolve) => {
      const done = (ok: boolean) => {
        clearTimeout(t);
        this.waiters.delete(done);
        resolve(ok);
      };
      const t = setTimeout(() => done(this.ready), ms);
      this.waiters.add(done);
    });
  }

  private finish(ok: boolean) {
    const p = this.pending;
    this.pending = null;
    p?.(ok);
  }

  show(): Promise<boolean> {
    if (!this.ready || this.pending) return Promise.resolve(false);
    this.earned = false;
    return new Promise<boolean>((resolve) => {
      this.pending = resolve;
      this.instance()
        .show()
        .catch((e: unknown) => {
          log(this.name, 'show failed', e);
          this.ready = false;
          this.finish(false);
          this.load();
        });
    });
  }
}

const rewarded = new Slot('rewarded', () => RewardedAd.createForAdRequest(UNITS.rewarded, { requestNonPersonalizedAdsOnly: nonPersonalized }), true);
const interstitial = new Slot(
  'interstitial',
  () => InterstitialAd.createForAdRequest(UNITS.interstitial, { requestNonPersonalizedAdsOnly: nonPersonalized }),
  false,
);

// ---------------------------------------------------------------- public API

let lastRewardedAt = 0;

/** Resolves true only if the player earned the reward. Never throws. */
export async function showRewarded(placement: RewardedPlacement): Promise<boolean> {
  if (isAdOpen()) return false;
  log('rewarded requested:', placement);
  setAdPhase('loading');
  try {
    const ok = (await startAds()) && (await rewarded.waitReady(REWARDED_READY_TIMEOUT_MS));
    if (!ok) {
      log('rewarded not available for', placement);
      showAdNotice(NO_VIDEO_TEXT);
      return false;
    }
    setAdPhase('showing');
    const earned = await rewarded.show();
    lastRewardedAt = Date.now();
    log('rewarded', placement, earned ? 'EARNED' : 'not earned');
    return earned;
  } catch (e) {
    log('rewarded failed', e);
    return false;
  } finally {
    setAdPhase('idle');
  }
}

/**
 * Call when the economy says an interstitial is due (every 3rd win from
 * level 4, see src/economy). Skipped (never waits) if a rewarded ad played in
 * the last 60 s, on levels 1-3, or if no interstitial is loaded.
 */
export async function maybeShowInterstitial(levelNumber: number): Promise<void> {
  if (levelNumber < INTERSTITIAL_FROM_LEVEL || isAdOpen()) return;
  if (Date.now() - lastRewardedAt < NO_INTERSTITIAL_AFTER_REWARDED_MS) return log('interstitial skipped: rewarded ad < 60 s ago');
  if (!interstitial.isReady) {
    interstitial.load();
    return log('interstitial skipped: not loaded');
  }
  setAdPhase('showing');
  try {
    await interstitial.show();
  } catch (e) {
    log('interstitial failed', e);
  } finally {
    setAdPhase('idle');
  }
}
