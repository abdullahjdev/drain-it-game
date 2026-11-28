import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { fadeIn, fadeOut, popIn } from '@/components/anim';
import { ChunkyButton } from '@/components/ChunkyButton';
import { Toggle } from '@/components/Toggle';
import { useDevSettings } from '@/config/devFlags';
import { colors, fonts, type ButtonVariant } from '@/theme';

export type DevItem<A extends string> = { action: A; label: string; variant: ButtonVariant };

/** Dev-only [perf] pour logger (Metro log), off by default. */
function PerfRow() {
  const perfLog = useDevSettings((d) => d.perfLog);
  const setPerfLog = useDevSettings((d) => d.setPerfLog);
  return (
    <View style={styles.flagRow}>
      <Text style={styles.flagLabel}>Log pour perf ([perf] lines in Metro)</Text>
      <Toggle label="Log pour perf" value={perfLog} onChange={setPerfLog} />
    </View>
  );
}

/** "Jump to level…": type a number, Go (unlocks up to it and opens it). */
function JumpRow({ onJump }: { onJump: (level: number) => void }) {
  const [text, setText] = useState('');
  const n = Number(text);
  const ok = Number.isInteger(n) && n >= 1;
  return (
    <View style={styles.jump}>
      <Text style={styles.section}>Jump to level…</Text>
      <View style={styles.jumpRow}>
        <TextInput
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder="e.g. 51"
          placeholderTextColor={colors.ui.muted}
          maxLength={5}
          returnKeyType="go"
          onSubmitEditing={() => ok && onJump(n)}
          style={styles.input}
          accessibilityLabel="Level number"
        />
        <ChunkyButton variant="green" label="Go" disabled={!ok} onPress={() => onJump(n)} style={styles.go} />
      </View>
    </View>
  );
}

/** __DEV__ playtest sheet (long-press the level pill in game, or the title on home). */
export function DevSheet<A extends string>({
  items,
  onAction,
  onClose,
  bottom,
  showPerfToggle = false,
  onJump,
}: {
  items: readonly DevItem<A>[];
  onAction: (a: A) => void;
  onClose: () => void;
  bottom: number;
  showPerfToggle?: boolean;
  onJump?: (level: number) => void;
}): ReactNode {
  return (
    <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close dev tools" />
      <Animated.View entering={popIn} style={[styles.sheet, { paddingBottom: bottom + 16 }]}>
        <Text style={styles.title}>Dev tools</Text>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {onJump ? <JumpRow onJump={onJump} /> : null}
          <View style={styles.grid}>
            {items.map((it) => (
              <ChunkyButton key={it.action} variant={it.variant} label={it.label} onPress={() => onAction(it.action)} style={styles.btn} />
            ))}
          </View>
          {showPerfToggle ? <PerfRow /> : null}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.modalDim, justifyContent: 'flex-end', zIndex: 150 },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.game.devSheetBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 16,
    paddingHorizontal: 16,
    gap: 12,
  },
  scroll: { gap: 14 },
  title: { color: colors.white, fontFamily: fonts.bold, fontSize: 18, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  btn: { flexBasis: '47%', flexGrow: 1 },
  jump: { gap: 6 },
  jumpRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: colors.white,
    color: colors.ink,
    fontFamily: fonts.semibold,
    fontSize: 18,
    paddingHorizontal: 14,
  },
  go: { minWidth: 90 },
  section: { color: colors.ui.muted, fontFamily: fonts.semibold, fontSize: 14 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flagLabel: { flex: 1, color: colors.white, fontFamily: fonts.medium, fontSize: 15 },
});
