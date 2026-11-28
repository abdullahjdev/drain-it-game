import type { Level } from '@/engine';
import { GameScreen } from './GameScreen';

/** Native: render the game directly. (Web loads Skia first, see GameHost.web.tsx.) */
export function GameHost({ level }: { level: Level }) {
  return <GameScreen level={level} />;
}
