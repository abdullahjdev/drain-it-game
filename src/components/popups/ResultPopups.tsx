import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { ChunkyButton } from '@/components/ChunkyButton';
import { PlayGlyph } from '@/components/Glyphs';
import { ModalCard } from '@/components/ModalCard';
import { ms, TUNING } from '@/config/tuning';
import { winCoinsFor, type WinMultiplier } from '@/economy/economy';
import { LevelPhoto } from '@/components/LevelPhoto';
import type { Level } from '@/engine';
import { ASSETS, button, colors, fonts } from '@/theme';

function Star({ index, earned }: { index: number; earned: boolean }) {
  const s = useSharedValue(0);
  useEffect(() => {
    // Pops in after the card (and its buttons) are already up.
    s.value = withDelay(
      ms(TUNING.modalInMs + TUNING.starFirstDelayMs + index * TUNING.starStaggerMs),
      withTiming(1, { duration: ms(TUNING.starPopMs), easing: Easing.out(Easing.back(2)) }),
    );
  }, [index, s]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, s.value * 2), transform: [{ scale: s.value }] }));
  const big = index === 1;
  const size = big ? 62 : 48;
  return (
    <Animated.View style={[style, big && { marginTop: -12 }]}>
      <Image source={earned ? ASSETS.star.full : ASSETS.star.empty} style={{ width: size, height: size }} contentFit="contain" />
    </Animated.View>
  );
}

export type CollectHandler = (mult: WinMultiplier, from: View | null) => void;

export function WinPopup({
  visible,
  stars,
  level,
  firstPhoto = false,
  onCollect,
}: {
  visible: boolean;
  stars: number;
  level: Level;
  /** First win ever: "You revealed your first photo!" card. */
  firstPhoto?: boolean;
  onCollect: CollectHandler;
}) {
  const refs = useRef<Record<WinMultiplier, View | null>>({ 1: null, 2: null, 3: null });
  // One collect per win: the buttons stop responding after the first tap.
  // The parent keys this popup per win, so this resets for the next one.
  const [busy, setBusy] = useState(false);
  const coins = winCoinsFor(level);
  const collect = (m: WinMultiplier) => {
    if (busy) return;
    setBusy(true);
    onCollect(m, refs.current[m]);
  };

  return (
    <ModalCard visible={visible} title={firstPhoto ? 'First photo!' : 'Level Complete!'} ribbon={firstPhoto ? 'pink' : 'orange'}>
      {firstPhoto ? (
        <Text style={styles.firstTitle}>You revealed your first photo!</Text>
      ) : (
        <View style={styles.stars}>
          {[0, 1, 2].map((i) => (
            <Star key={i} index={i} earned={i < stars} />
          ))}
        </View>
      )}
      <View style={[styles.photoFrame, firstPhoto && styles.photoFrameBig]}>
        <LevelPhoto level={level} style={styles.photo} contentFit="cover" />
      </View>
      {firstPhoto ? <Text style={styles.firstSub}>Every level hides a new one. Find them all in your Album.</Text> : null}
      <View style={styles.amountRow}>
        <Text style={styles.amount}>+{coins}</Text>
        <Image source={ASSETS.coin} style={styles.amountCoin} contentFit="contain" />
      </View>
      <View style={styles.col}>
        <View ref={(v) => void (refs.current[1] = v)} collapsable={false}>
          <ChunkyButton variant="green" label={`Collect ${coins}`} onPress={() => collect(1)} />
        </View>
        {/* First win: one clear button (the ad multipliers come from level 2 on). */}
        <View style={[styles.row, firstPhoto && styles.hidden]}>
          <View ref={(v) => void (refs.current[2] = v)} collapsable={false} style={styles.flex}>
            <ChunkyButton variant="orange" label={`2x (${coins * 2})`} icon={<PlayGlyph size={16} />} onPress={() => collect(2)} />
          </View>
          <View ref={(v) => void (refs.current[3] = v)} collapsable={false} style={styles.flex}>
            <ChunkyButton variant="purple" label={`3x (${coins * 3})`} icon={<PlayGlyph size={16} />} onPress={() => collect(3)} />
          </View>
        </View>
      </View>
    </ModalCard>
  );
}

export type LoseReason = 'time' | 'stuck';

export function LosePopup({
  visible,
  reason,
  blocksLeft,
  drainedPct,
  canAddSlot,
  freeContinue = false,
  onContinue,
  onRetry,
}: {
  visible: boolean;
  reason: LoseReason;
  blocksLeft: number;
  drainedPct: number;
  canAddSlot: boolean;
  /** Levels 1-3: Continue costs nothing (no ad). */
  freeContinue?: boolean;
  onContinue: () => void;
  onRetry: () => void;
}) {
  const time = reason === 'time';
  const continueLabel = time ? 'Continue +30s' : canAddSlot ? '+1 Bucket' : 'Empty a bucket';
  return (
    <ModalCard visible={visible} title={time ? 'Out of time!' : 'No moves left!'} ribbon="pink">
      <Image source={time ? ASSETS.timer : ASSETS.bucket} style={styles.loseArt} contentFit="contain" />
      <Text style={styles.soClose}>So close!</Text>
      <Text style={styles.muted}>
        Only {blocksLeft} {blocksLeft === 1 ? 'block' : 'blocks'} left in the tank.
      </Text>
      <View style={styles.progressWrap}>
        <View style={styles.progressTrack}>
          <LinearGradient
            colors={[button.blue.top, button.blue.bottom]}
            style={[styles.progressFill, { width: `${Math.max(4, drainedPct)}%` }]}
          />
          <Text style={styles.progressText}>{drainedPct}% drained</Text>
        </View>
      </View>
      <View style={styles.col}>
        {freeContinue ? (
          <ChunkyButton variant="green" label={`${continueLabel} · Free`} onPress={onContinue} />
        ) : (
          <ChunkyButton variant="orange" label={continueLabel} icon={<PlayGlyph size={18} />} onPress={onContinue} />
        )}
        <ChunkyButton variant="gray" label="Retry" icon={<Image source={ASSETS.icon.retry} style={styles.btnIcon} />} onPress={onRetry} />
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  col: { alignSelf: 'stretch', gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  btnIcon: { width: 28, height: 28 },
  stars: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, height: 56, marginTop: -2 },
  // Photos are 3:4, so the whole photo shows; small enough for an iPhone SE.
  photoFrame: {
    width: '46%',
    aspectRatio: 3 / 4,
    borderRadius: 18,
    borderWidth: 4,
    borderColor: colors.white,
    overflow: 'hidden',
    backgroundColor: colors.cardLip,
  },
  photoFrameBig: { width: '58%' },
  photo: { width: '100%', height: '100%' },
  firstTitle: { color: colors.ink, fontFamily: fonts.bold, fontSize: 21, textAlign: 'center' },
  firstSub: { color: colors.body, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', marginTop: -4 },
  hidden: { display: 'none' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { color: colors.ink, fontFamily: fonts.bold, fontSize: 34 },
  amountCoin: { width: 34, height: 34 },
  loseArt: { width: 104, height: 104 },
  soClose: { color: colors.ink, fontFamily: fonts.bold, fontSize: 21 },
  muted: { color: colors.ui.muted, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', marginTop: -6 },
  progressWrap: { alignSelf: 'stretch' },
  progressTrack: {
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.ui.progressTrack,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 13 },
  progressText: {
    textAlign: 'center',
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 14,
    textShadowColor: colors.game.timerTextShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
