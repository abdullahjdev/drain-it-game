import { BlendColor, Group, Image, Rect, RoundedRect, useImage, useTexture, type SkImage } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';

import { ASSETS, colors, WATER_COLORS } from '@/theme';

/**
 * One GPU texture holding every small sprite the board draws with <Atlas>
 * (a few draw calls instead of 100+ views). Built once on the UI thread.
 *
 *   row 0: jelly block per color        row 1: backing square per color (lo, 90%)
 *   row 2: droplet per color (+ shine)  row 3: highlight glow, sparkle
 */
export const TILE = 128;
export const SHEET_SIZE = { width: TILE * WATER_COLORS.length, height: TILE * 4 };

/** The glow tile covers 1.32 cells (halo reaches 0.16 cell outside the block). */
export const GLOW_SPAN = 1.32;

export const tileRect = (col: number, row: number) => {
  'worklet';
  return { x: col * TILE, y: row * TILE, width: TILE, height: TILE };
};
export const JELLY_ROW = 0;
export const BACK_ROW = 1;
export const DROP_ROW = 2;
export const MISC_ROW = 3;
export const GLOW_COL = 0;
export const SPARK_COL = 1;

function Sheet({ jelly, drop, sparkle }: { jelly: (SkImage | null)[]; drop: SkImage | null; sparkle: SkImage | null }) {
  const u = TILE / GLOW_SPAN; // one cell in glow-tile units
  return (
    <Group>
      {WATER_COLORS.map((name, k) => {
        const shade = colors.water[name];
        const img = jelly[k];
        return (
          <Group key={name}>
            {img ? <Image image={img} x={k * TILE} y={JELLY_ROW * TILE} width={TILE} height={TILE} fit="contain" /> : null}
            <Rect x={k * TILE} y={BACK_ROW * TILE} width={TILE} height={TILE} color={shade.lo} opacity={0.9} />
            {drop ? (
              <Group>
                <Image image={drop} x={k * TILE} y={DROP_ROW * TILE} width={TILE} height={TILE} fit="contain">
                  <BlendColor color={shade.base} mode="srcIn" />
                </Image>
                <RoundedRect
                  x={k * TILE + TILE * 0.34}
                  y={DROP_ROW * TILE + TILE * 0.52}
                  width={TILE * 0.14}
                  height={TILE * 0.22}
                  r={TILE * 0.1}
                  color={colors.white}
                  opacity={0.85}
                />
              </Group>
            ) : null}
          </Group>
        );
      })}
      {/* Highlight glow: soft 45% halo + solid rounded square, like the old view glow. */}
      <RoundedRect x={GLOW_COL * TILE} y={MISC_ROW * TILE} width={TILE} height={TILE} r={0.42 * u} color={colors.game.glow} opacity={0.45} />
      <RoundedRect
        x={GLOW_COL * TILE + 0.08 * u}
        y={MISC_ROW * TILE + 0.08 * u}
        width={TILE - 0.16 * u}
        height={TILE - 0.16 * u}
        r={0.34 * u}
        color={colors.game.glow}
      />
      {sparkle ? <Image image={sparkle} x={SPARK_COL * TILE} y={MISC_ROW * TILE} width={TILE} height={TILE} fit="contain" /> : null}
    </Group>
  );
}

/** The sprite sheet texture (null until every image has loaded). */
export function useSpriteSheet(): SharedValue<SkImage | null> {
  const pink = useImage(ASSETS.block.pink);
  const yellow = useImage(ASSETS.block.yellow);
  const green = useImage(ASSETS.block.green);
  const blue = useImage(ASSETS.block.blue);
  const purple = useImage(ASSETS.block.purple);
  const orange = useImage(ASSETS.block.orange);
  const teal = useImage(ASSETS.block.teal);
  const drop = useImage(ASSETS.fx.drop);
  const sparkle = useImage(ASSETS.fx.sparkle);
  const ready = pink && yellow && green && blue && purple && orange && teal && drop && sparkle;
  return useTexture(
    // Same order as WATER_COLORS.
    ready ? <Sheet jelly={[pink, yellow, green, blue, purple, orange, teal]} drop={drop} sparkle={sparkle} /> : <Group />,
    SHEET_SIZE,
    [ready],
  );
}
