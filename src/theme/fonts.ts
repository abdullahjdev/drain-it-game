import {
  Fredoka_400Regular,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
} from '@expo-google-fonts/fredoka';

/** Passed to useFonts() in app/_layout.tsx. */
export const FONT_SOURCES = {
  Fredoka_400Regular,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
};

/**
 * Use these as fontFamily. Each weight is its own family, so do NOT also set
 * fontWeight (Android would fall back to a synthetic bold of the system font).
 */
export const fonts = {
  regular: 'Fredoka_400Regular',
  medium: 'Fredoka_500Medium',
  semibold: 'Fredoka_600SemiBold',
  bold: 'Fredoka_700Bold',
} as const;
