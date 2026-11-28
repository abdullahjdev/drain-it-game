import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type ListRenderItem } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { getLevel } from '@/levels';
import { photoForLevel } from '@/photos';
import { ASSETS, colors, fonts } from '@/theme';
import { LevelNode, NODE_BOX, type NodeKind } from './LevelNode';
import { zoneBlend, zoneSign } from './zones';

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<number>);

const STEP = 128; // vertical distance between nodes (= row height)
const BOTTOM_PAD = 90;
const TOP_PAD = 60;
const ROAD = 16;
const TEASER_W = 54;
/** Rows to keep rendered around the viewport (in screens). */
const WINDOW = 5;

type Props = {
  /** Nodes to show (the map is endless; the parent picks how far ahead to draw). */
  count: number;
  highestUnlocked: number;
  stars: Record<number, number>;
  justUnlocked: number | null;
  onPlay: (level: number) => void;
  /** Written while scrolling: 0 = meadow … 2 = sunset (drives the home background). */
  zone: SharedValue<number>;
  /** Idle animations run (home is on screen). */
  active: boolean;
};

/** x of node i: a smooth S going left/right up the screen. */
function xFor(i: number, w: number) {
  return w / 2 + Math.sin((i * Math.PI) / 2) * w * 0.22;
}

type P = { x: number; y: number };
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * The road between node a (below) and node b (above) is the cubic
 * a → (a.x, a.y - STEP/2) → (b.x, b.y + STEP/2) → b. Each row draws the half of
 * the curve on its side of the midpoint (de Casteljau at t = 0.5), so rows can
 * be virtualized and the road stays continuous.
 */
function halves(a: P, b: P) {
  const c1 = { x: a.x, y: a.y - STEP / 2 };
  const c2 = { x: b.x, y: b.y + STEP / 2 };
  const m1 = mid(a, c1);
  const m2 = mid(c1, c2);
  const m3 = mid(c2, b);
  const n1 = mid(m1, m2);
  const n2 = mid(m2, m3);
  const m = mid(n1, n2);
  return { lower: { c1: m1, c2: n1, end: m }, upper: { start: m, c1: n2, c2: m3 } };
}

/** Road path for row i (node at the row's vertical center), in row coordinates. */
function rowRoad(i: number, count: number, w: number): string {
  const here = { x: xFor(i, w), y: STEP / 2 };
  let d = '';
  if (i === 0) d += `M ${here.x} ${STEP} L ${here.x} ${here.y}`;
  else {
    const below = { x: xFor(i - 1, w), y: STEP * 1.5 };
    const u = halves(below, here).upper;
    d += `M ${u.start.x} ${u.start.y} C ${u.c1.x} ${u.c1.y}, ${u.c2.x} ${u.c2.y}, ${here.x} ${here.y}`;
  }
  if (i < count - 1) {
    const above = { x: xFor(i + 1, w), y: -STEP / 2 };
    const l = halves(here, above).lower;
    d += ` M ${here.x} ${here.y} C ${l.c1.x} ${l.c1.y}, ${l.c2.x} ${l.c2.y}, ${l.end.x} ${l.end.y}`;
  } else d += ` M ${here.x} ${here.y} L ${here.x} 0`;
  return d;
}

type RowProps = {
  level: number;
  w: number;
  count: number;
  kind: NodeKind;
  stars: number;
  unlocking: boolean;
  active: boolean;
  onPlay: (level: number) => void;
};

