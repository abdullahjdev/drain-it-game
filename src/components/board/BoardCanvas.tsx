import { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Atlas,
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image,
  LinearGradient,
  Oval,
  Path,
  Rect,
  RoundedRect,
  Skia,
  Text,
  useColorBuffer,
  useFont,
  useImage,
  useRectBuffer,
  useRSXformBuffer,
  vec,
  type SkFont,
  type SkImage,
} from '@shopify/react-native-skia';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';

import { COINS_PER_BUCKET } from '@/economy/economy';
import { CAP, type Level } from '@/engine';
import { photoForLevel } from '@/photos';
import { ASSETS, colors, WATER_COLORS } from '@/theme';
import {
  cellFrame,
  clamp01,
  DROP_POOL,
  dropFrame,
  easeInOutQuad,
  easeOutQuad,
  POP_POOL,
  popFrame,
  setXform,
  SPARK_POOL,
  sparkFrame,
  T,
} from './boardAnim';
import { type BucketGeo, type TankGeo } from './geometry';
import { BACK_ROW, DROP_ROW, GLOW_COL, GLOW_SPAN, JELLY_ROW, MISC_ROW, SPARK_COL, TILE, tileRect, useSpriteSheet } from './SpriteSheet';
import type { BoardState } from './useBoard';

const FREDOKA_BOLD = require('@expo-google-fonts/fredoka/700Bold/Fredoka_700Bold.ttf');

/** Text width that works on native and web (font.measureText isn't implemented on web). */
function textWidth(font: SkFont, text: string) {
  'worklet';
  const widths = font.getGlyphWidths(font.getGlyphIDs(text));
  let w = 0;
  for (const x of widths) w += x;
  return w;
}

// Water colors by index, for worklets (plain strings only).
const HI = WATER_COLORS.map((n) => colors.water[n].hi);
const BASE = WATER_COLORS.map((n) => colors.water[n].base);
const LO = WATER_COLORS.map((n) => colors.water[n].lo);

type Props = {
  state: BoardState;
  tank: TankGeo | null;
  buckets: BucketGeo | null;
  slots: number;
  level: Level;
};

/**
 * The whole play area on one Skia canvas: photo, blocks, glass frame, hint,
 * ice, buckets, droplets, sparkles and "+5" pops. Driven by shared values
 * only; React renders it again only when the layout, level or slot count
 * changes. Touch-transparent (taps go to views underneath).
 */
export const BoardCanvas = memo(function BoardCanvas({ state, tank, buckets, slots, level }: Props) {
  const sheet = useSpriteSheet();
  const labelPx = buckets ? Math.max(11, buckets.size * 0.17) : 12;
  const labelFont = useFont(FREDOKA_BOLD, labelPx);
  const popFont = useFont(FREDOKA_BOLD, 24);
  const bucketImg = useImage(ASSETS.bucket);
  const lockImg = useImage(ASSETS.lock);
  const coinImg = useImage(ASSETS.coin);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        {tank ? <TankLayer state={state} g={tank} level={level} sheet={sheet} /> : null}
        {buckets ? (
          <BucketRow state={state} b={buckets} slots={slots} bucketImg={bucketImg} lockImg={lockImg} font={labelFont} />
        ) : null}
        {tank ? <Drops state={state} sheet={sheet} /> : null}
        <Sparks state={state} sheet={sheet} />
        {Array.from({ length: POP_POOL }, (_, i) => (
          <CoinPop key={i} index={i} state={state} font={popFont} coin={coinImg} />
        ))}
      </Canvas>
    </View>
  );
});

// ---------------------------------------------------------------- tank

function usePhoto(level: Level): SkImage | null {
  const [failed, setFailed] = useState(false);
  const photo = useImage(failed ? ASSETS.picture[level.picture] : photoForLevel(level.id).file, () => setFailed(true));
  return photo;
}

