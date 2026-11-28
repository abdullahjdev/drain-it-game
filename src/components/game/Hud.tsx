import { forwardRef, memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { CoinPill } from '@/components/CoinPill';
import { Pill } from '@/components/Pill';
import { useProgress } from '@/state/progress';
import { ASSETS, colors, fonts, sizes } from '@/theme';

type Props = {
  level: number;
  onPause: () => void;
  /** Dev only: long-press on the level pill. */
  onLevelLongPress?: () => void;
};

/** The ref goes on the coin icon (target for flying coins). */
export const Hud = memo(
  forwardRef<View, Props>(function Hud({ level, onPause, onLevelLongPress }, coinRef) {
    return (
      <>
        <Pill
          onLongPress={onLevelLongPress}
          label={
            <Text style={styles.level}>
              Level <Text style={styles.levelNum}>{level}</Text>
            </Text>
          }
        />
        <View style={styles.coins}>
          <HudCoins ref={coinRef} />
        </View>
        <Pressable onPress={onPause} accessibilityRole="button" accessibilityLabel="Pause" hitSlop={6}>
          <Image source={ASSETS.icon.pause} style={styles.pause} contentFit="contain" />
        </Pressable>
      </>
    );
  }),
);

/** Only this subscribes to coins, so a +5 re-renders just the pill. */
const HudCoins = forwardRef<View>(function HudCoins(_props, ref) {
  const coins = useProgress((s) => s.coins);
  return <CoinPill ref={ref} coins={coins} size="md" />;
});

const styles = StyleSheet.create({
  level: { color: colors.ink, fontFamily: fonts.bold, fontSize: 18, paddingLeft: 6 },
  levelNum: { color: colors.game.levelNumber },
  coins: { marginLeft: 'auto' },
  pause: { width: sizes.touch + 4, height: sizes.touch + 4 },
});
