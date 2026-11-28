import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { COIN_FLY_STAGGER_MS } from '@/config/pourTimeline';
import { ms, TUNING } from '@/config/tuning';
import { sound } from '@/services/sound';
import { ASSETS, colors, fonts } from '@/theme';

export type Point = { x: number; y: number };

/**
 * View-based particles for moments outside a pour: coins flying into the coin
 * pill (collect, daily, free coins) and the red "-N" pop when a booster is
 * bought. Everything during a pour is drawn by the Skia board instead.
 */
export type FxHandle = {
  /** "-200" (spend, red) or other text floating up with a coin. */
  coinPop: (at: Point, text: string, tone?: 'gain' | 'spend') => void;
  /** `count` coins flying in an arc from → to, staggered. */
  coinFly: (from: Point, to: Point, count: number) => void;
  clear: () => void;
};

type P =
  | { id: number; kind: 'coin'; at: Point; text: string; tone: 'gain' | 'spend' }
  | { id: number; kind: 'fly'; from: Point; to: Point; delay: number; side: number };

const COIN_LIFETIME = 1000;
const FLY_COIN = 30;

export const FxLayer = memo(
  forwardRef<FxHandle>(function FxLayer(_props, ref) {
    const [parts, setParts] = useState<P[]>([]);
    const nextId = useRef(1);
    const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

    useEffect(() => {
      const t = timers.current;
      return () => t.forEach(clearTimeout);
    }, []);

    const add = useCallback((ps: P[], lifetime: number) => {
      setParts((cur) => [...cur, ...ps]);
      const ids = new Set(ps.map((p) => p.id));
      const t = setTimeout(() => {
        timers.current.delete(t);
        setParts((cur) => cur.filter((p) => !ids.has(p.id)));
      }, lifetime + 80);
      timers.current.add(t);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        coinPop(at, text, tone = 'gain') {
          add([{ id: nextId.current++, kind: 'coin', at, text, tone }], COIN_LIFETIME);
        },
        coinFly(from, to, count) {
          const ps: P[] = [];
          const stagger = COIN_FLY_STAGGER_MS;
          for (let i = 0; i < count; i++)
            ps.push({
              id: nextId.current++,
              kind: 'fly',
              from: { x: from.x + (Math.random() - 0.5) * 40, y: from.y + (Math.random() - 0.5) * 16 },
              to,
              delay: i * stagger,
              side: (Math.random() - 0.5) * 120,
            });
          add(ps, (count - 1) * stagger + ms(TUNING.coinFlyMs));
          // One pre-mixed file: a clink as the coins reach the pill (timed inside the file).
          sound.coins(count);
        },
        clear() {
          timers.current.forEach(clearTimeout);
          timers.current.clear();
          setParts([]);
        },
      }),
      [add],
    );

    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {parts.map((p) => (p.kind === 'coin' ? <CoinPop key={p.id} p={p} /> : <FlyCoin key={p.id} p={p} />))}
      </View>
    );
  }),
);

function CoinPop({ p }: { p: Extract<P, { kind: 'coin' }> }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: COIN_LIFETIME, easing: Easing.out(Easing.quad) });
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.7 ? 1 : 1 - (t.value - 0.7) / 0.3,
    transform: [
      { translateX: p.at.x - 40 },
      { translateY: p.at.y - 16 - t.value * 56 },
      { scale: t.value < 0.15 ? 0.5 + (t.value / 0.15) * 0.7 : 1.2 - Math.min(0.2, (t.value - 0.15) * 0.6) },
    ],
  }));
  return (
    <Animated.View style={[styles.abs, styles.coinRow, style]}>
      <Text style={[styles.coinText, p.tone === 'spend' && styles.spendText]}>{p.text}</Text>
      <Image source={ASSETS.coin} style={styles.coinImg} contentFit="contain" />
    </Animated.View>
  );
}

function FlyCoin({ p }: { p: Extract<P, { kind: 'fly' }> }) {
  const t = useSharedValue(0);
  const dur = ms(TUNING.coinFlyMs);
  useEffect(() => {
    t.value = withDelay(p.delay, withTiming(1, { duration: dur, easing: Easing.inOut(Easing.cubic) }));
  }, [p, t, dur]);
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const bump = 4 * v * (1 - v);
    return {
      opacity: v === 0 ? 0 : v > 0.92 ? (1 - v) / 0.08 : 1,
      transform: [
        { translateX: p.from.x + (p.to.x - p.from.x) * v + p.side * bump - FLY_COIN / 2 },
        { translateY: p.from.y + (p.to.y - p.from.y) * v - 60 * bump - FLY_COIN / 2 },
        { scale: 0.8 + bump * 0.5 - v * 0.2 },
      ],
    };
  });
  return <Animated.Image source={ASSETS.coin} style={[styles.abs, { width: FLY_COIN, height: FLY_COIN }, style]} />;
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  coinRow: { width: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  coinText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 24,
    textShadowColor: colors.game.coinPopShadow,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  spendText: { color: colors.ui.coinPopMinus, textShadowColor: colors.white },
  coinImg: { width: 24, height: 24 },
});
