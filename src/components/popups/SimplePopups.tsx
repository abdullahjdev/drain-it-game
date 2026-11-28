import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { ChunkyButton } from '@/components/ChunkyButton';
import { PlayGlyph } from '@/components/Glyphs';
import { ModalCard } from '@/components/ModalCard';
import { PRIVACY_URL, TERMS_URL } from '@/config/links';
import { FREE_COINS_AMOUNT, FREE_COINS_PER_DAY } from '@/economy/economy';
import { photoForLevel, photographers } from '@/photos';
import { privacyOptionsRequired, showPrivacyOptions } from '@/services/ads';
import { ASSETS, colors, fonts } from '@/theme';
import { SettingsRows } from './SettingsRows';

const btnIcon = (src: number) => <Image source={src} style={styles.btnIcon} />;

export function PausePopup({
  visible,
  onResume,
  onRestart,
  onHome,
}: {
  visible: boolean;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
}) {
  return (
    <ModalCard visible={visible} title="Paused" ribbon="purple" onClose={onResume}>
      <SettingsRows />
      <View style={styles.col}>
        <ChunkyButton variant="green" label="Resume" icon={btnIcon(ASSETS.icon.play)} onPress={onResume} />
        <View style={styles.row}>
          <ChunkyButton variant="orange" label="Restart" icon={btnIcon(ASSETS.icon.retry)} onPress={onRestart} style={styles.flex} />
          <ChunkyButton variant="blue" label="Home" icon={btnIcon(ASSETS.icon.home)} onPress={onHome} style={styles.flex} />
        </View>
      </View>
    </ModalCard>
  );
}

export function SettingsPopup({
  visible,
  onClose,
  onCredits,
}: {
  visible: boolean;
  onClose: () => void;
  onCredits: () => void;
}) {
  const [privacyOptions, setPrivacyOptions] = useState(false);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void privacyOptionsRequired().then((r) => alive && setPrivacyOptions(r));
    return () => {
      alive = false;
    };
  }, [visible]);
  return (
    <ModalCard visible={visible} title="Settings" ribbon="purple" onClose={onClose}>
      <SettingsRows />
      <Pressable onPress={onCredits} accessibilityRole="button" style={styles.creditsLip}>
        <View style={styles.creditsRow}>
          <Image source={photoForLevel(1).file} style={styles.creditsIcon} contentFit="cover" />
          <Text style={styles.creditsLabel}>Photo credits</Text>
          <Text style={styles.chevron}>›</Text>
        </View>
      </Pressable>
      <LinkRow label="Privacy Policy" onPress={() => open(PRIVACY_URL)} />
      <LinkRow label="Terms of Use" onPress={() => open(TERMS_URL)} />
      {/* GDPR: change / withdraw ad consent (only where Google's UMP says it's required). */}
      {privacyOptions ? <LinkRow label="Ad privacy choices" onPress={() => void showPrivacyOptions()} /> : null}
      <View style={styles.col}>
        <ChunkyButton variant="purple" label="Close" onPress={onClose} />
      </View>
    </ModalCard>
  );
}

/** A slim settings row (privacy policy, terms, ad privacy choices). */
function LinkRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} style={styles.creditsLip}>
      <View style={[styles.creditsRow, styles.linkRow]}>
        <Text style={[styles.creditsLabel, styles.linkLabel]}>{label}</Text>
        <Text style={styles.chevron}>›</Text>
      </View>
    </Pressable>
  );
}

export function FreeCoinsPopup({
  visible,
  left,
  onWatch,
  onClose,
}: {
  visible: boolean;
  left: number;
  onWatch: () => void;
  onClose: () => void;
}) {
  return (
    <ModalCard visible={visible} title="Free Coins" ribbon="pink" onClose={onClose}>
      <Image source={ASSETS.reward} style={styles.art} contentFit="contain" />
      <View style={styles.amountRow}>
        <Text style={styles.amount}>+{FREE_COINS_AMOUNT}</Text>
        <Image source={ASSETS.coin} style={styles.coin} contentFit="contain" />
      </View>
      <Text style={styles.body}>
        {left > 0 ? `Watch a short video for free coins. ${left} of ${FREE_COINS_PER_DAY} left today.` : 'That’s all for today. Come back tomorrow!'}
      </Text>
      <View style={styles.col}>
        <ChunkyButton variant="purple" label="Watch Ad" icon={<PlayGlyph size={18} />} onPress={onWatch} disabled={left <= 0} />
      </View>
    </ModalCard>
  );
}

const open = (url: string) => {
  Linking.openURL(url).catch(() => {});
};

/** Pexels attribution: a link to Pexels plus every photographer, each linking to their page. */
export function PhotoCreditsPopup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <ModalCard visible={visible} title="Photo credits" ribbon="blue" onClose={onClose}>
      <Text style={styles.body}>
        Photos provided by{' '}
        <Text style={styles.link} onPress={() => open('https://www.pexels.com')} accessibilityRole="link">
          Pexels
        </Text>
      </Text>
      <ScrollView style={styles.creditsList} contentContainerStyle={styles.creditsContent}>
        {photographers().map((p) => (
          <Text key={p.url} style={styles.credit} onPress={() => open(p.url)} accessibilityRole="link">
            {p.name}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.col}>
        <ChunkyButton variant="blue" label="Close" onPress={onClose} />
      </View>
    </ModalCard>
  );
}

export function ComingSoonPopup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <ModalCard visible={visible} title="Coming Soon" ribbon="blue" onClose={onClose}>
      <Image source={ASSETS.reward} style={styles.art} contentFit="contain" />
      <Text style={styles.headline}>More levels coming soon!</Text>
      <Text style={styles.body}>You finished every level. New tanks are on the way.</Text>
      <View style={styles.col}>
        <ChunkyButton variant="green" label="OK" onPress={onClose} />
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  col: { alignSelf: 'stretch', gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  btnIcon: { width: 28, height: 28 },
  art: { width: 104, height: 104 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amount: { color: colors.ink, fontFamily: fonts.bold, fontSize: 34 },
  coin: { width: 34, height: 34 },
  headline: { color: colors.ink, fontFamily: fonts.bold, fontSize: 21, textAlign: 'center' },
  body: { color: colors.body, fontFamily: fonts.medium, fontSize: 16, textAlign: 'center' },
  link: { color: colors.button.blue.lip, fontFamily: fonts.bold, textDecorationLine: 'underline' },
  linkRow: { minHeight: 44, paddingLeft: 16 },
  linkLabel: { fontSize: 16 },
  creditsLip: { alignSelf: 'stretch', backgroundColor: colors.ui.rowLip, borderRadius: 16, paddingBottom: 4 },
  creditsRow: {
    backgroundColor: colors.white,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 16,
    gap: 10,
  },
  creditsIcon: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: colors.cardLip },
  creditsLabel: { flex: 1, color: colors.ink, fontFamily: fonts.semibold, fontSize: 18 },
  chevron: { color: colors.ui.muted, fontFamily: fonts.bold, fontSize: 28 },
  creditsList: { alignSelf: 'stretch', maxHeight: 320 },
  creditsContent: { gap: 6, paddingVertical: 4 },
  credit: { color: colors.button.blue.lip, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' },
});
