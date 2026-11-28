import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { ASSETS, colors, fonts } from '@/theme';
import { AlbumIcon } from './AlbumIcon';

type Props = {
  onAlbum: () => void;
  onHome: () => void;
  onDaily: () => void;
  /** Red "1" badge on Daily. */
  dailyBadge: boolean;
};

/** White pill bar with a lip: Album (pink 50), Home (purple 70, raised), Daily (blue 50). */
export function BottomNav({ onAlbum, onHome, onDaily, dailyBadge }: Props) {
  return (
    <View style={styles.lip}>
      <View style={styles.bar}>
        <Pressable onPress={onAlbum} accessibilityRole="button" accessibilityLabel="Album" hitSlop={6}>
          <AlbumIcon size={50} />
        </Pressable>
        <Pressable onPress={onHome} accessibilityRole="button" accessibilityLabel="Home" style={styles.raised}>
          <Image source={ASSETS.icon.home} style={styles.big} contentFit="contain" />
        </Pressable>
        <Pressable onPress={onDaily} accessibilityRole="button" accessibilityLabel="Daily reward" hitSlop={6}>
          <Image source={ASSETS.icon.daily} style={styles.small} contentFit="contain" />
          {dailyBadge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>1</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lip: { backgroundColor: colors.home.navLip, borderRadius: 30, paddingBottom: 6, marginHorizontal: 18 },
  bar: {
    height: 62,
    borderRadius: 30,
    backgroundColor: colors.home.navBar,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 18,
  },
  small: { width: 50, height: 50 },
  raised: { marginTop: -34 },
  big: { width: 70, height: 70 },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ui.badgeRed,
    borderBottomWidth: 2,
    borderBottomColor: colors.ui.badgeRedLip,
    borderWidth: 2,
    borderColor: colors.white,
  },
  badgeText: { color: colors.white, fontFamily: fonts.bold, fontSize: 12 },
});