const TankLayer = memo(function TankLayer({
  state,
  g,
  level,
  sheet,
}: {
  state: BoardState;
  g: TankGeo;
  level: Level;
  sheet: SharedValue<SkImage | null>;
}) {
  const photo = usePhoto(level);
  const { frame, window: win, cell } = g;
  const k = cell / 40; // the frame art is drawn at 40 units per cell
  const cx = win.x + win.w / 2;
  const cy = win.y + win.h / 2;

  const shake = useDerivedValue(() => [{ translateX: state.tankShake.value }]);
  const photoXf = useDerivedValue(() => [{ scale: 1 + state.won.value * 0.04 }]);
  const frameOpacity = useDerivedValue(() => 1 - state.won.value * 0.7);
  const glowOpacity = useDerivedValue(() => state.won.value);
  const iceOpacity = useDerivedValue(() => state.ice.value);

  const winClip = useMemo(() => Skia.RRectXY(Skia.XYWHRect(win.x, win.y, win.w, win.h), 14 * k, 14 * k), [win, k]);
  const paths = useMemo(() => framePaths(g), [g]);

  return (
    <Group transform={shake}>
      {/* Won: a soft glow around the tank. */}
      <RoundedRect x={frame.x} y={frame.y} width={frame.w} height={frame.h} r={cell * 0.7} color={colors.game.wonGlow} opacity={glowOpacity}>
        <BlurMask blur={cell * 0.45} style="solid" />
      </RoundedRect>

      <Group clip={winClip}>
        <Group transform={photoXf} origin={vec(cx, cy)}>
          {photo ? <Image image={photo} x={win.x} y={win.y} width={win.w} height={win.h} fit="cover" /> : null}
        </Group>
      </Group>

      <Blocks state={state} g={g} sheet={sheet} />

      {/* Freeze: icy tint + frosty edge over the window. */}
      <Group opacity={iceOpacity}>
        <RoundedRect x={win.x} y={win.y} width={win.w} height={win.h} r={cell * 0.35} color={colors.game.iceTint} />
        <RoundedRect
          x={win.x + cell * 0.09}
          y={win.y + cell * 0.09}
          width={win.w - cell * 0.18}
          height={win.h - cell * 0.18}
          r={cell * 0.3}
          color={colors.game.iceEdge}
          style="stroke"
          strokeWidth={cell * 0.18}
        />
      </Group>

      <Group opacity={frameOpacity}>
        <Path path={paths.body}>
          <LinearGradient start={vec(0, frame.y)} end={vec(0, frame.y + frame.h)} colors={[colors.game.tankBodyTop, colors.game.tankBodyBottom]} />
        </Path>
        <Path path={paths.outer} color={colors.game.tankOuterStroke} style="stroke" strokeWidth={3 * k} />
        <Path path={paths.windowEdge} color={colors.game.tankWindowStroke} style="stroke" strokeWidth={2.5 * k} />
        <Path path={paths.highlight} color={colors.game.tankOuterStroke} style="stroke" strokeWidth={4 * k} strokeCap="round" />
        <Group clip={winClip}>
          <Path path={paths.glintA} color={colors.game.tankGlint} opacity={0.22} />
          <Path path={paths.glintB} color={colors.game.tankGlint} opacity={0.14} />
          <Path path={paths.glintC} color={colors.game.tankGlint} opacity={0.14} />
        </Group>
      </Group>

      <Hint state={state} g={g} />
    </Group>
  );
});

