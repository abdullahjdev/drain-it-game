import * as Haptics from 'expo-haptics';

import { isAdOpen } from './adState';
import { checkNativeCall } from './pourGuard';

let enabled = true;

export function setHapticsEnabled(value: boolean) {
  enabled = value;
}

export function isHapticsEnabled() {
  return enabled;
}

// Fire-and-forget: haptics are cosmetic, so failures (e.g. web, simulator) are ignored.
function run(what: string, p: () => Promise<void>, allowInPour = false) {
  if (!enabled || isAdOpen()) return;
  checkNativeCall(`haptic ${what}`, allowInPour);
  p().catch(() => {});
}

export const haptics = {
  light: () => run('light', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  medium: () => run('medium', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  heavy: () => run('heavy', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  selection: () => run('selection', () => Haptics.selectionAsync()),
  success: () => run('success', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run('warning', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run('error', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /**
   * The one haptic allowed inside a pour: first bucket completion. An impact,
   * not a notification (UINotificationFeedbackGenerator is heavier).
   */
  bucketDone: () => run('bucketDone', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), true),
};
