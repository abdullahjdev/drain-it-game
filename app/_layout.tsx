// First import: starts the startup clock and the JS stall probe.
import { mark, markReveal, probing, reportUiStall, since, STALL_MS, whenScreenReady, type RevealReason } from '@/services/startup';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AdHost } from '@/components/AdHost';
import { LoadingScreen } from '@/components/LoadingScreen';
import { localDay } from '@/economy/economy';
import { prepareAds } from '@/services/ads';
import { setHapticsEnabled } from '@/services/haptics';
import { afterFrames } from '@/services/idle';
import { music } from '@/services/music';
import { preloadAll, PRELOAD_STEPS } from '@/services/preload';
import { setSoundEnabled, warmAllSounds } from '@/services/sound';
import { flushStorage } from '@/services/storage';
import { usePopupQueue } from '@/state/popupQueue';
import { useProgress, useProgressHydrated, type ProgressState } from '@/state/progress';
import { colors, FONT_SOURCES } from '@/theme';

// Must run at module scope, before the first render, or the splash may already be gone.
SplashScreen.preventAutoHideAsync();

/** Settled gate: both threads must run this long in a row with no frame over SETTLE_MAX_FRAME_MS. */
const SETTLE_WINDOW_MS = 600;
const SETTLE_MAX_FRAME_MS = 50;
/** Safety: lift the loading screen anyway this long after JS start, so it can never hang. */
const REVEAL_TIMEOUT_MS = 8000;
/** AdMob consent check + SDK init + both ad preloads under the loader, at most this long. */
const ADS_PREP_MAX_MS = 4500;
/** If the first screen never reports its layout, carry on after this long. */
const SCREEN_READY_CAP_MS = 5000;

/**
 * Progress bar weights, in order: fonts, saved progress, preload steps (audio
 * session, images, next photo), first screen laid out, sounds (×3, fractional),
 * music player, ads, settled. 100% only when the gate opens.
 */
const W_SOUNDS = 3;
const TOTAL = 2 + PRELOAD_STEPS.length + 1 + W_SOUNDS + 1 + 1 + 1;

