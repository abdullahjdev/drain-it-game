import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Atlas, Canvas, Skia, useColorBuffer, useImage, useRSXformBuffer } from '@shopify/react-native-skia';

import { ASSETS } from '@/theme';
import { CONFETTI_POOL, confettoFrame, setXform } from './boardAnim';
import type { BoardState } from './useBoard';

/** Confetti on its own canvas above the popups (win card), same clock as the board. */
export const ConfettiCanvas = memo(function ConfettiCanvas({ state }: { state: BoardState }) {
  const img = useImage(ASSETS.fx.confetti);
  const tile = img ? img.width() : 256;
  const { confetti, clock } = state;
  const sprites = useMemo(() => Array.from({ length: CONFETTI_POOL }, () => Skia.XYWHRect(0, 0, tile, tile)), [tile]);
  const xf = useRSXformBuffer(CONFETTI_POOL, (val, i) => {
    'worklet';
    const c = confetti.value[i];
    const f = confettoFrame(c, clock.value);
    if (!f) return val.set(0, 0, -9999, -9999);
    setXform(val, tile, c.size, f.rot, f.x, f.y);
  });
  const alpha = useColorBuffer(CONFETTI_POOL, (col, i) => {
    'worklet';
    const f = confettoFrame(confetti.value[i], clock.value);
    col[0] = 1;
    col[1] = 1;
    col[2] = 1;
    col[3] = f ? f.alpha : 0;
  });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        <Atlas image={img} sprites={sprites} transforms={xf} colors={alpha} colorBlendMode="srcIn" />
      </Canvas>
    </View>
  );
});
