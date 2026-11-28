import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { sound } from '@/services/sound';
import { button, colors, sizes } from '@/theme';

const W = 60;
const H = 32;
const KNOB = 26;

/** Chunky on/off switch (green when on) with a bottom lip. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const t = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    t.value = withTiming(value ? 1 : 0, { duration: 140 });
  }, [value, t]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [colors.ui.toggleOff, button.green.bottom]),
    borderBottomColor: interpolateColor(t.value, [0, 1], [colors.ui.toggleOffLip, button.green.lip]),
  }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: t.value * (W - KNOB - 6) }] }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      onPress={() => {
        haptics.selection();
        sound.play('click');
        onChange(!value);
      }}
      style={styles.hit}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]}>
          <View style={styles.knobShine} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { minHeight: sizes.touch, justifyContent: 'center' },
  track: { width: W, height: H + 4, borderRadius: (H + 4) / 2, borderBottomWidth: 4, padding: 3, justifyContent: 'center' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: colors.ui.toggleKnob,
    shadowColor: colors.ui.softShadow,
    shadowOpacity: 1,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  knobShine: { position: 'absolute', left: 6, top: 4, width: 10, height: 5, borderRadius: 3, backgroundColor: colors.cardBottom },
});
