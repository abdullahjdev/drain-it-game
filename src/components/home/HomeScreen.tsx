import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { CoinPill } from '@/components/CoinPill';
import { DevSheet, type DevItem } from '@/components/game/DevSheet';
import { FxLayer, type FxHandle } from '@/components/game/FxLayer';
import { Toast, type ToastMsg } from '@/components/game/Toast';
import { GameTitle } from '@/components/GameTitle';
import { HardTag } from '@/components/HardTag';
import { DailyRewardPopup } from '@/components/popups/DailyRewardPopup';
import { FreeCoinsPopup, PhotoCreditsPopup, SettingsPopup } from '@/components/popups/SimplePopups';
import { ms, TUNING } from '@/config/tuning';
import { DAILY_REWARDS, dailyStatus, previousDay } from '@/economy/daily';
import { dailyUnlocked, freeCoinsLeft, localDay, STREAK_CHIP_FROM, WELCOME_BACK_COINS } from '@/economy/economy';
import { getLevel, LEVEL_COUNT } from '@/levels';
import { showRewarded, startAds } from '@/services/ads';
import { haptics } from '@/services/haptics';
import { whenIdle } from '@/services/idle';
import { requestReview } from '@/services/review';
import { markScreenReady, whenHeavyAllowed } from '@/services/startup';
import { sound } from '@/services/sound';
import { usePopupQueue } from '@/state/popupQueue';
import { useProgress } from '@/state/progress';
import { ASSETS } from '@/theme';
import { AmbientLife } from './AmbientLife';
import { BottomNav } from './BottomNav';
import { LevelMap } from './LevelMap';
import { StartupDiagnostics } from './StartupDiagnostics';
import { StreakChip } from './StreakChip';
import { ZonedBackground } from './ZonedBackground';

type DevAction = 'coins' | 'resetDaily' | 'newDay' | 'resetProgress';
const DEV_ITEMS: readonly DevItem<DevAction>[] = [
  { action: 'coins', label: '+1000 coins', variant: 'purple' },
  { action: 'resetDaily', label: 'Reset daily', variant: 'blue' },
  { action: 'newDay', label: 'Pretend a day passed', variant: 'orange' },
  { action: 'resetProgress', label: 'Fresh install', variant: 'gray' },
];

const WELCOME_TOAST: ToastMsg = { id: -1, text: `Welcome back! +${WELCOME_BACK_COINS} coins` };

/** Hold the title this long for the startup diagnostics (all builds). */
const DIAGNOSTICS_HOLD_MS = 3000;

// Auto-popups are requested at most once per app open (the queue decides which one shows).
const requested = { daily: false, review: false, welcomeBack: false };

