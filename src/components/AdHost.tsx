import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { useAdState } from '@/services/adState';
import { colors, fonts } from '@/theme';
import { AdNoticeToast } from './AdNoticeToast';

/**
 * Native: AdMob draws the ads itself; this only blocks input while an ad is
 * loading or showing (so nothing can be tapped behind or right after it), shows
 * "Loading video…" while waiting (≤ 3 s), and the ad notices. Mount once, last,
 * in app/_layout.tsx. (Web: AdHost.web.tsx shows a fake ad.)
 */
export function AdHost() {
  const phase = useAdState((s) => s.phase);
  return (
    <>
      {phase !== 'idle' ? (
        <View style={styles.shield} onStartShouldSetResponder={() => true} accessibilityViewIsModal>
          {phase === 'loading' ? (
            <Animated.View entering={FadeIn.duration(150).delay(250)} exiting={FadeOut.duration(120)} style={styles.pill}>
              <ActivityIndicator color={colors.white} />
              <Text style={styles.text}>Loading video…</Text>
            </Animated.View>
          ) : null}
        </View>
      ) : null}
      <AdNoticeToast />
    </>
  );
}

const styles = StyleSheet.create({
  shield: { ...StyleSheet.absoluteFill, zIndex: 2000, elevation: 2000, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.game.toastBg,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  text: { color: colors.white, fontFamily: fonts.semibold, fontSize: 16 },
});
