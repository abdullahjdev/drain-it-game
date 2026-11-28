import { memo, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ASSETS, colors } from '@/theme';

/**
 * Idle life on home: slow drifting clouds, a few rising bubbles, twinkling
 * sparkles. Transform/opacity only, a handful of views, and everything stops
 * while `active` is false (home not on screen).
 */
export const AmbientLife = memo(function AmbientLife({ active }: { active: boolean }) {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Cloud active={active} y={height * 0.16} size={1} dur={52000} from={-0.3} width={width} />
      <Cloud active={active} y={height * 0.42} size={0.7} dur={70000} from={0.45} width={width} />
      <Cloud active={active} y={height * 0.62} size={0.85} dur={61000} from={0.9} width={width} />
      {BUBBLES.map((b, i) => (
        <Bubble key={i} active={active} x={b.x * width} size={b.size} delay={b.delay} height={height} />
      ))}
      {SPARKS.map((s, i) => (
        <Sparkle key={i} active={active} x={s.x * width} y={s.y * height} delay={s.delay} />
      ))}
    </View>
  );
});

const BUBBLES = [
  { x: 0.08, size: 26, delay: 0 },
  { x: 0.9, size: 20, delay: 2600 },
  { x: 0.18, size: 16, delay: 5200 },
  { x: 0.82, size: 30, delay: 7400 },
];
const SPARKS = [
  { x: 0.12, y: 0.3, delay: 0 },
  { x: 0.88, y: 0.24, delay: 900 },
  { x: 0.78, y: 0.55, delay: 1900 },
  { x: 0.1, y: 0.68, delay: 2800 },
];

/** A soft cloud made of three white circles, drifting left → right forever. */
function Cloud({ active, y, size, dur, from, width }: { active: boolean; y: number; size: number; dur: number; from: number; width: number }) {
  const t = useSharedValue(from);
  useEffect(() => {
    if (!active) return;
    // Continue from where it is, then loop across the full width.
    const rest = Math.max(0.05, 1.2 - t.value);
    t.value = withTiming(1.2, { duration: dur * (rest / 1.5), easing: Easing.linear }, (done) => {
      if (!done) return;
      t.value = -0.3;
      t.value = withRepeat(withTiming(1.2, { duration: dur, easing: Easing.linear }), -1, false);
    });
    return () => cancelAnimation(t);
  }, [active, dur, t]);
  const w = 110 * size;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: t.value * width - w / 2 }] }));
  return (
    <Animated.View style={[styles.cloud, { top: y, width: w, height: w * 0.5 }, style]}>
      <View style={[styles.puff, { left: 0, top: w * 0.18, width: w * 0.45, height: w * 0.32 }]} />
      <View style={[styles.puff, { left: w * 0.22, top: 0, width: w * 0.5, height: w * 0.5 }]} />
      <View style={[styles.puff, { left: w * 0.55, top: w * 0.14, width: w * 0.45, height: w * 0.36 }]} />
    </Animated.View>
  );
}

function Bubble({ active, x, size, delay, height }: { active: boolean; x: number; size: number; delay: number; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 9000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(t);
  }, [active, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.1 ? t.value * 7 : t.value > 0.8 ? (1 - t.value) * 3.5 : 0.7,
    transform: [{ translateY: height * (0.92 - t.value * 0.75) }, { translateX: Math.sin(t.value * 12) * 10 }],
  }));
  return (
    <Animated.View style={[styles.abs, { left: x - size / 2 }, style]}>
      <Image source={ASSETS.fx.bubble} style={{ width: size, height: size }} contentFit="contain" transition={0} />
    </Animated.View>
  );
}

function Sparkle({ active, x, y, delay }: { active: boolean; x: number; y: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(t);
  }, [active, delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value * 0.9, transform: [{ scale: 0.5 + t.value * 0.5 }, { rotate: `${t.value * 45}deg` }] }));
  return (
    <Animated.View style={[styles.abs, { left: x - 11, top: y - 11 }, style]}>
      <Image source={ASSETS.fx.sparkle} style={styles.spark} contentFit="contain" transition={0} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', top: 0 },
  cloud: { position: 'absolute', left: 0 },
  puff: { position: 'absolute', borderRadius: 999, backgroundColor: colors.home.cloud },
  spark: { width: 22, height: 22 },
});
