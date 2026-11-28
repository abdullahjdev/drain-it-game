import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { TUNING } from '@/config/tuning';
import { ASSETS, colors, fonts } from '@/theme';

type Props = {
  /** 0..1 fill, animated by the timer hook. */
  progress: SharedValue<number>;
  seconds: number;
  /** Seconds of freeze left; 0 = not frozen. */
  freeze: number;
  /** False when the game is over (stops the danger pulse). */
  active: boolean;
};

const H = 28;

export function formatTime(s: number) {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export const TimerBar = memo(function TimerBar({ progress, seconds, freeze, active }: Props) {
  const iced = freeze > 0;
  const danger = !iced && active && seconds <= TUNING.timerDangerAt;
  const warn = !iced && !danger && seconds <= TUNING.timerWarnAt;
  const fill = iced ? colors.game.timerIced : danger ? colors.game.timerDanger : warn ? colors.game.timerWarn : colors.game.timerOk;

  const pulse = useSharedValue(0);
  useEffect(() => {
    if (danger) pulse.value = withRepeat(withTiming(1, { duration: 480, easing: Easing.inOut(Easing.quad) }), -1, true);
    else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 150 });
    }
  }, [danger, pulse]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.035 }] }));
  // PERF: the fill is full width and slides left inside a clip (transform only);
  // animating `width` re-ran native layout on every frame of the whole level.
  const trackW = useSharedValue(0);
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - Math.max(0, Math.min(1, progress.value))) * trackW.value }],
  }));

  return (
    <Animated.View style={[styles.wrap, barStyle]}>
      <View style={styles.track}>
        <View style={styles.fillClip} onLayout={(e) => trackW.set(e.nativeEvent.layout.width)}>
          <Animated.View style={[styles.fill, fillStyle]}>
            <LinearGradient colors={fill} style={StyleSheet.absoluteFill} />
            <View style={styles.gloss} />
          </Animated.View>
        </View>
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.text}>{formatTime(seconds)}</Text>
        </View>
        {iced ? (
          <View style={styles.freeze}>
            <Image source={ASSETS.booster.freeze} style={styles.freezeIcon} contentFit="contain" />
            <Text style={styles.freezeText}>{Math.ceil(freeze)}</Text>
          </View>
        ) : null}
      </View>
      <Image source={ASSETS.timer} style={styles.icon} contentFit="contain" />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrap: { height: 44, justifyContent: 'center', paddingLeft: 22 },
  track: {
    height: H,
    borderRadius: H / 2,
    backgroundColor: colors.game.timerTrack,
    borderBottomWidth: 3,
    borderColor: colors.game.timerTrackBorder,
    padding: 3,
    paddingLeft: 22,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fillClip: { height: '100%', borderRadius: (H - 6) / 2, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', borderRadius: (H - 6) / 2, overflow: 'hidden' },
  gloss: {
    position: 'absolute',
    left: 6,
    right: 6,
    top: 2,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.game.timerGloss,
  },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  text: {
    color: colors.game.timerText,
    fontFamily: fonts.bold,
    fontSize: 16,
    textShadowColor: colors.game.timerTextShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  freeze: {
    position: 'absolute',
    right: 5,
    top: 2,
    bottom: 5,
    borderRadius: 10,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.game.freezeBadgeBg,
  },
  freezeIcon: { width: 16, height: 16 },
  freezeText: { color: colors.game.freezeBadgeText, fontFamily: fonts.bold, fontSize: 13 },
  icon: { position: 'absolute', left: 0, width: 44, height: 44 },
});