/** The glass frame from tank-a-glass.svg (360x440, window 20..340 x 20..420), rebuilt for any grid size. */
function framePaths(g: TankGeo) {
  const { frame: f, cell } = g;
  const k = cell / 40;
  const X = (u: number) => f.x + u * k; // from the left edge
  const Y = (u: number) => f.y + u * k; // from the top edge
  const R = (u: number) => f.x + f.w - (360 - u) * k; // anchored to the right edge
  const B = (u: number) => f.y + f.h - (440 - u) * k; // anchored to the bottom edge

  const body = Skia.Path.Make();
  body.addRRect(Skia.RRectXY(Skia.XYWHRect(f.x, f.y, f.w, f.h), 26 * k, 26 * k));
  body.addRRect(Skia.RRectXY(Skia.XYWHRect(X(20), Y(20), f.w - 40 * k, f.h - 40 * k), 14 * k, 14 * k));
  body.setFillType(1); // even-odd: the window is a hole

  const outer = Skia.Path.Make();
  outer.addRRect(Skia.RRectXY(Skia.XYWHRect(X(1.5), Y(1.5), f.w - 3 * k, f.h - 3 * k), 25 * k, 25 * k));
  const windowEdge = Skia.Path.Make();
  windowEdge.addRRect(Skia.RRectXY(Skia.XYWHRect(X(19), Y(19), f.w - 38 * k, f.h - 38 * k), 15 * k, 15 * k));

  const svg = (d: string) => Skia.Path.MakeFromSVGString(d) ?? Skia.Path.Make();
  const highlight = svg(`M${X(8)} ${Y(60)} L${X(8)} ${Y(30)} A${22 * k} ${22 * k} 0 0 1 ${X(30)} ${Y(8)} L${X(90)} ${Y(8)}`);
  const glintA = svg(`M${X(60)} ${Y(20)} L${X(110)} ${Y(20)} L${X(20)} ${Y(170)} L${X(20)} ${Y(90)} Z`);
  const glintB = svg(`M${X(130)} ${Y(20)} L${X(150)} ${Y(20)} L${X(20)} ${Y(240)} L${X(20)} ${Y(206)} Z`);
  const glintC = svg(`M${R(340)} ${B(300)} L${R(340)} ${B(340)} L${R(290)} ${B(420)} L${R(260)} ${B(420)} Z`);
  return { body, outer, windowEdge, highlight, glintA, glintB, glintC };
}

// ---------------------------------------------------------------- blocks

function Blocks({ state, g, sheet }: { state: BoardState; g: TankGeo; sheet: SharedValue<SkImage | null> }) {
  const n = g.cols * g.rows;
  const { cells, clock } = state;
  const { cols, cell } = g;
  const ox = g.window.x;
  const oy = g.window.y;

  // Normal and "elevated" (highlighted / popping, drawn on top) blocks share sprites.
  const xNormal = useRSXformBuffer(n, (val, i) => {
    'worklet';
    const c = cells.value;
    const f = cellFrame(i, clock.value, c);
    if (c.color[i] < 0 || f.elevated || f.scale <= 0) return val.set(0, 0, -9999, -9999);
    setXform(val, TILE, cell * f.scale, f.rot, ox + ((i % cols) + 0.5) * cell, oy + (Math.floor(i / cols) + 0.5) * cell);
  });
  const xElevated = useRSXformBuffer(n, (val, i) => {
    'worklet';
    const c = cells.value;
    const f = cellFrame(i, clock.value, c);
    if (c.color[i] < 0 || !f.elevated || f.scale <= 0) return val.set(0, 0, -9999, -9999);
    setXform(val, TILE, cell * f.scale, f.rot, ox + ((i % cols) + 0.5) * cell, oy + (Math.floor(i / cols) + 0.5) * cell);
  });
  const xGlow = useRSXformBuffer(n, (val, i) => {
    'worklet';
    const c = cells.value;
    const f = cellFrame(i, clock.value, c);
    if (c.color[i] < 0 || f.glow <= 0 || f.scale <= 0) return val.set(0, 0, -9999, -9999);
    setXform(val, TILE, cell * GLOW_SPAN * f.scale, f.rot, ox + ((i % cols) + 0.5) * cell, oy + (Math.floor(i / cols) + 0.5) * cell);
  });
  const glowAlpha = useColorBuffer(n, (col, i) => {
    'worklet';
    const f = cellFrame(i, clock.value, cells.value);
    col[0] = 1;
    col[1] = 1;
    col[2] = 1;
    col[3] = f.glow * 0.95;
  });
  const jellySprites = useRectBuffer(n, (r, i) => {
    'worklet';
    const k = Math.max(0, cells.value.color[i]);
    r.setXYWH(k * TILE, JELLY_ROW * TILE, TILE, TILE);
  });
  const backSprites = useRectBuffer(n, (r, i) => {
    'worklet';
    const k = Math.max(0, cells.value.color[i]);
    r.setXYWH(k * TILE, BACK_ROW * TILE, TILE, TILE);
  });
  const glowSprites = useMemo(() => {
    const t = tileRect(GLOW_COL, MISC_ROW);
    return Array.from({ length: n }, () => Skia.XYWHRect(t.x, t.y, t.width, t.height));
  }, [n]);

  return (
    <Group>
      <Atlas image={sheet} sprites={backSprites} transforms={xNormal} />
      <Atlas image={sheet} sprites={jellySprites} transforms={xNormal} />
      <Atlas image={sheet} sprites={glowSprites} transforms={xGlow} colors={glowAlpha} colorBlendMode="srcIn" />
      <Atlas image={sheet} sprites={backSprites} transforms={xElevated} />
      <Atlas image={sheet} sprites={jellySprites} transforms={xElevated} />
    </Group>
  );
}

