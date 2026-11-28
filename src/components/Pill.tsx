import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, fonts, radii, sizes } from '@/theme';

type Props = {
  /** Text, or a custom element (e.g. <Text> with a colored part). */
  label: string | number | ReactNode;
  /** Image shown on the left (e.g. ASSETS.coin). */
  icon?: ImageSource | number;
  /** Extra element on the right (e.g. a "+" button). */
  trailing?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** White→lilac HUD pill with a lip. Used for level number, coins, etc. */
export function Pill({ label, icon, trailing, onPress, onLongPress, style }: Props) {
  const content = (
    <View style={styles.lip}>
      <LinearGradient colors={[colors.cardTop, colors.cardBottom]} style={styles.face}>
        {icon != null ? <Image source={icon} style={styles.icon} contentFit="contain" /> : null}
        {typeof label === 'string' || typeof label === 'number' ? <Text style={styles.label}>{label}</Text> : label}
        {trailing}
      </LinearGradient>
    </View>
  );
  if (!onPress && !onLongPress) return <View style={style}>{content}</View>;
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" style={style}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lip: {
    backgroundColor: colors.cardLip,
    borderRadius: radii.pill,
    paddingBottom: 4,
    alignSelf: 'flex-start',
  },
  face: {
    minHeight: sizes.touch,
    borderRadius: radii.pill,
    paddingLeft: 8,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  icon: { width: 30, height: 30 },
  label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 20 },
});
