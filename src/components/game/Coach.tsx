import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { fadeOut, popIn } from '@/components/anim';
import { colors, fonts } from '@/theme';

export type CoachMsg = {
  id: number;
  text: string;
  /** Bubble anchor (screen root coords): the bubble sits above it, centered. */
  at: { x: number; y: number };
  /** A finger tapping at this point. */
  finger?: { x: number; y: number };
  /** A pulsing ring around this rect. */
  ring?: { x: number; y: number; w: number; h: number };
};

const BUBBLE_W = 250;

/**
 * FTUE coach mark: a speech bubble, optionally with a tapping finger or a
 * pulsing highlight ring. Never blocks: it takes no touches (the game stays
 * playable under it) and the screen removes it on the next relevant action.
 * Transform/opacity animations only.
 */
export const Coach = memo(function Coach({ msg, width }: { msg: CoachMsg | null; width: number }) {
  if (!msg) return null;
  const left = Math.max(12, Math.min(width - BUBBLE_W - 12, msg.at.x - BUBBLE_W / 2));
  return (
    <View key={msg.id} style={StyleSheet.absoluteFill} pointerEvents="none">
      {msg.ring ? <Ring rect={msg.ring} /> : null}
      <Animated.View entering={popIn} exiting={fadeOut} style={[styles.bubbleWrap, { left, top: msg.at.y }]}>
        <View style={styles.lip}>
          <View style={styles.bubble}>
            <Text style={styles.text}>{msg.text}</Text>
          </View>
        </View>
      </Animated.View>
      {msg.finger ? <Finger at={msg.finger} /> : null}
    </View>
  );
});

function Finger({ at }: { at: { x: number; y: number } }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(t);
  }, [t]);
  // The fingertip (top-left of the glyph) taps the point.
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: 10 - t.value * 10 }, { scale: 1 - t.value * 0.08 }] }));
  return (
    <Animated.View entering={popIn} style={[styles.finger, { left: at.x - 14, top: at.y - 4 }, style]}>
      <Text style={styles.fingerGlyph} accessible={false}>
        👆
      </Text>
    </Animated.View>
  );
}

function Ring({ rect }: { rect: { x: number; y: number; w: number; h: number } }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(t);
  }, [t]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 + t.value * 0.45, transform: [{ scale: 1 + t.value * 0.03 }] }));
  const pad = 6;
  return (
    <Animated.View
      entering={popIn}
      style={[styles.ring, { left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2 }, style]}
    />
  );
}

const styles = StyleSheet.create({
  bubbleWrap: { position: 'absolute', width: BUBBLE_W, zIndex: 70 },
  lip: { backgroundColor: colors.game.coachLip, borderRadius: 18, paddingBottom: 4 },
  bubble: { backgroundColor: colors.game.coachBg, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  text: { color: colors.game.coachText, fontFamily: fonts.bold, fontSize: 17, textAlign: 'center' },
  finger: { position: 'absolute', zIndex: 71 },
  fingerGlyph: { fontSize: 40 },
  ring: { position: 'absolute', borderRadius: 24, borderWidth: 4, borderColor: colors.game.coachRing, zIndex: 69 },
});