// ---------------------------------------------------------------- hint

function Hint({ state, g }: { state: BoardState; g: TankGeo }) {
  const { cell, cols } = g;
  const a = cell * 0.42;
  const arrow = useMemo(() => {
    const p = Skia.Path.Make();
    const s = (2 * a) / 20; // arrow art is a 20x16 box
    p.moveTo(2 * s, 2 * s);
    p.lineTo(18 * s, 2 * s);
    p.lineTo(10 * s, 14 * s);
    p.close();
    return p;
  }, [a]);

  const pos = useDerivedValue(() => {
    const i = state.hint.value;
    return { x: g.window.x + (i % cols) * cell, y: g.window.y + Math.floor(i / cols) * cell };
  });
  const visible = useDerivedValue(() => (state.hint.value >= 0 ? 1 : 0));
  const base = useDerivedValue(() => [{ translateX: pos.value.x }, { translateY: pos.value.y }]);
  const pulse = useDerivedValue(() => {
    const t = easeOutQuad((state.clock.value % 1000) / 1000);
    return { t, scale: 0.95 + t * 0.4 };
  });
  const ringXf = useDerivedValue(() => [{ scale: pulse.value.scale }]);
  const ringOpacity = useDerivedValue(() => 1 - pulse.value.t * 0.85);
  const arrowXf = useDerivedValue(() => {
    const ph = (state.clock.value % 1200) / 600;
    const bob = easeInOutQuad(ph <= 1 ? ph : 2 - ph);
    return [{ translateX: cell / 2 - a }, { translateY: -a * 2.1 + bob * 8 }];
  });

  return (
    <Group opacity={visible} transform={base}>
      <RoundedRect x={-3} y={-3} width={cell + 6} height={cell + 6} r={cell * 0.32} color={colors.game.hintRing} style="stroke" strokeWidth={4} />
      <Group transform={ringXf} origin={vec(cell / 2, cell / 2)} opacity={ringOpacity}>
        <RoundedRect x={-3} y={-3} width={cell + 6} height={cell + 6} r={cell * 0.32} color={colors.game.hintRing} style="stroke" strokeWidth={4} />
      </Group>
      <Group transform={arrowXf}>
        <Path path={arrow} color={colors.game.hintArrow} />
        <Path path={arrow} color={colors.game.hintRing} style="stroke" strokeWidth={2.5 * ((2 * a) / 20)} strokeJoin="round" />
      </Group>
    </Group>
  );
}

// ---------------------------------------------------------------- buckets

