import { useCallback, useEffect, useRef } from 'react';
import { scheduleOnRN } from 'react-native-worklets';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { GameTitle } from '@/components/GameTitle';
import { HardTag } from '@/components/HardTag';
import { ms, TUNING } from '@/config/tuning';
import { colors, fonts } from '@/theme';

/**
 * "Level N" pops in (same fast fade + scale as popups), holds, fades out, all
 * within TUNING.introBannerMs. Mount with a new key to replay. onDone fires
 * when the animation really finished (not on a JS timer), so a busy first
 * frame can't cut the banner short.
 * `hard`: "Level 30 · HARD". `biggerTank`: a "Bigger tank!" pill pops in right
 * after the title (first time the player reaches levels 6, 21, 51).
 */
export function LevelBanner({ level, hard = false, biggerTank = false, onDone }: { level: number; hard?: boolean; biggerTank?: boolean; onDone: () => void }) {
  const t = useSharedValue(0); // scale progress 0 → 1
  const o = useSharedValue(0);
  const pill = useSharedValue(0);
  // The animation is set up once on mount; always call the latest onDone
  // (the screen's layout may only be known after mount).
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  const fireDone = useCallback(() => onDoneRef.current(), []);

  useEffect(() => {
    const inMs = ms(TUNING.modalInMs);
    const outMs = ms(TUNING.modalOutMs);
    const hold = Math.max(0, ms(TUNING.introBannerMs) - inMs - outMs);
    t.value = withTiming(1, { duration: inMs, easing: Easing.out(Easing.back(TUNING.modalBack)) });
    pill.value = withDelay(inMs, withTiming(1, { duration: inMs, easing: Easing.out(Easing.back(2.2)) }));
    o.value = withSequence(
      withTiming(1, { duration: inMs * 0.7 }),
      withDelay(
        hold + inMs * 0.3,
        withTiming(0, { duration: outMs }, (finished) => {
          if (finished) scheduleOnRN(fireDone);
        }),
      ),
    );
    // Runs once per mount; a new key replays it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const from = TUNING.modalFromScale;
  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ scale: from + (1 - from) * t.value }],
  }));

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pill.value > 0 ? 1 : 0,
    transform: [{ scale: 0.4 + 0.6 * pill.value }],
  }));

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.inner, style]}>
        <View style={styles.titleRow} accessibilityLabel={hard ? `Level ${level}, hard` : `Level ${level}`}>
          <GameTitle text={hard ? `Level ${level} ·` : `Level ${level}`} size={hard ? 44 : 52} />
          {hard ? (
            <View style={styles.hardTag}>
              <HardTag size={22} />
            </View>
          ) : null}
        </View>
        {biggerTank ? (
          <Animated.View style={[styles.bigger, pillStyle]}>
            <Text style={styles.biggerText}>Bigger tank!</Text>
          </Animated.View>
        ) : (
          <Text style={styles.sub}>Drain the tank!</Text>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', zIndex: 30 },
  inner: { alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hardTag: { marginBottom: 12, transform: [{ rotate: '-6deg' }] },
  bigger: {
    marginTop: 8,
    backgroundColor: colors.game.biggerTankBg,
    borderBottomWidth: 4,
    borderColor: colors.game.biggerTankLip,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  biggerText: { color: colors.white, fontFamily: fonts.bold, fontSize: 21 },
  sub: {
    color: colors.white,
    fontFamily: fonts.semibold,
    fontSize: 19,
    marginTop: 8,
    textShadowColor: colors.game.bannerSub,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
});
