export const radii = {
  card: 28,
  button: 18,
  pill: 16,
} as const;

export const sizes = {
  /** Minimum touch target (both axes). */
  touch: 44,
  /** Height of the solid "lip" under chunky buttons / cards. */
  lip: 6,
  /** How far a ChunkyButton travels when pressed. */
  pressTravel: 4,
  titleFont: 66,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;