const VB = 120;
const WATER_TOP = 50;
const WATER_BOTTOM = 102;
const WATER_FLOOR = 108;
const WATER_PATH = 'M21.5 44 L31.5 101 A28.5 6 0 0 0 88.5 101 L98.5 44 Z';

function surfaceY(fill: number) {
  'worklet';
  const firstStep = WATER_BOTTOM - (1 / CAP) * (WATER_BOTTOM - WATER_TOP);
  if (fill < 1) return WATER_FLOOR + (firstStep - WATER_FLOOR) * Math.max(0, fill);
  return WATER_BOTTOM - (fill / CAP) * (WATER_BOTTOM - WATER_TOP);
}
function insetAt(y: number) {
  'worklet';
  return 21.5 + clamp01((y - 44) / (101 - 44)) * 10;
}

function BucketRow({
  state,
  b,
  slots,
  bucketImg,
  lockImg,
  font,
}: {
  state: BoardState;
  b: BucketGeo;
  slots: number;
  bucketImg: SkImage | null;
  lockImg: SkImage | null;
  font: SkFont | null;
}) {
  const shake = useDerivedValue(() => [{ translateX: state.rowShake.value }]);
  const waterClip = useMemo(() => Skia.Path.MakeFromSVGString(WATER_PATH) ?? Skia.Path.Make(), []);
  return (
    <Group transform={shake}>
      {b.centers.map((cx, i) => (
        <SkBucket
          key={i}
          index={i}
          cx={cx}
          top={b.top}
          size={b.size}
          pip={b.pip}
          locked={i >= slots}
          state={state}
          bucketImg={bucketImg}
          lockImg={lockImg}
          font={font}
          waterClip={waterClip}
        />
      ))}
    </Group>
  );
}

