import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View, type ListRenderItem } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fadeIn, fadeOut, popIn } from '@/components/anim';
import { GameTitle } from '@/components/GameTitle';
import { ScreenBackground } from '@/components/ScreenBackground';
import { PHOTOS } from '@/photos';
import { albumEntries, type AlbumEntry } from '@/photos/album';
import { useProgress } from '@/state/progress';
import { ASSETS, colors, fonts } from '@/theme';

const COLS = 3;
const GAP = 10;
const PAD = 14;

/**
 * Album: every photo the player has revealed (one per won level), in level
 * order. Locked photos are frosted tiles with the level that reveals them.
 * Tap a revealed photo to see it full screen with its photographer credit.
 */
export function AlbumScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const stars = useProgress((s) => s.stars);
  const entries = useMemo(() => albumEntries(PHOTOS, stars), [stars]);
  const revealed = entries.filter((e) => e.revealed).length;
  const [open, setOpen] = useState<AlbumEntry | null>(null);
  const tile = Math.floor((width - PAD * 2 - GAP * (COLS - 1)) / COLS);

  const renderItem: ListRenderItem<AlbumEntry> = useCallback(({ item }) => <Tile e={item} size={tile} onOpen={setOpen} />, [tile]);

  return (
    <ScreenBackground>
      <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
        <View style={styles.top}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
            <Image source={ASSETS.icon.home} style={styles.back} contentFit="contain" />
          </Pressable>
          <GameTitle text="Album" size={40} />
          <View style={styles.countPill}>
            <Text style={styles.count}>
              {revealed}/{entries.length}
            </Text>
          </View>
        </View>
        <FlatList
          data={entries}
          keyExtractor={(e) => e.photo.id}
          renderItem={renderItem}
          numColumns={COLS}
          columnWrapperStyle={styles.rowGap}
          contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + 24 }]}
          getItemLayout={(_, i) => ({ length: tile * (4 / 3) + GAP, offset: (tile * (4 / 3) + GAP) * Math.floor(i / COLS), index: i })}
          initialNumToRender={12}
          windowSize={5}
          showsVerticalScrollIndicator={false}
        />
      </View>
      {open ? <Viewer e={open} onClose={() => setOpen(null)} /> : null}
    </ScreenBackground>
  );
}

const Tile = memo(function Tile({ e, size, onOpen }: { e: AlbumEntry; size: number; onOpen: (e: AlbumEntry) => void }) {
  const h = size * (4 / 3);
  if (!e.revealed)
    return (
      <View style={[styles.tile, { width: size, height: h }]} accessibilityLabel={`Locked photo, level ${e.level}`}>
        <Image source={e.photo.file} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={28} transition={0} />
        <View style={styles.frost} />
        <Image source={ASSETS.lock} style={styles.lock} contentFit="contain" />
        <Text style={styles.lockedLevel}>Level {e.level}</Text>
      </View>
    );
  return (
    <Pressable
      onPress={() => onOpen(e)}
      accessibilityRole="button"
      accessibilityLabel={`Photo from level ${e.level}, by ${e.photo.photographer}`}
      style={[styles.tile, { width: size, height: h }]}
    >
      <Image source={e.photo.file} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} />
    </Pressable>
  );
});

/** Full-screen photo with its credit. Tap anywhere to close. */
function Viewer({ e, onClose }: { e: AlbumEntry; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.viewer}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photo" />
      <Animated.View entering={popIn} style={styles.viewerFrame} pointerEvents="none">
        <Image source={e.photo.file} style={styles.viewerImg} contentFit="contain" transition={0} />
      </Animated.View>
      <View style={[styles.credit, { bottom: insets.bottom + 24 }]}>
        <Text style={styles.creditText}>
          Level {e.level} · Photo by{' '}
          <Text style={styles.creditLink} onPress={() => void Linking.openURL(e.photo.pexelsUrl)} accessibilityRole="link">
            {e.photo.photographer}
          </Text>{' '}
          on Pexels
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD, marginBottom: 6 },
  back: { width: 50, height: 50 },
  countPill: {
    minWidth: 64,
    alignItems: 'center',
    backgroundColor: colors.cardTop,
    borderRadius: 16,
    borderBottomWidth: 4,
    borderColor: colors.ui.pillLip,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  count: { color: colors.ink, fontFamily: fonts.bold, fontSize: 17 },
  grid: { paddingHorizontal: PAD, gap: GAP },
  rowGap: { gap: GAP },
  tile: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: colors.white,
    backgroundColor: colors.cardLip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frost: { ...StyleSheet.absoluteFill, backgroundColor: colors.album.frost },
  lock: { width: 34, height: 34 },
  lockedLevel: { color: colors.white, fontFamily: fonts.bold, fontSize: 15, marginTop: 4, textShadowColor: colors.ui.textShadowDark, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  viewer: { ...StyleSheet.absoluteFill, backgroundColor: colors.album.viewerBg, justifyContent: 'center', alignItems: 'center', zIndex: 50 },
  viewerFrame: { width: '92%', aspectRatio: 3 / 4, borderRadius: 20, overflow: 'hidden', borderWidth: 4, borderColor: colors.white },
  viewerImg: { width: '100%', height: '100%' },
  credit: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  creditText: { color: colors.white, fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' },
  creditLink: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
});
