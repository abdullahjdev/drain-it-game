import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ASSETS, colors } from '@/theme';

/**
 * Home background: meadow, ocean and sunset stacked; the upper two fade in as
 * `zone` (0 … 2, from the map's scroll position) moves up. Opacity only.
 */
export function ZonedBackground({ zone, children }: { zone: SharedValue<number>; children?: ReactNode }) {
  const ocean = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, zone.value)) }));
  const sunset = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, zone.value - 1)) }));
  return (
    <View style={styles.root}>
      <LinearGradient colors={colors.bgGradient} style={StyleSheet.absoluteFill} />
      <Image source={ASSETS.zones[0]} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
      <Animated.View style={[StyleSheet.absoluteFill, ocean]} pointerEvents="none">
        <Image source={ASSETS.zones[1]} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, sunset]} pointerEvents="none">
        <Image source={ASSETS.zones[2]} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
      </Animated.View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.splash },
});