function SkBucket({
  index,
  cx,
  top,
  size: S,
  pip,
  locked,
  state,
  bucketImg,
  lockImg,
  font,
  waterClip,
}: {
  index: number;
  cx: number;
  top: number;
  size: number;
  pip: number;
  locked: boolean;
  state: BoardState;
  bucketImg: SkImage | null;
  lockImg: SkImage | null;
  font: SkFont | null;
  waterClip: ReturnType<typeof Skia.Path.Make>;
}) {
  const fill = state.fills[index];
  const lift = useSharedValue(0);
  const pop = useSharedValue(1);
  const squash = useSharedValue(0);
  const bx = cx - S / 2;

  // Squash on each landing, lift/fly-off on completion, pop-in on unlock: all UI thread.
  useAnimatedReaction(
    () => Math.round(fill.value),
    (now, prev) => {
      if (prev != null && now > prev) squash.set(withSequence(withTiming(1, { duration: 70 }), withTiming(0, { duration: 110 })));
    },
  );
  const completeMs = T.bucketComplete;
  useAnimatedReaction(
    () => state.completes[index].value,
    (now, prev) => {
      if (prev == null || now <= prev) return;
      lift.set(
        withSequence(
          withTiming(0.3, { duration: completeMs * 0.3, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: completeMs * 0.7, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 0 }),
        ),
      );
      pop.set(withDelay(completeMs, withSequence(withTiming(0.2, { duration: 0 }), withSpring(1, { damping: 10 }))));
    },
  );
  useAnimatedReaction(
    () => state.unlocks[index].value,
    (now, prev) => {
      if (prev == null || now <= prev) return;
      pop.set(withSequence(withTiming(0.3, { duration: 0 }), withSpring(1, { damping: 8, stiffness: 200 })));
    },
  );

  const motion = useDerivedValue(() => {
    const l = lift.value;
    const y = l <= 0.3 ? -l * 46 : -14 - ((l - 0.3) / 0.7) * S * 1.6;
    const s = l <= 0.3 ? 1 + l * 0.45 : 1.14 - ((l - 0.3) / 0.7) * 0.45;
    const rot = l > 0.3 ? -((l - 0.3) / 0.7) * 12 : 0;
    return [
      { translateY: y },
      { rotate: (rot * Math.PI) / 180 },
      { scaleX: s * pop.value * (1 + squash.value * 0.06) },
      { scaleY: s * pop.value * (1 - squash.value * 0.06) },
    ];
  });
  const motionOpacity = useDerivedValue(() => {
    const l = lift.value;
    return l <= 0.3 ? 1 : 1 - (l - 0.3) / 0.7;
  });

  // Water, in the bucket art's 120x120 units.
  const color = useDerivedValue(() => state.bucketColors.value[index]);
  const waterOpacity = useDerivedValue(() => (color.value >= 0 && fill.value > 0.01 ? 0.93 : 0));
  const waterColors = useDerivedValue(() => {
    const c = Math.max(0, color.value);
    return [HI[c], BASE[c], LO[c]];
  });
  const surf = useDerivedValue(() => surfaceY(fill.value));
  const waterH = useDerivedValue(() => VB - surf.value);
  const surfaceX = useDerivedValue(() => insetAt(surf.value));
  const surfaceW = useDerivedValue(() => VB - 2 * insetAt(surf.value));
  const surfaceOpacity = useDerivedValue(() => (color.value >= 0 && fill.value > 0.05 ? 0.9 : 0));
  const surfaceColor = useDerivedValue(() => HI[Math.max(0, color.value)]);
  const localXf = useMemo(() => [{ translateX: bx }, { translateY: top }, { scale: S / VB }], [bx, top, S]);
  const surfaceH = (3 * VB) / S;

  // "n/8" label.
  const count = useDerivedValue(() => Math.round(Math.min(CAP, Math.max(0, fill.value))));
  const label = useDerivedValue(() => `${count.value}/${CAP}`);
  const labelX = useDerivedValue(() => (font ? cx - textWidth(font, label.value) / 2 : cx));
  const labelY = top + S * 0.8 - 22 + (font ? font.getSize() : 12) * 0.98;
  const labelColor = useDerivedValue(() => (count.value > 0 ? colors.white : colors.game.bucketCountEmpty));
  const shadowOpacity = useDerivedValue(() => (count.value > 0 ? 1 : 0));

  // Pips.
  const gap = pip * 0.45;
  const rowW = CAP * pip + (CAP - 1) * gap;
  const pipY = top + S + 2 + pip / 2;

  return (
    <Group>
      <Oval x={cx - S * 0.31} y={top + S * 0.86} width={S * 0.62} height={S * 0.1} color={colors.game.slotShadow} />
      <Group transform={motion} origin={vec(cx, top + S / 2)} opacity={motionOpacity}>
        <Group opacity={locked ? 0.35 : 1}>
          {bucketImg ? <Image image={bucketImg} x={bx} y={top} width={S} height={S} fit="contain" /> : null}
          <Group transform={localXf} clip={waterClip} opacity={waterOpacity}>
            <Rect x={0} y={surf} width={VB} height={waterH}>
              <LinearGradient start={vec(0, 44)} end={vec(0, 107)} colors={waterColors} positions={[0, 0.45, 1]} />
            </Rect>
          </Group>
          <Group transform={localXf}>
            <RoundedRect x={surfaceX} y={surf} width={surfaceW} height={surfaceH} r={surfaceH / 2} color={surfaceColor} opacity={surfaceOpacity} />
          </Group>
        </Group>
        {!locked && font ? (
          <Group>
            <Text x={labelX} y={labelY + 1.5} text={label} font={font} color={colors.game.bucketCountShadow} opacity={shadowOpacity}>
              <BlurMask blur={1.2} style="normal" />
            </Text>
            <Text x={labelX} y={labelY} text={label} font={font} color={labelColor} />
          </Group>
        ) : null}
      </Group>

      {locked && lockImg ? <Image image={lockImg} x={cx - S * 0.25} y={top + S * 0.3} width={S * 0.5} height={S * 0.5} fit="contain" /> : null}

      <Group opacity={locked ? 0.35 : 1}>
        {Array.from({ length: CAP }, (_, p) => (
          <Pip key={p} index={p} fill={fill} color={color} x={cx - rowW / 2 + pip / 2 + p * (pip + gap)} y={pipY} r={pip / 2} />
        ))}
      </Group>
    </Group>
  );
}