/**
 * Launch. EVERYTHING heavy happens under the loading screen, in small steps
 * that yield frames so its (UI-thread) animation stays smooth:
 *   native splash → fonts → saved progress → audio session + images + next photo
 *   → the first screen mounts underneath and lays out → in parallel: every sound
 *   player created + warmed (batches), music player created, AdMob prepared
 *   (consent status, SDK init, both ad preloads when consent already allows;
 *   NOTHING while the iOS ATT status is undetermined: services/ads.ts asks ATT
 *   right after the reveal, before any AdMob call)
 *   → SETTLED GATE: JS and UI threads both run SETTLE_WINDOW_MS with no frame over
 *   SETTLE_MAX_FRAME_MS → crossfade, music starts.
 * Safety timeout REVEAL_TIMEOUT_MS. After the reveal nothing heavy starts for
 * QUIET_AFTER_REVEAL_MS (services/startup.ts); only the consent form may
 * appear after that (startAds from home). Exception: the first-launch ATT flow
 * (consent form if required + ATT prompt) starts 600 ms after the reveal.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_SOURCES);
  const fontsReady = fontsLoaded || !!fontError;
  const hydrated = useProgressHydrated();
  const [preloadSteps, setPreloadSteps] = useState(0);
  const [preloaded, setPreloaded] = useState(false);
  const [screenDone, setScreenDone] = useState(false);
  const [soundsFrac, setSoundsFrac] = useState(0);
  const [musicDone, setMusicDone] = useState(false);
  const [adsDone, setAdsDone] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [loaderGone, setLoaderGone] = useState(false);
  /** UI-thread smooth time in a row (ms), from <FrameProbe/>. */
  const uiClean = useSharedValue(0);
  const revealOnce = useRef(false);

  const reveal = useCallback((reason: RevealReason) => {
    if (revealOnce.current) return;
    revealOnce.current = true;
    markReveal(reason);
    setRevealed(true);
    music.start(); // music the moment home appears (player already created)
  }, []);

  useEffect(() => {
    // Settings toggles drive the services.
    const apply = (s: ProgressState) => {
      setHapticsEnabled(s.settings.vibration);
      setSoundEnabled(s.settings.sound);
      music.setEnabled(s.settings.music);
    };
    apply(useProgress.getState());
    const unsub = useProgress.subscribe(apply);
    // Music pauses in the background and resumes (with a fade-in) on return.
    const app = AppState.addEventListener('change', (st) => {
      music.setAppActive(st === 'active');
      // Saves are debounced; make sure they land before the app may be killed.
      if (st !== 'active') void flushStorage();
    });
    // Safety net: never keep the loading screen up longer than REVEAL_TIMEOUT_MS.
    const t = setTimeout(() => {
      setTimedOut(true);
      reveal('timeout');
    }, Math.max(0, REVEAL_TIMEOUT_MS - since()));
    return () => {
      unsub();
      app.remove();
      clearTimeout(t);
    };
  }, [reveal]);

  useEffect(() => {
    if (fontError) console.warn('[fonts] failed to load Fredoka', fontError);
    if (!fontsReady) return;
    mark('fonts');
    // The loading screen can draw the title now: swap the native splash for it.
    SplashScreen.hide();
  }, [fontsReady, fontError]);

  // Preload once saved progress is known (it decides which photo comes next).
  useEffect(() => {
    if (!hydrated) return;
    mark('saved progress (hydrated)');
    const p = useProgress.getState();
    p.recordLaunch(localDay());
    let alive = true;
    preloadAll(p.highestUnlocked, () => alive && setPreloadSteps((n) => n + 1)).then(() => alive && setPreloaded(true));
    return () => {
      alive = false;
    };
  }, [hydrated]);

  const ready = fontsReady && hydrated && preloaded;

  // Under the loader: first screen layout, then sounds / music / ads in parallel,
  // then the settled gate.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void (async () => {
      await Promise.race([whenScreenReady(), new Promise((r) => setTimeout(r, SCREEN_READY_CAP_MS))]);
      if (!alive) return;
      setScreenDone(true);
      await afterFrames();
      await Promise.all([
        warmAllSounds((f) => alive && setSoundsFrac(f)),
        (async () => {
          await afterFrames();
          music.prepare();
          if (alive) setMusicDone(true);
        })(),
        prepareAds(ADS_PREP_MAX_MS).then(() => alive && setAdsDone(true)),
      ]);
      if (!alive) return;
      mark('all startup work done');
      const result = await waitSettled(uiClean);
      if (!alive) return;
      reveal(result);
    })();
    return () => {
      alive = false;
    };
  }, [ready, reveal, uiClean]);

  const onLoaderGone = useCallback(() => {
    setLoaderGone(true);
    mark('loader gone');
    usePopupQueue.getState().setReady(true);
  }, []);

  // Native splash still up.
  if (!fontsReady && !timedOut) return null;

  const steps =
    1 +
    (hydrated ? 1 : 0) +
    preloadSteps +
    (screenDone ? 1 : 0) +
    soundsFrac * W_SOUNDS +
    (musicDone ? 1 : 0) +
    (adsDone ? 1 : 0) +
    (revealed ? 1 : 0);
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.root}>
          {ready || timedOut ? (
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'fade',
                contentStyle: { backgroundColor: colors.splash },
              }}
            />
          ) : null}
          {loaderGone ? null : <LoadingScreen progress={Math.min(1, steps / TOTAL)} visible={!revealed} onGone={onLoaderGone} />}
          <AdHost />
          <FrameProbe uiClean={uiClean} />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * The settled gate's JS half: requestAnimationFrame intervals on the JS thread
 * must stay ≤ SETTLE_MAX_FRAME_MS for SETTLE_WINDOW_MS in a row, while the UI
 * thread (FrameProbe → uiClean) does the same. Gives up at REVEAL_TIMEOUT_MS.
 */
function waitSettled(uiClean: SharedValue<number>): Promise<RevealReason> {
  return new Promise((resolve) => {
    let last = performance.now();
    let jsClean = 0;
    const tick = () => {
      const t = performance.now();
      const dt = t - last;
      last = t;
      jsClean = dt > SETTLE_MAX_FRAME_MS ? 0 : jsClean + dt;
      if (since() >= REVEAL_TIMEOUT_MS) return resolve('timeout');
      if (jsClean >= SETTLE_WINDOW_MS && uiClean.get() >= SETTLE_WINDOW_MS) {
        mark(`settled (JS ${Math.round(jsClean)} ms, UI ${Math.round(uiClean.get())} ms smooth)`);
        return resolve('settled');
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * UI-thread frame probe: keeps `uiClean` (smooth ms in a row, for the settled
 * gate) and reports every UI frame over STALL_MS to the startup trace, until
 * 10 s after the reveal.
 */
function FrameProbe({ uiClean }: { uiClean: SharedValue<number> }) {
  const probe = useFrameCallback((f) => {
    const dt = f.timeSincePreviousFrame;
    if (dt == null) return;
    uiClean.set(dt > SETTLE_MAX_FRAME_MS ? 0 : uiClean.get() + dt);
    if (dt > STALL_MS) scheduleOnRN(reportStall, dt);
  });
  useEffect(() => {
    const id = setInterval(() => {
      if (probing()) return;
      probe.setActive(false);
      clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [probe]);
  return null;
}

function reportStall(ms: number) {
  reportUiStall(since() - ms, ms);
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.splash },
});