const Row = memo(function Row({ level, w, count, kind, stars, unlocking, active, onPlay }: RowProps) {
  const i = level - 1;
  const x = xFor(i, w);
  const road = useMemo(() => rowRoad(i, count, w), [i, count, w]);
  const hard = useMemo(() => getLevel(level)?.hard ?? false, [level]);
  const giftSide = x >= w / 2 ? -1 : 1;
  const sign = zoneSign(level);
  // "You are here!" goes toward the middle; the photo teaser takes the other side.
  const tagSide = x > w / 2 ? 'left' : 'right';
  return (
    <View style={{ width: w, height: STEP }}>
      <Svg width={w} height={STEP} style={StyleSheet.absoluteFill}>
        <Path d={road} stroke={colors.home.roadShadow} strokeWidth={ROAD} fill="none" strokeLinecap="round" transform="translate(0,4)" />
        <Path d={road} stroke={colors.home.road} strokeWidth={ROAD} fill="none" strokeLinecap="round" />
        <Path d={road} stroke={colors.home.roadDots} strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray="0.1 11" />
      </Svg>
      {level % 5 === 0 && !hard ? (
        <Image source={ASSETS.reward} style={[styles.gift, { left: x + giftSide * 86 - 42, top: STEP / 2 - 50 }]} contentFit="contain" />
      ) : null}
      {sign ? <Signpost name={sign} /> : null}
      {kind === 'current' ? (
        <Teaser level={level} x={Math.max(6, Math.min(w - TEASER_W - 6, tagSide === 'right' ? x - 46 - TEASER_W : x + 46))} onPlay={onPlay} />
      ) : null}
      <View style={[styles.node, { left: x - NODE_BOX / 2, top: STEP / 2 - NODE_BOX / 2 }]}>
        <LevelNode
          level={level}
          kind={kind}
          stars={stars}
          hard={hard}
          tagSide={tagSide}
          unlocking={unlocking}
          animate={active}
          onPress={onPlay}
        />
      </View>
    </View>
  );
});

/**
 * Vertical level map, level 1 at the bottom, zig-zagging up a cream road.
 * Virtualized (an inverted FlatList of fixed-height rows) so 300+ levels stay
 * smooth; auto-scrolls so the current level is centered.
 */
export function LevelMap({ count, highestUnlocked, stars, justUnlocked, onPlay, zone, active }: Props) {
  const [w, setW] = useState(0);
  const [viewH, setViewH] = useState(0);
  const list = useRef<FlatList<number>>(null);

  // Background zone follows the level in the middle of the screen (UI thread only).
  const onScroll = useAnimatedScrollHandler(
    (e) => {
      const center = (e.contentOffset.y + e.layoutMeasurement.height / 2 - BOTTOM_PAD) / STEP + 0.5;
      zone.set(zoneBlend(center));
    },
    [zone],
  );
  const levels = useMemo(() => Array.from({ length: count }, (_, i) => i + 1), [count]);
  const current = Math.min(highestUnlocked, count);

  const onLayout = (e: LayoutChangeEvent) => {
    setW(e.nativeEvent.layout.width);
    setViewH(e.nativeEvent.layout.height);
  };

  // Rows have a fixed height, so offsets are known without measuring.
  const getItemLayout = useCallback(
    (_: ArrayLike<number> | null | undefined, index: number) => ({ length: STEP, offset: BOTTOM_PAD + STEP * index, index }),
    [],
  );
  // Inverted list: offset 0 = bottom. Center the current level.
  const offsetFor = useCallback((level: number) => Math.max(0, BOTTOM_PAD + STEP * (level - 1) + STEP / 2 - viewH / 2), [viewH]);

  useEffect(() => {
    if (!w || !viewH) return;
    list.current?.scrollToOffset({ offset: offsetFor(current), animated: false });
    zone.set(zoneBlend(current));
  }, [w, viewH, current, offsetFor, zone]);

  const renderItem: ListRenderItem<number> = useCallback(
    ({ item: level }) => {
      const kind: NodeKind = level < highestUnlocked ? 'done' : level === highestUnlocked ? 'current' : 'locked';
      return (
        <Row
          level={level}
          w={w}
          count={count}
          kind={kind}
          stars={stars[level] ?? 0}
          unlocking={justUnlocked === level && kind === 'current'}
          active={active}
          onPlay={onPlay}
        />
      );
    },
    [w, count, highestUnlocked, stars, justUnlocked, onPlay, active],
  );

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {w > 0 && viewH > 0 ? (
        <AnimatedFlatList
          ref={list}
          onScroll={onScroll}
          scrollEventThrottle={16}
          inverted
          data={levels}
          keyExtractor={String}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          initialNumToRender={Math.ceil(viewH / STEP) + 2}
          contentOffset={{ x: 0, y: offsetFor(current) }}
          windowSize={WINDOW}
          maxToRenderPerBatch={6}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={<Bottom w={w} />}
          ListFooterComponent={<View style={{ height: TOP_PAD }} />}
        />
      ) : null}
    </View>
  );
}

