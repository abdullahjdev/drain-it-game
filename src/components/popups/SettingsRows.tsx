import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Toggle } from '@/components/Toggle';
import { useProgress, type Settings } from '@/state/progress';
import { ASSETS, colors, fonts, radii } from '@/theme';

const ROWS: { key: keyof Settings; label: string; icon: number }[] = [
  { key: 'sound', label: 'Sound', icon: ASSETS.icon.sound }, // pink tile
  { key: 'music', label: 'Music', icon: ASSETS.icon.music }, // purple tile
  { key: 'vibration', label: 'Vibration', icon: ASSETS.icon.vibration }, // blue tile
];

/** Sound / Music / Vibration rows with chunky toggles (Pause and Settings popups). */
export function SettingsRows() {
  const settings = useProgress((s) => s.settings);
  const setSetting = useProgress((s) => s.setSetting);
  return (
    <View style={styles.col}>
      {ROWS.map((r) => (
        <View key={r.key} style={styles.rowLip}>
          <View style={styles.row}>
            <Image source={r.icon} style={styles.icon} contentFit="contain" />
            <Text style={styles.label}>{r.label}</Text>
            <Toggle label={r.label} value={settings[r.key]} onChange={(v) => setSetting(r.key, v)} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { alignSelf: 'stretch', gap: 10 },
  rowLip: { backgroundColor: colors.ui.rowLip, borderRadius: radii.pill, paddingBottom: 4 },
  row: {
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 12,
    gap: 10,
  },
  icon: { width: 44, height: 44 },
  label: { flex: 1, color: colors.ink, fontFamily: fonts.semibold, fontSize: 18 },
});
