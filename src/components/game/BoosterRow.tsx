import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptics } from '@/services/haptics';
import { ASSETS, button, colors, fonts, radii, sizes, type BoosterName } from '@/theme';

export type BoosterBadge = { kind: 'count'; n: number } | { kind: 'price'; n: number } | { kind: 'max' };
export type BoosterState = { enabled: boolean; badge: BoosterBadge };

type Props = {
  height: number;
  boosters: Record<BoosterName, BoosterState>;
  onPress: (b: BoosterName) => void;
};

const LABELS: Record<BoosterName, string> = { bucketPlus: '+Bucket', freeze: 'Freeze', undo: 'Undo' };
const ORDER: BoosterName[] = ['bucketPlus', 'freeze', 'undo'];

export const BoosterRow = memo(function BoosterRow({ height, boosters, onPress }: Props) {
  return (
    <View style={styles.row}>
      {ORDER.map((b) => (
        <BoosterButton key={b} name={b} height={height} state={boosters[b]} onPress={onPress} />
      ))}
    </View>
  );
});

function BoosterButton({
  name,
  height,
  state,
  onPress,
}: {
  name: BoosterName;
  height: number;
  state: BoosterState;
  onPress: (b: BoosterName) => void;
}) {
  const pressed = useSharedValue(0);
  // PERF: transform only; the lip is a static layer the face slides over.
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: pressed.value * 4 }] }));
  const icon = Math.min(height - 18, 44);
  const b = state.badge;

  return (
    <Pressable
      style={[styles.hit, !state.enabled && styles.off]}
      accessibilityRole="button"
      accessibilityLabel={`${LABELS[name]}${b.kind === 'count' ? `, ${b.n} owned` : b.kind === 'price' ? `, ${b.n} coins` : ''}`}
      accessibilityState={{ disabled: !state.enabled }}
      onPressIn={() => {
        pressed.value = withTiming(1, { duration: 70 });
        haptics.light();
      }}
      onPressOut={() => {
        pressed.value = withTiming(0, { duration: 70 });
      }}
      onPress={() => onPress(name)}
    >
      <View style={{ paddingBottom: 4 }}>
        <View style={{ paddingBottom: 5 }}>
          <View style={styles.lip} />
          <Animated.View style={face}>
            <LinearGradient colors={[colors.cardTop, colors.cardBottom]} style={[styles.face, { height: height - 9 }]}>
              <View>
                <Image source={ASSETS.booster[name]} style={{ width: icon, height: icon }} contentFit="contain" />
                {b.kind === 'count' ? (
                  <View style={styles.count}>
                    <Text style={styles.countText}>{b.n}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.txt}>
                <Text style={styles.label} numberOfLines={1}>
                  {LABELS[name]}
                </Text>
                {b.kind === 'price' ? (
                  <View style={styles.price}>
                    <Image source={ASSETS.coin} style={styles.priceCoin} contentFit="contain" />
                    <Text style={styles.priceText}>{b.n}</Text>
                  </View>
                ) : b.kind === 'max' ? (
                  <View style={[styles.price, styles.max]}>
                    <Text style={[styles.priceText, styles.maxText]}>MAX</Text>
                  </View>
                ) : null}
              </View>
            </LinearGradient>
          </Animated.View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  hit: { flex: 1, minHeight: sizes.touch },
  off: { opacity: 0.55 },
  lip: { position: 'absolute', left: 0, right: 0, bottom: 0, top: 5, backgroundColor: colors.cardLip, borderRadius: radii.button },
  face: {
    borderRadius: radii.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 5,
  },
  count: {
    position: 'absolute',
    right: -6,
    top: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: button.green.bottom,
    borderWidth: 2,
    borderColor: colors.white,
  },
  countText: { color: colors.white, fontFamily: fonts.bold, fontSize: 11 },
  txt: { alignItems: 'flex-start', flexShrink: 1 },
  label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
  price: {
    marginTop: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 8,
    paddingLeft: 2,
    paddingRight: 6,
    paddingVertical: 1,
    backgroundColor: colors.game.freezeBadgeBg,
  },
  priceCoin: { width: 14, height: 14 },
  priceText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 11 },
  max: { backgroundColor: colors.ui.progressTrack, paddingLeft: 6 },
  maxText: { color: colors.ui.muted },
});
