import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

/** "▶" drawn as a shape (the glyph isn't in Fredoka and iOS may render it as an emoji). */
export function PlayGlyph({ size = 16, color = colors.white }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      <Path d="M4 2.5 L13.5 8 L4 13.5 Z" fill={color} stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

export function FlameGlyph({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.4-5.2.3 1.6 1 2.6 2.1 3.2C11 8 11 5 12 2z"
        fill={colors.daily.flameOuter}
      />
      <Path d="M12 12c.6 1.8 2.5 2.6 2.5 4.6a2.5 2.5 0 0 1-5 0c0-1.3.8-2.2 1.5-2.8.2.8.6 1.2 1 1.4-.2-1.2-.2-2.2 0-3.2z" fill={colors.daily.flameInner} />
    </Svg>
  );
}

export function CheckGlyph({ size = 28, color = colors.white }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
