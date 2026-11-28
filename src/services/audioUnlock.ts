import { Platform } from 'react-native';

/**
 * Browsers refuse to play audio before the first user interaction
 * (NotAllowedError). On native this is always unlocked; on web it unlocks at
 * the first pointer/key event, and queued callbacks (e.g. starting music) run then.
 */
let unlocked = Platform.OS !== 'web';
const waiting: (() => void)[] = [];

if (!unlocked && typeof window !== 'undefined') {
  const unlock = () => {
    unlocked = true;
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    waiting.splice(0).forEach((cb) => cb());
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

export function audioUnlocked(): boolean {
  return unlocked;
}

/** Runs `cb` now if audio may play, otherwise right after the first interaction. */
export function whenAudioUnlocked(cb: () => void) {
  if (unlocked) cb();
  else waiting.push(cb);
}
