import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { sound } from '@/services/sound';
import { button, fonts, radii, sizes, type ButtonVariant } from '@/theme';

type Props = {
  variant: ButtonVariant;
  label: string;
  icon?: ReactNode;
  /** Shown after the label (e.g. a HARD tag). */
  trailing?: ReactNode;
  /** Defaults to the label. */
  accessibilityLabel?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** 'lg' = the home "Play" button: 70px tall, radius 24, 9px lip. */
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
};

const SIZES = {
  md: { lip: sizes.lip, radius: radii.button, minHeight: sizes.touch + 6, font: 20 },
  lg: { lip: 9, radius: 24, minHeight: 70 - 9, font: 28 },
} as const;

const PRESS_MS = 70;

/**
 * Gradient face on top of a solid darker "lip". Pressing moves the face down
 * by pressTravel while the lip shrinks by the same amount, so the bottom edge
 * stays put and the button looks physically pushed in.
 */
export function ChunkyButton({ variant, label, icon, trailing, accessibilityLabel, onPress, disabled, size = 'md', style }: Props) {
  const pressed = useSharedValue(0);
  const c = button[disabled ? 'gray' : variant];
  const z = SIZES[size];

  // PERF: transform only. The lip is a static layer under the face; pressing
  // slides the face down over it (animating paddingBottom re-ran layout).
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: pressed.value * sizes.pressTravel }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPressIn={() => {
        pressed.value = withTiming(1, { duration: PRESS_MS });
        haptics.light();
        sound.play('click');
      }}
      onPressOut={() => {
        pressed.value = withTiming(0, { duration: PRESS_MS });
      }}
      onPress={onPress}
      style={[styles.hit, disabled && styles.disabled, style]}
    >
      {/* Reserve the travel distance so pressing doesn't shift layout below. */}
      <View style={{ paddingBottom: sizes.pressTravel }}>
        <View style={{ paddingBottom: z.lip }}>
          <View style={[styles.lip, { top: z.lip, borderRadius: z.radius, backgroundColor: c.lip }]} />
          <Animated.View style={faceStyle}>
            <LinearGradient colors={[c.top, c.bottom]} style={[styles.face, { borderRadius: z.radius, minHeight: z.minHeight }]}>
              {icon ? <View style={styles.icon}>{icon}</View> : null}
              <Text style={[styles.label, { fontSize: z.font }]} numberOfLines={1} adjustsFontSizeToFit>
                {label}
              </Text>
              {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
            </LinearGradient>
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trailing: { marginLeft: 8 },
  hit: { minHeight: sizes.touch, minWidth: sizes.touch },
  disabled: { opacity: 0.6 },
  lip: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  face: {
    minHeight: sizes.touch + 6,
    borderRadius: radii.button,
    paddingHorizontal: 20,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  icon: { alignItems: 'center', justifyContent: 'center' },
  label: {
    color: '#fff',
    fontFamily: fonts.bold,
    fontSize: 20,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
});