/** Wooden-sign label at the first level of each zone ("Coral Bay"). */
function Signpost({ name }: { name: string }) {
  return (
    <View style={styles.sign} pointerEvents="none">
      <View style={styles.signBoard}>
        <Text style={styles.signText}>{name}</Text>
      </View>
      <View style={styles.signPost} />
    </View>
  );
}

/**
 * Next-photo teaser beside the current node: the photo this level reveals,
 * heavily blurred, with a "?" badge. Curiosity → Play.
 */
function Teaser({ level, x, onPlay }: { level: number; x: number; onPlay: (level: number) => void }) {
  return (
    <Pressable
      onPress={() => onPlay(level)}
      accessibilityRole="button"
      accessibilityLabel={`Level ${level} hides a new photo. Play`}
      style={[styles.teaser, { left: x, top: STEP / 2 - 44 }]}
    >
      <View style={styles.teaserCard}>
        <Image source={photoForLevel(level).file} style={styles.teaserImg} contentFit="cover" blurRadius={22} transition={0} />
        <View style={styles.teaserFrost} />
      </View>
      <View style={styles.teaserBadge}>
        <Text style={styles.teaserQ}>?</Text>
      </View>
    </Pressable>
  );
}

/** Below level 1: the road runs off the bottom of the map. */
function Bottom({ w }: { w: number }) {
  const x = xFor(0, w);
  return (
    <View style={{ width: w, height: BOTTOM_PAD }}>
      <Svg width={w} height={BOTTOM_PAD} style={StyleSheet.absoluteFill}>
        <Path d={`M ${x} 0 L ${x} ${BOTTOM_PAD}`} stroke={colors.home.roadShadow} strokeWidth={ROAD} fill="none" transform="translate(0,4)" />
        <Path d={`M ${x} 0 L ${x} ${BOTTOM_PAD}`} stroke={colors.home.road} strokeWidth={ROAD} fill="none" />
        <Path d={`M ${x} 0 L ${x} ${BOTTOM_PAD}`} stroke={colors.home.roadDots} strokeWidth={3} fill="none" strokeDasharray="0.1 11" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  node: { position: 'absolute' },
  gift: { position: 'absolute', width: 84, height: 84 },
  // Top-left of its row, rising a little into the row above (that row's left side is free).
  sign: { position: 'absolute', left: 14, top: -22, alignItems: 'center' },
  signBoard: {
    backgroundColor: colors.home.signBoard,
    borderRadius: 10,
    borderBottomWidth: 4,
    borderColor: colors.home.signLip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    transform: [{ rotate: '-4deg' }],
  },
  signText: { color: colors.home.signText, fontFamily: fonts.bold, fontSize: 14 },
  signPost: { width: 6, height: 18, borderRadius: 3, backgroundColor: colors.home.signLip },
  teaser: { position: 'absolute', width: TEASER_W, height: 72 },
  teaserCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: colors.white,
    overflow: 'hidden',
    backgroundColor: colors.cardLip,
    transform: [{ rotate: '4deg' }],
  },
  teaserImg: { width: '100%', height: '100%' },
  teaserFrost: { ...StyleSheet.absoluteFill, backgroundColor: colors.home.teaserFrost },
  teaserBadge: {
    position: 'absolute',
    right: -8,
    top: -8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.home.teaserBadge,
    borderWidth: 2,
    borderColor: colors.white,
  },
  teaserQ: { color: colors.white, fontFamily: fonts.bold, fontSize: 17, lineHeight: 20 },
});
