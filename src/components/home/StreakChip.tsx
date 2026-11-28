import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

/** Daily streak on the home top bar (only shown from STREAK_CHIP_FROM days). */
export function StreakChip({ days }: { days: number }) {
  return (
    <View style={styles.lip} accessibilityLabel={`${days} day streak`}>
      <View style={styles.chip}>
        <Text style={styles.flame} accessible={false}>
          🔥
        </Text>
        <Text style={styles.text}>{days}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lip: { backgroundColor: colors.home.streakLip, borderRadius: 16, paddingBottom: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.home.streakBg,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  flame: { fontSize: 18 },
  text: { color: colors.home.streakText, fontFamily: fonts.bold, fontSize: 18 },
});
