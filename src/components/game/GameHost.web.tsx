import type { ComponentType } from 'react';
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import type { Level } from '@/engine';

/**
 * Web only (smoke tests): the board is drawn with Skia, whose API must exist
 * before GameScreen's modules load, so load CanvasKit first and import the
 * screen afterwards. Needs public/canvaskit.wasm (`npx setup-skia-web public`).
 */
export function GameHost({ level }: { level: Level }) {
  return (
    <WithSkiaWeb<{ level: Level }>
      opts={{ locateFile: () => '/canvaskit.wasm' }}
      getComponent={async () => {
        const m = await import('./GameScreen');
        return { default: m.GameScreen as ComponentType<{ level: Level }> };
      }}
      componentProps={{ level }}
    />
  );
}
