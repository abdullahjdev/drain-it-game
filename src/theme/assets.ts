import type { WaterColor } from './colors';

/**
 * The CHOSEN art for the game. assets/images/ holds every option from
 * drain-it-assets/ (a/b/c variants); only the chosen ones are mapped here.
 *
 * To swap a style, change the file name in the require(), e.g.
 *   bucket: require('../../assets/images/bucket-b-steel.png'),
 *   block.pink: require('../../assets/images/block-c-bubble-pink.png'),
 *   icon.pause: require('../../assets/images/icon-pause-b-round.png'),
 * require() paths must be string literals (Metro resolves them at build time),
 * so they can't be built from variables.
 */

/** Metro asset id returned by require(); works with expo-image and RN <Image>. */
type Img = number;

export const ICON_NAMES = [
  'check',
  'close',
  'daily',
  'home',
  'music',
  'pause',
  'play',
  'plus',
  'retry',
  'settings',
  'shop',
  'sound',
  'vibration',
  'watchAd',
] as const;
export type IconName = (typeof ICON_NAMES)[number];

export type BoosterName = 'bucketPlus' | 'freeze' | 'undo';
export type FxName = 'drop' | 'sparkle' | 'bubble' | 'confetti';

export const ASSETS: {
  block: Record<WaterColor, Img>;
  bucket: Img;
  coin: Img;
  icon: Record<IconName, Img>;
  booster: Record<BoosterName, Img>;
  /** -b-illustrated versions, for the Booster Offer popup. */
  boosterArt: Record<BoosterName, Img>;
  /** Round pink X for popup close buttons (spec asks for a round one). */
  closeRound: Img;
  timer: Img;
  lock: Img;
  star: { full: Img; empty: Img };
  reward: Img;
  tank: Img;
  background: Img;
  /** Home map zones: meadow (1-20), ocean (21-50), sunset (51+). */
  zones: readonly [Img, Img, Img];
  pictures: readonly Img[];
  /** Same images by level-file name (LevelFile.picture). */
  picture: Record<'flower' | 'cat' | 'sailboat', Img>;
  fx: Record<FxName, Img>;
  appIcon: Img;
} = {
  block: {
    pink: require('../../assets/images/block-a-jelly-pink.png'),
    yellow: require('../../assets/images/block-a-jelly-yellow.png'),
    green: require('../../assets/images/block-a-jelly-green.png'),
    blue: require('../../assets/images/block-a-jelly-blue.png'),
    purple: require('../../assets/images/block-a-jelly-purple.png'),
    orange: require('../../assets/images/block-a-jelly-orange.png'),
    teal: require('../../assets/images/block-a-jelly-teal.png'),
  },
  // Empty shell; the water level is drawn in code.
  bucket: require('../../assets/images/bucket-a-plastic.png'),
  coin: require('../../assets/images/coin-a-star.png'),
  icon: {
    check: require('../../assets/images/icon-check-a-tile.png'),
    close: require('../../assets/images/icon-close-a-tile.png'),
    daily: require('../../assets/images/icon-daily-a-tile.png'),
    home: require('../../assets/images/icon-home-a-tile.png'),
    music: require('../../assets/images/icon-music-a-tile.png'),
    pause: require('../../assets/images/icon-pause-a-tile.png'),
    play: require('../../assets/images/icon-play-a-tile.png'),
    plus: require('../../assets/images/icon-plus-a-tile.png'),
    retry: require('../../assets/images/icon-retry-a-tile.png'),
    settings: require('../../assets/images/icon-settings-a-tile.png'),
    shop: require('../../assets/images/icon-shop-a-tile.png'),
    sound: require('../../assets/images/icon-sound-a-tile.png'),
    vibration: require('../../assets/images/icon-vibration-a-tile.png'),
    watchAd: require('../../assets/images/icon-watch-ad-a-tile.png'),
  },
  booster: {
    bucketPlus: require('../../assets/images/booster-bucket-plus-a-tile.png'),
    freeze: require('../../assets/images/booster-freeze-a-tile.png'),
    undo: require('../../assets/images/booster-undo-a-tile.png'),
  },
  boosterArt: {
    bucketPlus: require('../../assets/images/booster-bucket-plus-b-illustrated.png'),
    freeze: require('../../assets/images/booster-freeze-b-illustrated.png'),
    undo: require('../../assets/images/booster-undo-b-illustrated.png'),
  },
  closeRound: require('../../assets/images/icon-close-b-round.png'),
  timer: require('../../assets/images/timer-a-alarm.png'),
  lock: require('../../assets/images/lock-a-gold.png'),
  star: {
    full: require('../../assets/images/star-b-soft.png'),
    empty: require('../../assets/images/star-c-empty.png'),
  },
  reward: require('../../assets/images/reward-a-gift.png'),
  // 360x440 frame; the transparent window is at x20 y20, 320x400.
  tank: require('../../assets/images/tank-a-glass.png'),
  background: require('../../assets/images/bg-a-meadow.png'),
  zones: [
    require('../../assets/images/bg-a-meadow.png'),
    require('../../assets/images/bg-b-ocean.png'),
    require('../../assets/images/bg-c-sunset.png'),
  ],
  // 16x20 pixel art hidden behind the water; render with no smoothing.
  pictures: [
    require('../../assets/images/picture-1-flower.png'),
    require('../../assets/images/picture-2-cat.png'),
    require('../../assets/images/picture-3-sailboat.png'),
  ],
  picture: {
    flower: require('../../assets/images/picture-1-flower.png'),
    cat: require('../../assets/images/picture-2-cat.png'),
    sailboat: require('../../assets/images/picture-3-sailboat.png'),
  },
  fx: {
    drop: require('../../assets/images/fx-drop.png'),
    sparkle: require('../../assets/images/fx-sparkle.png'),
    bubble: require('../../assets/images/fx-bubble.png'),
    confetti: require('../../assets/images/fx-confetti.png'),
  },
  appIcon: require('../../assets/images/appicon-a-bucket.png'),
};
