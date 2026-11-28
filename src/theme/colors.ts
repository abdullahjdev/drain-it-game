/** Index = engine Color (0-6). Orange and teal appear from 6-color levels on. */
export const WATER_COLORS = ['pink', 'yellow', 'green', 'blue', 'purple', 'orange', 'teal'] as const;
export type WaterColor = (typeof WATER_COLORS)[number];

export type Shade = { base: string; hi: string; lo: string };

export const water: Record<WaterColor, Shade> = {
  pink: { base: '#FF4F7B', hi: '#FFA2BD', lo: '#D62A5C' },
  yellow: { base: '#FFC93A', hi: '#FFEB94', lo: '#E89A10' },
  green: { base: '#35D47F', hi: '#94F2BD', lo: '#15A35D' },
  blue: { base: '#3AA7FF', hi: '#9FD8FF', lo: '#1A78D8' },
  purple: { base: '#A56CFF', hi: '#D6B8FF', lo: '#7A3FE0' },
  orange: { base: '#FF8A2A', hi: '#FFC38A', lo: '#E0620A' },
  teal: { base: '#1FD1C1', hi: '#9FF3EA', lo: '#0FA396' },
};

export const BUTTON_VARIANTS = ['green', 'orange', 'purple', 'blue', 'pink', 'gray'] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];

/** top/bottom = gradient stops, lip = darker bottom edge */
export const button: Record<ButtonVariant, { top: string; bottom: string; lip: string }> = {
  green: { top: '#62D86A', bottom: '#2FB54A', lip: '#1F8A36' },
  orange: { top: '#FFC04D', bottom: '#FF8A1F', lip: '#D0620A' },
  purple: { top: '#B98BFF', bottom: '#8A55F5', lip: '#6433C9' },
  blue: { top: '#6CC8FF', bottom: '#2E96F2', lip: '#1B6FC0' },
  pink: { top: '#FF8DB3', bottom: '#FF5A8C', lip: '#D23767' },
  gray: { top: '#C9C2E0', bottom: '#A79FC6', lip: '#8078A3' },
};

/** Gameplay-screen tokens. Values from docs/prototype.html unless noted. */
export const game = {
  /** Level number inside the level pill (spec). */
  levelNumber: '#FF5B8E',
  pillShadow: 'rgba(80,40,160,0.15)',
  timerTrack: 'rgba(255,255,255,0.55)',
  timerTrackBorder: 'rgba(110,70,200,0.25)',
  timerOk: [button.green.top, button.green.bottom] as const,
  timerWarn: [button.orange.top, button.orange.bottom] as const,
  timerDanger: ['#FF8A8A', '#FF3B4F'] as const,
  timerIced: ['#E6F8FF', '#7FD0FF'] as const,
  timerGloss: 'rgba(255,255,255,0.55)',
  timerText: '#FFFFFF',
  timerTextShadow: 'rgba(60,20,120,0.6)',
  freezeBadgeBg: '#E7F7FF',
  freezeBadgeText: '#1F86D6',
  iceTint: 'rgba(190,235,255,0.45)',
  iceEdge: 'rgba(200,240,255,0.9)',
  glow: '#FFFFFF',
  hintRing: '#FFFFFF',
  // Sits over the white tank frame, so it needs a color.
  hintArrow: button.orange.bottom,
  toastBg: 'rgba(50,25,110,0.88)',
  coinPopShadow: '#C77A00',
  bucketCountEmpty: '#9B88D6',
  bucketCountShadow: 'rgba(0,0,0,0.3)',
  pipEmpty: 'rgba(61,42,107,0.18)',
  slotShadow: 'rgba(60,20,130,0.22)',
  wonGlow: 'rgba(255,255,220,0.95)',
  bannerSub: 'rgba(80,40,170,0.7)',
  devSheetBg: 'rgba(20,10,50,0.92)',
  /** Red "HARD" tag (map node + level banner). */
  hardTag: '#FF3B4F',
  hardTagLip: '#C21F35',
  hardTagText: '#FFFFFF',
  /** FTUE coach bubble + booster spotlight ring. */
  coachBg: '#FFFFFF',
  coachLip: '#D5C7FA',
  coachText: '#3D2A6B',
  coachRing: '#FFE66B',
  /** "Bigger tank!" pill in the level banner. */
  biggerTankBg: button.blue.bottom,
  biggerTankLip: button.blue.lip,
  // Glass tank frame (drawn with Skia from drain-it-assets/svg/tank-a-glass.svg).
  tankBodyTop: 'rgba(255,255,255,0.95)',
  tankBodyBottom: 'rgba(233,224,255,0.75)',
  tankOuterStroke: '#FFFFFF',
  tankWindowStroke: '#B9A2F7',
  tankGlint: '#FFFFFF',
};

