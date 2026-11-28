import { Easing, FadeOut, Keyframe } from 'react-native-reanimated';

import { ms, TUNING } from '@/config/tuning';

// Keyframe / built-in animations work on native and web alike (custom worklet
// entering functions are ignored on web, which made popups untestable there).

/**
 * Shared popup entrance (use as `entering={popIn}`): fade + scale 0.92 → 1 with
 * a single small back-ease overshoot, in TUNING.modalInMs. Interactive at once.
 */
export const popIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: TUNING.modalFromScale }] },
  70: { opacity: 1 },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.out(Easing.back(TUNING.modalBack)) },
}).duration(ms(TUNING.modalInMs));

/** Backdrop fade-in, same length as popIn. */
export const fadeIn = new Keyframe({
  0: { opacity: 0 },
  100: { opacity: 1 },
}).duration(ms(TUNING.modalInMs));

/** Shared popup exit (use as `exiting={fadeOut}`): quick fade. */
export const fadeOut = FadeOut.duration(ms(TUNING.modalOutMs));
