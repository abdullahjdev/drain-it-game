import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';

import { fadeIn, fadeOut, popIn } from '@/components/anim';
import { music } from '@/services/music';
import { sound } from '@/services/sound';
import { ASSETS, button, colors, fonts, radii, type ButtonVariant } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  /** Ribbon color; uses the button palette. */
  ribbon?: ButtonVariant;
  /** Shows the pink round X and enables backdrop tap / Android back. Omit for non-dismissable popups. */
  onClose?: () => void;
  children?: ReactNode;
};

/**
 * Shared popup (spec): dim backdrop, white→lilac card with a 9px lip and a big
 * soft shadow, a colored ribbon title with its own lip overlapping the top,
 * optional round X on the top-right. Pops in within TUNING.modalInMs and is
 * interactive immediately. In-tree (not RN <Modal>) so the fake ad overlay
 * sits above it; render it last in the screen.
 */
export function ModalCard({ visible, title, ribbon = 'purple', onClose, children }: Props) {
  // Every popup: a very subtle whoosh, and the music ducks while it's open.
  useEffect(() => {
    if (!visible) return;
    sound.play('whoosh');
    return music.duck();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose?.();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;
  const r = button[ribbon];

  return (
    <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" disabled={!onClose} />
      <Animated.View entering={popIn} style={styles.wrap}>
        <View style={styles.cardLip}>
          <LinearGradient colors={[colors.cardTop, colors.cardBottom]} style={styles.card}>
            {children}
          </LinearGradient>
        </View>
        <View style={styles.ribbonWrap} pointerEvents="none">
          <View style={[styles.ribbonLip, { backgroundColor: r.lip }]}>
            <LinearGradient colors={[r.top, r.bottom]} style={styles.ribbon}>
              <Text style={styles.ribbonText} numberOfLines={1} adjustsFontSizeToFit>
                {title}
              </Text>
            </LinearGradient>
          </View>
        </View>
        {onClose ? (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
            <Image source={ASSETS.closeRound} style={StyleSheet.absoluteFill} contentFit="contain" />
          </Pressable>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

const RIBBON_H = 50;
const CLOSE = 46;

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.modalDim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 100,
  },
  wrap: { width: '100%', maxWidth: 370, paddingTop: RIBBON_H / 2 },
  cardLip: {
    backgroundColor: colors.cardLip,
    borderRadius: radii.card,
    paddingBottom: 9,
    shadowColor: colors.ui.cardShadow,
    shadowOpacity: 1,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 16,
  },
  card: {
    borderRadius: radii.card,
    paddingTop: RIBBON_H / 2 + 16,
    paddingHorizontal: 18,
    paddingBottom: 18,
    alignItems: 'center',
    gap: 12,
  },
  ribbonWrap: { position: 'absolute', top: 0, left: 40, right: 40, alignItems: 'center' },
  ribbonLip: { borderRadius: 18, paddingBottom: 5, minWidth: '70%', maxWidth: '100%' },
  ribbon: {
    height: RIBBON_H,
    borderRadius: 18,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonText: {
    color: colors.white,
    fontFamily: fonts.bold,
    fontSize: 26,
    textShadowColor: colors.ui.textShadowDark,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  close: { position: 'absolute', top: RIBBON_H / 2 - CLOSE / 2 + 2, right: -8, width: CLOSE, height: CLOSE, zIndex: 2 },
});
