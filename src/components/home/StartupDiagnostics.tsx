import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';

import { ChunkyButton } from '@/components/ChunkyButton';
import { ModalCard } from '@/components/ModalCard';
import { startupReport } from '@/services/startup';
import { colors, fonts } from '@/theme';

/**
 * Hidden startup diagnostics (all builds, incl. TestFlight): hold the "Drain It"
 * title on home for 3 s. Shows the startup timeline and every JS/UI thread
 * stall of the first 20 s (ms since JS start). Screenshot it and send it over.
 */
export function StartupDiagnostics({ onClose, onDevTools }: { onClose: () => void; onDevTools?: () => void }) {
  const [lines, setLines] = useState(startupReport);
  const version = `${Constants.expoConfig?.version ?? '?'} (${Platform.OS} ${String(Platform.Version)})`;
  return (
    <ModalCard visible title="Startup" ribbon="blue" onClose={onClose}>
      <Text style={styles.sub}>ms since JS start · v{version}</Text>
      <View style={styles.box}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {lines.map((l, i) => (
            <Text key={i} style={[styles.line, l.startsWith('  ') && styles.stall]} selectable>
              {l}
            </Text>
          ))}
        </ScrollView>
      </View>
      <View style={styles.col}>
        <ChunkyButton variant="blue" label="Refresh" onPress={() => setLines(startupReport())} />
        {onDevTools ? <ChunkyButton variant="gray" label="Dev tools" onPress={onDevTools} /> : null}
      </View>
    </ModalCard>
  );
}

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const styles = StyleSheet.create({
  sub: { color: colors.ui.muted, fontFamily: fonts.medium, fontSize: 13, marginTop: -6 },
  box: { alignSelf: 'stretch', backgroundColor: colors.ui.progressTrack, borderRadius: 14, padding: 10 },
  scroll: { maxHeight: 300 },
  content: { gap: 2 },
  line: { color: colors.ink, fontFamily: mono, fontSize: 12 },
  stall: { color: colors.ui.badgeRed },
  col: { alignSelf: 'stretch', gap: 10 },
});
