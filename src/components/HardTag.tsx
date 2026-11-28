import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/theme';

/** Red "HARD" tag for every 10th level (map node, level banner). */
export function HardTag({ size = 12 }: { size?: number }) {
  return (
    <View style={[styles.tag, { paddingHorizontal: size * 0.55, borderRadius: size * 0.7, borderBottomWidth: Math.max(2, size / 5) }]}>
      <Text style={[styles.text, { fontSize: size, lineHeight: size * 1.25 }]}>HARD</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { backgroundColor: colors.game.hardTag, borderColor: colors.game.hardTagLip, paddingVertical: 1 },
  text: { color: colors.game.hardTagText, fontFamily: fonts.bold, letterSpacing: 0.5 },
});
