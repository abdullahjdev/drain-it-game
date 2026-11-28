import { memo, useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { ms, TUNING } from '@/config/tuning';
import { colors, fonts } from '@/theme';

export type ToastMsg = { id: number; text: string };

/** One toast at a time; a new id replaces the current one. */
export const Toast = memo(function Toast({ msg, top, onHide }: { msg: ToastMsg | null; top: number; onHide: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onHide, ms(TUNING.toastMs));
    return () => clearTimeout(t);
  }, [msg, onHide]);

  if (!msg) return null;
  return (
    <Animated.View
      key={msg.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOut.duration(180)}
      pointerEvents="none"
      style={[styles.wrap, { top }]}
    >
      <Text style={styles.text}>{msg.text}</Text>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '92%',
    backgroundColor: colors.game.toastBg,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 9,
    zIndex: 60,
  },
  text: { color: colors.white, fontFamily: fonts.semibold, fontSize: 15, textAlign: 'center' },
});
