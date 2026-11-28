// Dev kit: shows theme, assets and components (the Session 1 test screen). Reached from the level picker in __DEV__.
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChunkyButton } from '@/components/ChunkyButton';
import { GameTitle } from '@/components/GameTitle';
import { ModalCard } from '@/components/ModalCard';
import { Pill } from '@/components/Pill';
import { ScreenBackground } from '@/components/ScreenBackground';
import { showRewarded } from '@/services/ads';
import { ASSETS, BUTTON_VARIANTS, colors, fonts, ICON_NAMES, WATER_COLORS } from '@/theme';

export default function DevKitScreen() {
  const insets = useSafeAreaInsets();
  const [coins, setCoins] = useState(150);
  const [modal, setModal] = useState<string | null>(null);

  const onPurple = async () => {
    const ok = await showRewarded('test');
    if (ok) {
      setCoins((c) => c + 40);
      setModal('Ad finished: +40 coins');
    }
  };

  return (
    <ScreenBackground>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}
      >
        <View style={styles.hud}>
          <Pill icon={ASSETS.coin} label={coins} />
        </View>

        <GameTitle />

        <Section title="Jelly blocks">
          <View style={styles.row}>
            {WATER_COLORS.map((c) => (
              <Image key={c} source={ASSETS.block[c]} style={styles.block} contentFit="contain" />
            ))}
          </View>
        </Section>

        <Section title="Bucket">
          <Image source={ASSETS.bucket} style={styles.bucket} contentFit="contain" />
        </Section>

        <Section title="Icons">
          <View style={styles.grid}>
            {ICON_NAMES.map((n) => (
              <View key={n} style={styles.iconCell}>
                <Image source={ASSETS.icon[n]} style={styles.icon} contentFit="contain" />
                <Text style={styles.iconLabel}>{n}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Buttons">
          <View style={styles.buttons}>
            {BUTTON_VARIANTS.map((v) => (
              <ChunkyButton
                key={v}
                variant={v}
                label={v === 'purple' ? 'Watch ad' : v === 'green' ? 'Open modal' : v[0].toUpperCase() + v.slice(1)}
                icon={
                  v === 'purple' ? <Image source={ASSETS.icon.watchAd} style={styles.btnIcon} /> : undefined
                }
                onPress={
                  v === 'purple' ? onPurple : v === 'green' ? () => setModal('This is a ModalCard') : undefined
                }
              />
            ))}
            <ChunkyButton variant="orange" label="Disabled" disabled />
          </View>
        </Section>
      </ScrollView>

      <ModalCard visible={modal != null} title="Nice!" ribbon="green" onClose={() => setModal(null)}>
        <Image source={ASSETS.reward} style={styles.reward} contentFit="contain" />
        <Text style={styles.modalText}>{modal}</Text>
        <ChunkyButton variant="green" label="OK" onPress={() => setModal(null)} style={styles.modalBtn} />
      </ModalCard>
    </ScreenBackground>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 18, alignItems: 'stretch' },
  hud: { flexDirection: 'row', justifyContent: 'flex-end' },
  section: {
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderRadius: 24,
    padding: 14,
    gap: 10,
    alignItems: 'center',
  },
  sectionTitle: { alignSelf: 'flex-start', color: colors.ink, fontFamily: fonts.semibold, fontSize: 18 },
  row: { flexDirection: 'row', gap: 6 },
  block: { width: 56, height: 56 },
  bucket: { width: 110, height: 110 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  iconCell: { width: 66, alignItems: 'center' },
  icon: { width: 52, height: 52 },
  iconLabel: { color: colors.body, fontFamily: fonts.medium, fontSize: 11 },
  buttons: { alignSelf: 'stretch', gap: 10 },
  btnIcon: { width: 28, height: 28 },
  reward: { width: 110, height: 110 },
  modalText: { color: colors.body, fontFamily: fonts.medium, fontSize: 18, textAlign: 'center' },
  modalBtn: { alignSelf: 'stretch' },
});
