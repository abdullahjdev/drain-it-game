import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { FAKE_AD_SECONDS, registerAdPresenter, type AdRequest } from '@/services/ads.web';
import { fonts } from '@/theme';
import { AdNoticeToast } from './AdNoticeToast';

/**
 * Web only: full-screen FAKE ad (AdMob has no web SDK). Mount once at the
 * root, above everything. Native uses AdHost.tsx (real AdMob).
 */
export function AdHost() {
  return (
    <>
      <FakeAds />
      <AdNoticeToast />
    </>
  );
}

function FakeAds() {
  const [current, setCurrent] = useState<{ id: number; req: AdRequest } | null>(null);

  useEffect(() => {
    let nextId = 0;
    return registerAdPresenter((req) => setCurrent({ id: ++nextId, req }));
  }, []);

  if (!current) return null;
  // Keyed by id so back-to-back ads always get a fresh countdown.
  return <FakeAd key={current.id} req={current.req} onDone={() => setCurrent(null)} />;
}

function FakeAd({ req, onDone }: { req: AdRequest; onDone: () => void }) {
  const [left, setLeft] = useState(FAKE_AD_SECONDS);
  const progress = useSharedValue(0);
  const rewarded = req.kind === 'rewarded';

  useEffect(() => {
    progress.value = withTiming(1, { duration: FAKE_AD_SECONDS * 1000, easing: Easing.linear });
    let t = FAKE_AD_SECONDS;
    let finish: ReturnType<typeof setTimeout> | undefined;
    const iv = setInterval(() => {
      t -= 1;
      setLeft(t);
      if (t <= 0) {
        clearInterval(iv);
        finish = setTimeout(() => {
          onDone();
          req.resolve(true);
        }, 550);
      }
    }, 1000);
    return () => {
      clearInterval(iv);
      if (finish) clearTimeout(finish);
    };
    // Runs once per ad; req/onDone are stable for this instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const done = left <= 0;
  const title = done ? 'Thanks for watching!' : 'Ad playing...';
  const sub = rewarded
    ? done
      ? 'Reward unlocked!'
      : `Reward in ${left}`
    : done
      ? 'Closing...'
      : `Closes in ${left}`;

  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={styles.backdrop}>
      <View style={styles.box}>
        <LinearGradient colors={['#6CC8FF', '#A56CFF', '#FF5A8C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fake}>
          <Text style={styles.tag}>AD</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.placement}>{req.placement}</Text>
        </LinearGradient>
        <Text style={styles.count}>{sub}</Text>
        <View style={styles.bar}>
          <Animated.View style={[styles.fillClip, fillStyle]}>
            <LinearGradient colors={['#FFD84A', '#FF7A1A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10,5,25,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  box: { width: '84%', maxWidth: 330 },
  fake: {
    height: 220,
    borderRadius: 22,
    marginVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tag: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    color: '#fff',
    fontFamily: fonts.bold,
    fontSize: 12,
    overflow: 'hidden',
  },
  title: {
    color: '#fff',
    fontFamily: fonts.bold,
    fontSize: 26,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  placement: { color: '#fff', opacity: 0.9, fontFamily: fonts.medium, fontSize: 14 },
  count: { color: '#fff', opacity: 0.85, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', marginBottom: 10 },
  bar: { height: 12, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  fillClip: { height: '100%', borderRadius: 8, overflow: 'hidden' },
});