function Pip({ index, fill, color, x, y, r }: { index: number; fill: SharedValue<number>; color: SharedValue<number>; x: number; y: number; r: number }) {
  const c = useDerivedValue(() => (fill.value >= index + 0.5 && color.value >= 0 ? BASE[color.value] : colors.game.pipEmpty));
  return <Circle cx={x} cy={y} r={r} color={c} />;
}

// ---------------------------------------------------------------- particles

function Drops({ state, sheet }: { state: BoardState; sheet: SharedValue<SkImage | null> }) {
  const { drops, dropColor, clock } = state;
  const sprites = useRectBuffer(DROP_POOL, (r) => {
    'worklet';
    r.setXYWH(dropColor.value * TILE, DROP_ROW * TILE, TILE, TILE);
  });
  const xf = useRSXformBuffer(DROP_POOL, (val, i) => {
    'worklet';
    const f = dropFrame(drops.value[i], clock.value);
    if (!f) return val.set(0, 0, -9999, -9999);
    setXform(val, TILE, f.size, 0, f.x, f.y);
  });
  return <Atlas image={sheet} sprites={sprites} transforms={xf} />;
}

function Sparks({ state, sheet }: { state: BoardState; sheet: SharedValue<SkImage | null> }) {
  const { sparks, clock } = state;
  const sprites = useMemo(() => {
    const t = tileRect(SPARK_COL, MISC_ROW);
    return Array.from({ length: SPARK_POOL }, () => Skia.XYWHRect(t.x, t.y, t.width, t.height));
  }, []);
  const xf = useRSXformBuffer(SPARK_POOL, (val, i) => {
    'worklet';
    const f = sparkFrame(sparks.value[i], clock.value);
    if (!f) return val.set(0, 0, -9999, -9999);
    setXform(val, TILE, f.size, f.rot, f.x, f.y);
  });
  const alpha = useColorBuffer(SPARK_POOL, (c, i) => {
    'worklet';
    const f = sparkFrame(sparks.value[i], clock.value);
    c[0] = 1;
    c[1] = 1;
    c[2] = 1;
    c[3] = f ? f.alpha : 0;
  });
  return <Atlas image={sheet} sprites={sprites} transforms={xf} colors={alpha} colorBlendMode="srcIn" />;
}

const POP_TEXT = `+${COINS_PER_BUCKET}`;
const POP_COIN = 24;

function CoinPop({ index, state, font, coin }: { index: number; state: BoardState; font: SkFont | null; coin: SkImage | null }) {
  const frame = useDerivedValue(() => popFrame(state.pops.value[index], state.clock.value));
  const opacity = useDerivedValue(() => (frame.value ? frame.value.alpha : 0));
  const xf = useDerivedValue(() => {
    const f = frame.value;
    return f ? [{ translateX: f.x }, { translateY: f.y }, { scale: f.scale }] : [{ translateX: -9999 }, { translateY: -9999 }, { scale: 0 }];
  });
  const textW = font ? textWidth(font, POP_TEXT) : 28;
  const total = textW + 3 + POP_COIN;
  const x0 = -total / 2;
  const baseline = 8;
  return (
    <Group transform={xf} opacity={opacity}>
      {font ? <Text x={x0} y={baseline + 2} text={POP_TEXT} font={font} color={colors.game.coinPopShadow} /> : null}
      {font ? <Text x={x0} y={baseline} text={POP_TEXT} font={font} color={colors.white} /> : null}
      {coin ? <Image image={coin} x={x0 + textW + 3} y={-POP_COIN / 2} width={POP_COIN} height={POP_COIN} fit="contain" /> : null}
    </Group>
  );
}
