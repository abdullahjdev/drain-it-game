import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { ChunkyButton } from '@/components/ChunkyButton';
import { PlayGlyph } from '@/components/Glyphs';
import { ModalCard } from '@/components/ModalCard';
import { BOOSTER_PRICES, type BoosterKind } from '@/economy/economy';
import { useProgress } from '@/state/progress';
import { ASSETS, colors, fonts, type BoosterName } from '@/theme';

export const BOOSTER_ASSET: Record<BoosterKind, BoosterName> = { bucket: 'bucketPlus', freeze: 'freeze', undo: 'undo' };

const TITLES: Record<BoosterKind, string> = { bucket: 'Extra Bucket', freeze: 'Freeze Time', undo: 'Undo' };
const BENEFITS: Record<BoosterKind, string> = {
  bucket: 'Unlock another bucket slot for this level.',
  freeze: 'Stop the timer for 20 seconds.',
  undo: 'Take back your last scoop.',
};

const ART = 104;
const GLOW = 150;

/** Shown when a booster is tapped with none in stock and not enough coins. */
export function BoosterOfferPopup({
  booster,
  onWatch,
  onClose,
}: {
  booster: BoosterKind | null;
  onWatch: () => void;
  onClose: () => void;
}) {
  const k = booster ?? 'bucket';
  const coins = useProgress((s) => s.coins);
  return (
    <ModalCard visible={booster != null} title={TITLES[k]} ribbon="green" onClose={onClose}>
      <View style={{ width: GLOW, height: GLOW, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={GLOW} height={GLOW} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="g" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.ui.offerGlow} stopOpacity={1} />
              <Stop offset="0.6" stopColor={colors.ui.offerGlow} stopOpacity={0.55} />
              <Stop offset="1" stopColor={colors.ui.offerGlowEdge} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={GLOW / 2} cy={GLOW / 2} r={GLOW / 2} fill="url(#g)" />
        </Svg>
        <Image source={ASSETS.boosterArt[BOOSTER_ASSET[k]]} style={{ width: ART, height: ART }} contentFit="contain" />
      </View>
      <Text style={styles.body}>{BENEFITS[k]}</Text>
      <View style={styles.col}>
        <ChunkyButton variant="purple" label="Watch Ad · Free" icon={<PlayGlyph size={18} />} onPress={onWatch} />
        <ChunkyButton
          variant="gray"
          disabled
          label={String(BOOSTER_PRICES[k])}
          icon={<Image source={ASSETS.coin} style={styles.coinIcon} contentFit="contain" />}
        />
      </View>
      <Text style={styles.have}>You have {coins} coins</Text>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  col: { alignSelf: 'stretch', gap: 10 },
  body: { color: colors.body, fontFamily: fonts.medium, fontSize: 16, textAlign: 'center' },
  coinIcon: { width: 26, height: 26 },
  have: { color: colors.ui.muted, fontFamily: fonts.medium, fontSize: 14 },
});