/** Shared UI tokens (popups, pills, toggles). */
export const ui = {
  pillLip: '#B9A2F7',
  cardShadow: 'rgba(20,5,60,0.4)',
  softShadow: 'rgba(60,20,130,0.28)',
  /** Title 3D edge, top to bottom (spec), plus the soft blur under it. */
  titleLayers: ['#D6B8FF', '#A56CFF', '#7A3FE0', '#5626A8'] as const,
  titleBlur: 'rgba(50,20,110,0.45)',
  muted: '#9B8CC4',
  rowLip: '#E0D6FA',
  toggleOff: '#D9D1F2',
  toggleOffLip: '#B9ADD9',
  toggleKnob: '#FFFFFF',
  badgeRed: '#FF3B4F',
  badgeRedLip: '#C41F33',
  progressTrack: '#E5DDFB',
  /** Booster offer: radial yellow glow behind the illustration. */
  offerGlow: '#FFF3A6',
  offerGlowEdge: 'rgba(255,243,166,0)',
  coinPopMinus: '#FF3B4F',
  textShadowDark: 'rgba(0,0,0,0.22)',
};

/** Home level map (spec: Meadow 3D). */
export const home = {
  road: '#FFF4D6',
  roadShadow: '#E6CC98',
  roadDots: '#FFFFFF',
  ring: '#FFFFFF',
  done: ['#6BE07A', '#27B14C'] as const,
  doneLip: '#17803F',
  doneTextShadow: '#0E5A2A',
  current: ['#FFC04D', '#FF8A1F'] as const,
  currentLip: '#C0560A',
  currentGlow: 'rgba(255,226,110,0.75)',
  currentTextShadow: '#A04506',
  locked: ['#F1ECFF', '#CFC4EE'] as const,
  lockedLip: '#AFA2D8',
  tagBg: '#FFFFFF',
  tagText: '#FF5B8E',
  navBar: '#FFFFFF',
  navLip: '#D5C7FA',
  /** Zone signposts ("Sunny Meadow"…). */
  signBoard: '#FFD98A',
  signLip: '#B87A2E',
  signText: '#6B3F12',
  /** Next-photo teaser. */
  teaserFrost: 'rgba(255,255,255,0.25)',
  teaserBadge: '#FF5B8E',
  /** Streak chip on home. */
  streakBg: '#FFFFFF',
  streakLip: '#FFC9A8',
  streakText: '#E0620A',
  /** Idle clouds on home. */
  cloud: 'rgba(255,255,255,0.85)',
};

/** Daily reward grid. */
export const daily = {
  today: ['#FFF6CF', '#FFE28A'] as const,
  todayLip: '#F0B52A',
  todayText: '#C77A00',
  todayGlow: 'rgba(255,200,40,0.9)',
  future: '#EBE4FF',
  futureLip: '#CBBCF5',
  futureText: '#8A78C4',
  day7: ['#E6F5FF', '#C7E8FF'] as const,
  day7Lip: '#92C9F2',
  day7Text: '#2B7FC4',
  claimedOverlay: 'rgba(53,212,127,0.85)',
  flameOuter: '#FFD84A',
  flameInner: '#FF7A1A',
};

export const album = {
  frost: 'rgba(235,225,255,0.35)',
  viewerBg: 'rgba(25,10,60,0.94)',
};

export const colors = {
  ink: '#3D2A6B',
  body: '#6F5BA8',
  white: '#FFFFFF',
  cardTop: '#FFFFFF',
  cardBottom: '#F2ECFF',
  cardLip: '#BCA6F8',
  modalDim: 'rgba(35,15,80,0.58)',
  bgGradient: ['#FF9FD2', '#C393FF', '#7CC6FF'] as const,
  splash: '#C393FF',
  titleShadow1: '#8A55F5',
  titleShadow2: '#6433C9',
  water,
  button,
  game,
  ui,
  home,
  daily,
  album,
};