type Rect = { x: number; y: number; w: number; h: number };
function measure(v: View | null): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!v) return resolve(null);
    v.measureInWindow((x, y, w, h) => resolve({ x, y, w, h }));
  });
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const coins = useProgress((s) => s.coins);
  const highestUnlocked = useProgress((s) => s.highestUnlocked);
  const stars = useProgress((s) => s.stars);
  const daily = useProgress((s) => s.daily);
  const freeCoins = useProgress((s) => s.freeCoins);
  const justUnlocked = useProgress((s) => s.justUnlocked);
  const launches = useProgress((s) => s.launches);
  const welcomeBack = useProgress((s) => s.welcomeBack);
  const reviewDue = useProgress((s) => s.reviewDue);
  const current = usePopupQueue((s) => s.current);
  const queueReady = usePopupQueue((s) => s.ready);

  const today = localDay();
  const status = dailyStatus(daily, today);
  // Not in the very first session (2nd open, or after beating level 3).
  const dailyOk = dailyUnlocked(launches, highestUnlocked);
  // Endless: the map always shows some locked levels ahead of the player.
  const mapCount = Math.max(LEVEL_COUNT, highestUnlocked + 20);
  const playLevel = highestUnlocked;
  const playHard = getLevel(playLevel)?.hard ?? false;

  const [dailyManual, setDailyManual] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [centerKey, setCenterKey] = useState(0);
  /** Idle animations run only while home is on screen (not under a level). */
  const [active, setActive] = useState(true);
  const zone = useSharedValue(0);

  const coinRef = useRef<View>(null);
  const fxRootRef = useRef<View>(null);
  const fx = useRef<FxHandle>(null);

  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);

  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, []),
  );

  // The newly unlocked node animates once, then it's a normal node.
  useEffect(() => {
    if (justUnlocked == null) return;
    const t = setTimeout(
      () => useProgress.getState().clearJustUnlocked(),
      ms(TUNING.unlockNodeDelayMs + TUNING.unlockNodeMs) + 200,
    );
    return () => clearTimeout(t);
  }, [justUnlocked]);

  // ---- ads consent (GDPR form, IDFA explainer + ATT): on home, after the loading
  // screen, before any ad is needed. Our own popups wait until it's done. ----
  // Consent (GDPR form / IDFA explainer + ATT, only if still needed) and anything
  // prepareAds() couldn't do under the loading screen: never during the quiet
  // window right after the reveal, then at an idle moment.
  useEffect(() => {
    if (!queueReady || !active) return;
    let alive = true;
    void whenHeavyAllowed()
      .then(() => whenIdle(300))
      .then(() => {
        if (alive) void startAds().finally(() => usePopupQueue.getState().setConsentDone());
      });
    return () => {
      alive = false;
    };
  }, [queueReady, active]);

  // ---- popup queue: ask; the queue shows at most one auto-popup per app open ----
  useEffect(() => {
    const q = usePopupQueue.getState();
    if (dailyOk && status.claimable && !requested.daily) {
      requested.daily = true;
      q.request('daily');
    }
    if (reviewDue && !requested.review) {
      requested.review = true;
      q.request('review');
    }
    if (welcomeBack && !requested.welcomeBack) {
      requested.welcomeBack = true;
      q.request('welcomeBack');
    }
  }, [dailyOk, status.claimable, reviewDue, welcomeBack]);

  /** Coins fly from the middle of the screen to the pill, then the amount is credited. */
  const flyCoins = useCallback(async (amount: number, credit: () => void) => {
    const [to, root] = await Promise.all([measure(coinRef.current), measure(fxRootRef.current)]);
    if (to && root) {
      fx.current?.coinFly({ x: root.w / 2, y: root.h / 2 }, { x: to.x - root.x + to.w / 2, y: to.y - root.y + to.h / 2 }, Math.min(16, 4 + Math.round(amount / 25)));
      setTimeout(credit, ms(TUNING.coinFlyMs) * 0.7);
    } else credit();
    haptics.success();
  }, []);

  // Rating prompt (lowest priority) and "Welcome back!" (a moment, not a popup).
  useEffect(() => {
    if (current === 'review') {
      const p = useProgress.getState();
      p.setFlag('reviewAsked');
      useProgress.setState({ reviewDue: false });
      void requestReview().finally(() => usePopupQueue.getState().done('review'));
    } else if (current === 'welcomeBack') {
      // The toast is derived from `current` below; it ends the moment when it hides.
      useProgress.getState().clearWelcomeBack();
      void flyCoins(WELCOME_BACK_COINS, () => useProgress.getState().addCoins(WELCOME_BACK_COINS));
    }
  }, [current, flyCoins]);
  const shownToast = current === 'welcomeBack' ? WELCOME_TOAST : toast;
  const onToastHidden = useCallback(() => {
    if (usePopupQueue.getState().current === 'welcomeBack') usePopupQueue.getState().done('welcomeBack');
    else setToast(null);
  }, []);

  const dailyOpen = current === 'daily' || dailyManual;
  const closeDaily = useCallback(() => {
    setDailyManual(false);
    usePopupQueue.getState().done('daily');
  }, []);

  const play = useCallback((level: number) => {
    haptics.light();
    router.push({ pathname: '/game', params: { level: String(level) } });
  }, []);

  const onClaimDaily = async (mult: 1 | 2) => {
    if (mult === 2 && !(await showRewarded('daily_2x'))) return;
    const st = dailyStatus(useProgress.getState().daily, localDay());
    if (!st.claimable) return;
    closeDaily();
    sound.play('dailyChime');
    const claim = () => useProgress.getState().claimDaily(localDay(), mult);
    const base = DAILY_REWARDS[st.day - 1];
    if (base.kind === 'bucket') {
      claim();
      say(`Free +Bucket${mult === 2 ? ' x2' : ''} added to your boosters!`);
      haptics.success();
    } else {
      await flyCoins(base.amount * mult, claim);
    }
  };

  const onWatchFreeCoins = async () => {
    if (!(await showRewarded('free_coins'))) return;
    setFreeOpen(false);
    await flyCoins(50, () => useProgress.getState().claimFreeCoins(localDay()));
  };

  const onDev = (a: DevAction) => {
    setDevOpen(false);
    const p = useProgress.getState();
    if (a === 'coins') p.addCoins(1000);
    else if (a === 'resetDaily') p.devResetDaily();
    else if (a === 'newDay') {
      // Next app open behaves as if it's tomorrow: "Welcome back!" + a claimable daily.
      const y = previousDay(localDay());
      useProgress.setState((s) => ({
        lastOpenDay: y,
        daily: s.daily.lastClaimDate === localDay() ? { ...s.daily, lastClaimDate: y } : s.daily,
      }));
      say('Done: reload the app to see the next day');
    } else {
      p.devResetProgress();
      say('Fresh install: reload the app');
    }
  };

  return (
    <ZonedBackground zone={zone}>
      <AmbientLife active={active} />
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 10 }]} onLayout={markScreenReady}>
        <View style={styles.top}>
          <Pressable onPress={() => setSettingsOpen(true)} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={6}>
            <Image source={ASSETS.icon.settings} style={styles.settings} contentFit="contain" />
          </Pressable>
          <View style={styles.topMid}>{dailyOk && status.streak >= STREAK_CHIP_FROM ? <StreakChip days={status.streak} /> : null}</View>
          <CoinPill ref={coinRef} coins={coins} onPlus={() => setFreeOpen(true)} />
        </View>

        <Pressable onLongPress={() => setDiagOpen(true)} delayLongPress={DIAGNOSTICS_HOLD_MS} style={styles.title} accessible={false}>
          <GameTitle />
        </Pressable>

        <View style={styles.map}>
          <LevelMap
            key={centerKey}
            count={mapCount}
            highestUnlocked={highestUnlocked}
            stars={stars}
            justUnlocked={justUnlocked}
            onPlay={play}
            zone={zone}
            active={active}
          />
        </View>

        <PlayPulse active={active}>
          <ChunkyButton
            variant="green"
            size="lg"
            label={playHard ? `Play Level ${playLevel} ·` : `Play Level ${playLevel}`}
            accessibilityLabel={`Play level ${playLevel}${playHard ? ', hard' : ''}`}
            trailing={playHard ? <HardTag size={16} /> : undefined}
            onPress={() => play(playLevel)}
          />
        </PlayPulse>

        <BottomNav
          onAlbum={() => router.push('/album')}
          onHome={() => setCenterKey((k) => k + 1)}
          onDaily={() => setDailyManual(true)}
          dailyBadge={dailyOk && status.claimable}
        />
      </View>

      <Toast msg={shownToast} top={insets.top + 90} onHide={onToastHidden} />

      <DailyRewardPopup visible={dailyOpen} status={status} onClaim={onClaimDaily} onClose={closeDaily} />
      <SettingsPopup
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onCredits={() => {
          setSettingsOpen(false);
          setCreditsOpen(true);
        }}
      />
      <PhotoCreditsPopup visible={creditsOpen} onClose={() => setCreditsOpen(false)} />
      <FreeCoinsPopup
        visible={freeOpen}
        left={freeCoinsLeft(freeCoins, today)}
        onWatch={onWatchFreeCoins}
        onClose={() => setFreeOpen(false)}
      />
      {devOpen ? (
        <DevSheet
          items={DEV_ITEMS}
          onAction={onDev}
          onClose={() => setDevOpen(false)}
          bottom={insets.bottom}
          onJump={(n) => {
            setDevOpen(false);
            useProgress.getState().devJumpTo(n);
            play(n);
          }}
        />
      ) : null}

      {diagOpen ? (
        <StartupDiagnostics
          onClose={() => setDiagOpen(false)}
          onDevTools={
            __DEV__
              ? () => {
                  setDiagOpen(false);
                  setDevOpen(true);
                }
              : undefined
          }
        />
      ) : null}

      <View ref={fxRootRef} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="none">
        <FxLayer ref={fx} />
      </View>
    </ZonedBackground>
  );
}

/** Gentle "press me" breathing on the Play button (paused off screen). */
function PlayPulse({ active, children }: { active: boolean; children: React.ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    t.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(t);
  }, [active, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.value * 0.035 }] }));
  return <Animated.View style={[styles.play, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  topMid: { flex: 1, alignItems: 'center' },
  settings: { width: 54, height: 54 },
  title: { alignItems: 'center', marginTop: -6 },
  map: { flex: 1, minHeight: 0 },
  play: { marginHorizontal: 24, marginBottom: 12 },
});
