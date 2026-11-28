import { useState } from 'react';
import type { StyleProp } from 'react-native';
import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';

import type { Level } from '@/engine';
import { photoForLevel } from '@/photos';
import { ASSETS } from '@/theme';

/**
 * The hidden picture for a level: a Pexels photo, or the level's pixel-art
 * picture if the photo fails to load.
 */
export function LevelPhoto({
  level,
  style,
  contentFit = 'cover',
}: {
  level: Level;
  style?: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <Image
      source={failed ? ASSETS.picture[level.picture] : photoForLevel(level.id).file}
      style={style}
      contentFit={failed ? 'fill' : contentFit}
      transition={0}
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  );
}
