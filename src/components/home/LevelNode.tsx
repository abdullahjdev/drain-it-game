import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { HardTag } from '@/components/HardTag';
import { ms, TUNING } from '@/config/tuning';
import { ASSETS, colors, fonts } from '@/theme';

export type NodeKind = 'done' | 'current' | 'locked';

const SPEC = {
  done: { size: 68, lip: 7, ring: 4, font: 26 },
  current: { size: 84, lip: 9, ring: 5, font: 34 },
  locked: { size: 64, lip: 5, ring: 4, font: 0 },
} as const;

/** Outer box every node is centered in (the current node's size + its glow). */
export const NODE_BOX = 120;

function Circle({ kind, level }: { kind: NodeKind; level: number }) {
  const s = SPEC[kind];
  const grad = kind === 'done' ? colors.home.done : kind === 'current' ? colors.home.current : colors.home.locked;
  const lip = kind === 'done' ? colors.home.doneLip : kind === 'current' ? colors.home.currentLip : colors.home.lockedLip;
  const shadow = kind === 'done' ? colors.home.doneTextShadow : colors.home.currentTextShadow;
  return (
    <View style={[styles.lip, { width: s.size, height: s.size + s.lip, borderRadius: s.size / 2, backgroundColor: lip }]}>
      <LinearGradient
        colors={grad}
        style={[styles.face, { width: s.size, height: s.size, borderRadius: s.size / 2, borderWidth: s.ring }]}
      >
        {kind === 'locked' ? (
          <Image source={ASSETS.lock} style={{ width: s.size * 0.52, height: s.size * 0.52 }} contentFit="contain" />
        ) : (
          <Text style={[styles.num, { fontSize: s.font, textShadowColor: shadow }]}>{level}</Text>
        )}
      </LinearGradient>
    </View>
  );
}

function Stars({ earned }: { earned: number }) {
  return (
    <View style={styles.stars}>
      {[0, 1, 2].map((i) => (
        <Image
          key={i}
          source={i < earned ? ASSETS.star.full : ASSETS.star.empty}
          style={[styles.star, i === 1 && styles.starMid]}
          contentFit="contain"
        />
      ))}
    </View>
  );
}

function Glow({ animate }: { animate: boolean }) {
  const p = useSharedValue(0);
  useEffect(() => {
    // Paused while home isn't on screen (e.g. a level is being played on top of it).
    if (!animate) return;
    p.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(p);
  }, [p, animate]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 + p.value * 0.45, transform: [{ scale: 1 + p.value * 0.12 }] }));
  return <Animated.View pointerEvents="none" style={[styles.glow, style]} />;
}

type Props = {
  level: number;
  kind: NodeKind;
  stars: number;
  /** Every 10th level: red "HARD" tag under the node. */
  hard?: boolean;
  /** Which side the "You are here!" tag goes on. */
  tagSide: 'left' | 'right';
  /** Play the locked → current flip on mount (a level just got unlocked). */
  unlocking: boolean;
  /** Idle pulse runs (home on screen). */
  animate?: boolean;
  onPress: (level: number) => void;
};

export const LevelNode = memo(function LevelNode({ level, kind, stars, hard = false, tagSide, unlocking, animate = true, onPress }: Props) {
  // 0 = showing locked, 1 = showing the real state.
  const flip = useSharedValue(unlocking ? 0 : 1);
  useEffect(() => {
    if (!unlocking) return;
    flip.value = withDelay(
      ms(TUNING.unlockNodeDelayMs),
      withTiming(1, { duration: ms(TUNING.unlockNodeMs), easing: Easing.out(Easing.back(1.6)) }),
    );
  }, [unlocking, flip]);
  const realStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, flip.value * 1.5),
    transform: [{ scale: 0.6 + flip.value * 0.4 }],
  }));
  const lockedStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, flip.value * 1.5), transform: [{ scale: 1 + flip.value * 0.3 }] }));

  const tappable = kind !== 'locked';
  return (
    <Pressable
      onPress={() => onPress(level)}
      disabled={!tappable}
      accessibilityRole="button"
      accessibilityLabel={`${kind === 'locked' ? `Level ${level}, locked` : `Play level ${level}`}${hard ? ', hard' : ''}`}
      style={styles.box}
    >
      {kind === 'current' ? <Glow animate={animate} /> : null}
      {kind === 'done' ? <Stars earned={stars} /> : null}
      <Animated.View style={realStyle}>
        <Circle kind={kind} level={level} />
      </Animated.View>
      {unlocking ? (
        <Animated.View style={[styles.overlay, lockedStyle]} pointerEvents="none">
          <Circle kind="locked" level={level} />
        </Animated.View>
      ) : null}
      {hard ? (
        <View style={[styles.hard, kind === 'current' && styles.hardCurrent]} pointerEvents="none">
          <HardTag size={12} />
        </View>
      ) : null}
      {kind === 'current' ? (
        <Animated.View style={[styles.tag, tagSide === 'left' ? styles.tagLeft : styles.tagRight, realStyle]} pointerEvents="none">
          <Text style={styles.tagText} numberOfLines={1}>
            You are here!
          </Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  box: { width: NODE_BOX, height: NODE_BOX, alignItems: 'center', justifyContent: 'center' },
  lip: { alignItems: 'center' },
  face: { alignItems: 'center', justifyContent: 'center', borderColor: colors.home.ring },
  num: { color: colors.white, fontFamily: fonts.bold, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  stars: { position: 'absolute', top: -8, flexDirection: 'row', alignItems: 'flex-end', gap: 0, zIndex: 2 },
  star: { width: 26, height: 26 },
  starMid: { width: 32, height: 32, marginBottom: 4 },
  glow: {
    position: 'absolute',
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: colors.home.currentGlow,
  },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  hard: { position: 'absolute', bottom: 16, zIndex: 3 },
  hardCurrent: { bottom: 6 },
  tag: {
    position: 'absolute',
    top: 38,
    width: 112,
    alignItems: 'center',
    backgroundColor: colors.home.tagBg,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowColor: colors.ui.softShadow,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  tagLeft: { right: NODE_BOX - 14 },
  tagRight: { left: NODE_BOX - 14 },
  tagText: { color: colors.home.tagText, fontFamily: fonts.bold, fontSize: 14 },
});
