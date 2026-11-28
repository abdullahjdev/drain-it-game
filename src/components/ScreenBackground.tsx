import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { ASSETS, colors } from '@/theme';

/** Brand gradient with the meadow image on top (cover). Handles no safe areas itself. */
export function ScreenBackground({ children }: { children?: ReactNode }) {
  return (
    <View style={styles.root}>
      <LinearGradient colors={colors.bgGradient} style={StyleSheet.absoluteFill} />
      <Image source={ASSETS.background} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.splash },
});
