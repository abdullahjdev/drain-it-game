import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, sizes } from '@/theme';

/**
 * White title with a stacked 3D edge (spec: 0 3px #D6B8FF, 0 6px #A56CFF,
 * 0 9px #7A3FE0, 0 12px #5626A8 at 66px) plus a soft blur under it. RN allows
 * one textShadow per Text, so each layer is a copy offset downward. Offsets
 * scale with `size`.
 */
export function GameTitle({ text = 'Drain It', size = sizes.titleFont }: { text?: string; size?: number }) {
  const base = { fontSize: size, lineHeight: size * 1.2 };
  const step = (3 / 66) * size;
  const layers = colors.ui.titleLayers;
  return (
    <View accessibilityRole="header" accessibilityLabel={text} style={{ paddingBottom: step * layers.length }}>
      {[...layers].reverse().map((c, i) => {
        const depth = layers.length - i; // deepest first
        const deepest = i === 0;
        return (
          <Text
            key={c}
            importantForAccessibility="no"
            style={[
              styles.text,
              base,
              styles.layer,
              { top: step * depth, color: c },
              deepest && {
                textShadowColor: colors.ui.titleBlur,
                textShadowOffset: { width: 0, height: step * 2 },
                textShadowRadius: step * 4,
              },
            ]}
          >
            {text}
          </Text>
        );
      })}
      <Text style={[styles.text, base, styles.face]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.bold, textAlign: 'center' },
  layer: { position: 'absolute', left: 0, right: 0 },
  face: { color: colors.white },
});
