import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ChunkyButton } from '@/components/ChunkyButton';
import { CheckGlyph, FlameGlyph, PlayGlyph } from '@/components/Glyphs';
import { ModalCard } from '@/components/ModalCard';
import { DAILY_REWARDS, type DailyStatus } from '@/economy/daily';
import { ASSETS, button, colors, fonts } from '@/theme';

type DayState = 'claimed' | 'today' | 'future';

function dayState(day: number, st: DailyStatus): DayState {
  if (day <= st.claimedUpTo) return 'claimed';
  if (st.claimable && day === st.day) return 'today';
  return 'future';
}

function DayTile({ day, state }: { day: number; state: DayState }) {
  const reward = DAILY_REWARDS[day - 1];
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (state === 'today') pulse.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
    else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 120 });
    }
  }, [state, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.06 }] }));

  const day7 = day === 7;
  const today = state === 'today';
  const bg: readonly [string, string] = today
    ? colors.daily.today
    : day7
      ? colors.daily.day7
      : [colors.daily.future, colors.daily.future];
  const lip = today ? colors.daily.todayLip : day7 ? colors.daily.day7Lip : colors.daily.futureLip;
  const text = today ? colors.daily.todayText : day7 ? colors.daily.day7Text : colors.daily.futureText;

  return (
    <Animated.View style={[styles.tileWrap, day7 && styles.tileWide, today && styles.todayGlow, pulseStyle]}>
      <View style={[styles.tileLip, { backgroundColor: lip }, today && styles.todayRing]}>
        <LinearGradient colors={bg} style={styles.tile}>
          <Text style={[styles.dayLabel, { color: text }]}>Day {day}</Text>
          {reward.kind === 'coins' ? (
            <>
              <Image source={ASSETS.coin} style={styles.tileIcon} contentFit="contain" />
              <Text style={styles.amt}>{reward.amount}</Text>
            </>
          ) : (
            <View style={styles.day7Row}>
              <Image source={ASSETS.booster.bucketPlus} style={styles.tileIcon} contentFit="contain" />
              <Text style={[styles.amt, { color: text }]}>Free +Bucket</Text>
            </View>
          )}
          {state === 'claimed' ? (
            <View style={styles.claimed}>
              <CheckGlyph size={30} />
            </View>
          ) : null}
        </LinearGradient>
      </View>
    </Animated.View>
  );
}

export function DailyRewardPopup({
  visible,
  status,
  onClaim,
  onClose,
}: {
  visible: boolean;
  status: DailyStatus;
  onClaim: (multiplier: 1 | 2) => void;
  onClose: () => void;
}) {
  const reward = DAILY_REWARDS[Math.max(0, status.day - 1)];
  const what = reward.kind === 'coins' ? String(reward.amount) : '+Bucket';
  return (
    <ModalCard visible={visible} title="Daily Reward" ribbon="purple" onClose={onClose}>
      <Text style={styles.sub}>Come back every day for bigger prizes!</Text>
      <View style={styles.chip}>
        <FlameGlyph size={18} />
        <Text style={styles.chipText}>
          {status.streak} day streak
        </Text>
      </View>
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <DayTile key={d} day={d} state={dayState(d, status)} />
        ))}
      </View>
      <View style={styles.col}>
        {status.claimable ? (
          <>
            <ChunkyButton variant="green" label={`Claim ${what}`} onPress={() => onClaim(1)} />
            <ChunkyButton variant="purple" label="Claim 2x" icon={<PlayGlyph size={18} />} onPress={() => onClaim(2)} />
          </>
        ) : (
          <ChunkyButton variant="gray" label="Come back tomorrow" disabled />
        )}
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  sub: { color: colors.body, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', marginTop: -4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: button.pink.bottom,
    borderBottomWidth: 3,
    borderBottomColor: button.pink.lip,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  chipText: { color: colors.white, fontFamily: fonts.bold, fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', rowGap: 8, columnGap: 8 },
  // 4 columns: (100% - 3 gaps) / 4.
  tileWrap: { width: '22.6%', borderRadius: 14 },
  tileWide: { width: '48.3%' },
  todayGlow: {
    shadowColor: colors.daily.todayGlow,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
    zIndex: 1,
  },
  tileLip: { borderRadius: 14, paddingBottom: 3 },
  todayRing: { borderWidth: 3, borderColor: colors.white },
  tile: { borderRadius: 13, paddingVertical: 6, alignItems: 'center', gap: 2, overflow: 'hidden', minHeight: 76 },
  dayLabel: { fontFamily: fonts.bold, fontSize: 12 },
  tileIcon: { width: 28, height: 28 },
  amt: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14 },
  day7Row: { alignItems: 'center', gap: 2 },
  claimed: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.daily.claimedOverlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  col: { alignSelf: 'stretch', gap: 10 },
});
