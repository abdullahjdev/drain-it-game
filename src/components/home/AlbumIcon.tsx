import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { button, colors } from '@/theme';

/** Nav icon for the Album, drawn in the same chunky tile style as the PNG icons (pink tile + lip). */
export function AlbumIcon({ size = 50 }: { size?: number }) {
  const lip = size * 0.1;
  const r = size * 0.26;
  const g = size * 0.56;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.abs, { top: lip, width: size, height: size - lip, borderRadius: r, backgroundColor: button.pink.lip }]} />
      <LinearGradient
        colors={[button.pink.top, button.pink.bottom]}
        style={[styles.face, { width: size, height: size - lip, borderRadius: r }]}
      >
        <Svg width={g} height={g} viewBox="0 0 24 24">
          <Rect x={2} y={3} width={20} height={18} rx={4} fill={colors.white} />
          <Rect x={4.5} y={5.5} width={15} height={13} rx={2} fill={button.pink.bottom} />
          <Circle cx={15.5} cy={9.5} r={2} fill={colors.white} />
          <Path d="M4.5 16.5 L9.5 11 L13 15 L15 13 L19.5 17.5 L19.5 18.5 L4.5 18.5 Z" fill={colors.white} />
        </Svg>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute', left: 0 },
  face: { alignItems: 'center', justifyContent: 'center' },
});
