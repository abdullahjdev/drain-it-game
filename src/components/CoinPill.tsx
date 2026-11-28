import { forwardRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { ms, TUNING } from '@/config/tuning';
import { ASSETS, colors, fonts, radii } from '@/theme';

/** Shows `value`, ticking up/down over TUNING.counterTickMs whenever it changes. */
export function useTickingNumber(value: number): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = Date.now();
    const dur = ms(TUNING.counterTickMs);
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / dur);
      const v = Math.round(start + (value - start) * (1 - (1 - k) * (1 - k)));
      from.current = v;
      setShown(v);
      if (k >= 1) clearInterval(id);
    }, 16);
    return () => clearInterval(id);
  }, [value]);
  return shown;
}

type Props = {
  coins: number;
  /** Shows the green "+" tile overlapping the right edge. */
  onPlus?: () => void;
  size?: 'md' | 'lg';
};

/**
 * Coin pill (spec): white→lilac, radius 16, 6px lip #B9A2F7, coin overlapping
 * the left edge, count in Fredoka 700 20px, green plus tile overlapping the right.
 * The ref goes on the coin image (target for flying coins).
 */
export const CoinPill = forwardRef<View, Props>(function CoinPill({ coins, onPlus, size = 'lg' }, coinRef) {
  const shown = useTickingNumber(coins);
  const coin = size === 'lg' ? 50 : 40;
  const plus = size === 'lg' ? 42 : 36;
  const h = size === 'lg' ? 40 : 36;
  return (
    <View style={[styles.wrap, { paddingLeft: coin * 0.55, paddingRight: onPlus ? plus * 0.55 : 0 }]}>
      <View style={styles.lip}>
        <LinearGradient
          colors={[colors.cardTop, colors.cardBottom]}
          style={[styles.face, { height: h, paddingLeft: coin * 0.5 + 6, paddingRight: onPlus ? plus * 0.5 + 8 : 16 }]}
        >
          <Text style={styles.count} accessibilityLabel={`${coins} coins`}>
            {shown}
          </Text>
        </LinearGradient>
      </View>
      <View ref={coinRef} collapsable={false} style={[styles.coin, { width: coin, height: coin, top: (h + 6 - coin) / 2 }]}>
        <Image source={ASSETS.coin} style={StyleSheet.absoluteFill} contentFit="contain" />
      </View>
      {onPlus ? (
        <Pressable
          onPress={onPlus}
          accessibilityRole="button"
          accessibilityLabel="Get free coins"
          hitSlop={6}
          style={[styles.plus, { width: plus, height: plus, top: (h + 6 - plus) / 2 }]}
        >
          <Image source={ASSETS.icon.plus} style={StyleSheet.absoluteFill} contentFit="contain" />
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  lip: { backgroundColor: colors.ui.pillLip, borderRadius: radii.pill, paddingBottom: 6, minWidth: 96 },
  face: { borderRadius: radii.pill, justifyContent: 'center', alignItems: 'flex-start' },
  count: { color: colors.ink, fontFamily: fonts.bold, fontSize: 20 },
  coin: { position: 'absolute', left: 0 },
  plus: { position: 'absolute', right: 0 },
});
