import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import { GameTitle } from '@/components/GameTitle';
import { ScreenBackground } from '@/components/ScreenBackground';
import { ms, TUNING } from '@/config/tuning';
import { ASSETS, colors, fonts } from '@/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Bucket art units (120 x 120), same water shape as the board's buckets.
const VB = 120;
const WATER_CLIP = 'M21.5 44 L31.5 101 A28.5 6 0 0 0 88.5 101 L98.5 44 Z';
const WATER_TOP = 50;
const WATER_BOTTOM = 106;
const BUCKET = 150;
const BAR_W = 240;

const TIPS = [
  'Tip: Full buckets earn coins!',
  'Tip: Scoop from the top of each column.',
  'Tip: Plan ahead. You only have two buckets!',
  'Tip: Every level hides a new photo.',
  'Tip: Stuck? Try a +Bucket booster.',
  'Tip: Freeze stops the timer for 20 seconds.',
];
const TIP_MS = 2200;

/** Water surface: a sine wave across the bucket, tilted by `slosh` (-1..1). */
function wavePath(level: number, phase: number, slosh: number) {
  'worklet';
  const y0 = WATER_BOTTOM - (WATER_BOTTOM - WATER_TOP) * level;
  let d = `M 10 ${VB}`;
  for (let x = 10; x <= 110; x += 5) {
    const tilt = ((x - 60) / 50) * slosh * 5;
    const y = y0 + Math.sin(x / 9 + phase) * 1.8 + tilt;
    d += ` L ${x} ${y.toFixed(2)}`;
  }
  return `${d} L 110 ${VB} Z`;
}

/**
 * Branded loading screen: meadow, the 3D title, a bucket whose water rises with
 * the real preload progress (and sloshes), and a chunky progress bar. Fades out
 * (`visible` = false) in TUNING.loadingFadeMs, then calls onGone.
 */
export function LoadingScreen({ progress, visible, onGone }: { progress: number; visible: boolean; onGone: () => void }) {
  const p = useSharedValue(0);
  const phase = useSharedValue(0);
  const slosh = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 1400, easing: Easing.linear }), -1, false);
    slosh.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => {
      cancelAnimation(phase);
      cancelAnimation(slosh);
    };
  }, [phase, slosh]);

  useEffect(() => {
    p.value = withTiming(progress, { duration: 220, easing: Easing.out(Easing.quad) });
  }, [p, progress]);

  useEffect(() => {
    if (visible) return;
    fade.value = withTiming(0, { duration: ms(TUNING.loadingFadeMs) }, (done) => {
      if (done) {
        cancelAnimation(phase);
        cancelAnimation(slosh);
      }
    });
    const t = setTimeout(onGone, ms(TUNING.loadingFadeMs) + 30);
    return () => clearTimeout(t);
  }, [visible, fade, onGone, phase, slosh]);

  const water = useAnimatedProps(() => ({ d: wavePath(0.15 + 0.75 * p.value, phase.value, slosh.value * 2 - 1) }));
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.04, p.value) }] }));
  const root = useAnimatedStyle(() => ({ opacity: fade.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, root]} pointerEvents={visible ? 'auto' : 'none'}>
      <ScreenBackground>
        <View style={styles.center}>
          <GameTitle />
          <View style={styles.bucket}>
            <Image source={ASSETS.bucket} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} />
            <Svg width={BUCKET} height={BUCKET} viewBox={`0 0 ${VB} ${VB}`} style={StyleSheet.absoluteFill}>
              <Defs>
                <ClipPath id="water">
                  <Path d={WATER_CLIP} />
                </ClipPath>
              </Defs>
              <G clipPath="url(#water)">
                <AnimatedPath animatedProps={water} fill={colors.water.blue.base} opacity={0.92} />
              </G>
            </Svg>
          </View>
          <View style={styles.barLip} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
            <View style={styles.barTrack}>
              <Animated.View style={[styles.barFill, bar]} />
            </View>
          </View>
          <Tip />
        </View>
      </ScreenBackground>
    </Animated.View>
  );
}

/** One tip at a time, crossfading every TIP_MS (starting at a random one). */
function Tip() {
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % TIPS.length), TIP_MS);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={styles.tipBox}>
      <Animated.Text key={i} entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={styles.tip}>
        {TIPS[i]}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tipBox: { height: 24, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginTop: -12 },
  tip: {
    position: 'absolute',
    color: colors.white,
    fontFamily: fonts.semibold,
    fontSize: 16,
    textShadowColor: colors.game.bannerSub,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
  root: { zIndex: 1000, backgroundColor: colors.splash },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28, paddingBottom: 40 },
  bucket: { width: BUCKET, height: BUCKET },
  barLip: { width: BAR_W, borderRadius: 16, backgroundColor: colors.ui.pillLip, paddingBottom: 5 },
  barTrack: { height: 26, borderRadius: 16, backgroundColor: colors.white, overflow: 'hidden', padding: 4 },
  barFill: { flex: 1, borderRadius: 12, backgroundColor: colors.button.green.bottom, transformOrigin: 'left' },
});
