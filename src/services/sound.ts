import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

import { coinsSoundFile, pourSoundFile } from '@/config/pourTimeline';
import { isAdOpen } from './adState';
import { audioUnlocked } from './audioUnlock';
import { afterFrames } from './idle';
import { checkNativeCall } from './pourGuard';
import { mark } from './startup';
import { SFX_SOURCES } from './sfxSources';

/**
 * Sound effects. Files are built by scripts/make-sounds.ts (see CREDITS.md).
 * One call per game/UI event. No sound logic lives in src/engine.
 *
 * PERF: a pour is ONE call at tap time (`sound.pour(drops, completions)`): its
 * file already holds every drop's bloop and the bucket completion (splash +
 * chime + coin clink), timed to the animation (src/config/pourTimeline.ts).
 * Coins flying to the pill are one call too (`sound.coins(count)`).
 */
const SOURCES = SFX_SOURCES;

type FileName = keyof typeof SOURCES;
type Sequence = `pour_${number}_c${number}` | `coins_${number}`;
/** Public event names (sequences have their own methods). */
export type SoundName = Exclude<FileName, Sequence>;

/** Players per file, for sounds that overlap themselves. Default 1. */
const POOL: Partial<Record<FileName, number>> = {
  click: 2,
  timerTick: 2,
};

/** Minimum gap between two plays of the same sound (ms). */
const THROTTLE: Partial<Record<FileName, number>> = { click: 40 };

let enabled = true;
const pools = new Map<FileName, { players: AudioPlayer[]; next: number; volume: number[] }>();
const lastPlayed = new Map<FileName, number>();

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

export function isSoundEnabled() {
  return enabled;
}

let initDone: Promise<void> | null = null;
/**
 * Audio mode only (fast; the loading screen awaits it). Mixes with the user's
 * own audio and respects the iOS silent switch. Safe to call again. Players are
 * created + warmed by warmAllSounds(), also under the loading screen.
 */
export function initSound(): Promise<void> {
  initDone ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch((e) =>
    console.warn('[sound] audio mode failed', e),
  );
  return initDone;
}

/** Create a file's players (sync native calls). Used by warm-up, or on demand if a sound is needed first. */
function ensurePool(name: FileName) {
  const existing = pools.get(name);
  if (existing) return existing;
  const players = Array.from({ length: POOL[name] ?? 1 }, () => {
    // PERF: keep the iOS audio session active (expo-audio otherwise toggles it
    // on every play/finish, which is expensive), and rewind right after each
    // play finishes so playing later is a single cheap call.
    const p = createAudioPlayer(SOURCES[name], { keepAudioSessionActive: true, updateInterval: 1000 });
    p.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) p.seekTo(0).catch(() => {});
    });
    return p;
  });
  const pool = { players, next: 0, volume: players.map(() => 1) };
  pools.set(name, pool);
  return pool;
}

const WARM_PLAY_MS = 120;

/** Files per warm-up batch (create + silent play); two frames are yielded between batches. */
const WARM_BATCH = 8;

/**
 * PERF: the first play() of an AVPlayer spins up its decoder/render pipeline,
 * which can stall the main thread (e.g. at the first bucket completion), and
 * creating ~70 players is heavy too. So ALL of it happens under the loading
 * screen: a few files at a time (create, silent play, pause), yielding frames
 * between batches so the loader keeps animating. `onProgress` gets 0..1.
 * Never after the reveal (doing it after the loader froze home: Sessions 10-11).
 */
let warmed: Promise<void> | null = null;
export function warmAllSounds(onProgress?: (fraction: number) => void): Promise<void> {
  warmed ??= (async () => {
    const names = (Object.keys(SOURCES) as FileName[]).sort((a, b) => warmRank(a) - warmRank(b));
    // Web: players can only play after the first tap, and warming isn't needed there.
    const silentPlay = Platform.OS !== 'web' && enabled;
    for (let i = 0; i < names.length; i += WARM_BATCH) {
      const batch: { p: AudioPlayer; volume: number }[] = [];
      for (const name of names.slice(i, i + WARM_BATCH)) {
        try {
          const pool = pools.get(name) ?? ensurePool(name);
          if (silentPlay) pool.players.forEach((p, j) => batch.push({ p, volume: pool.volume[j] }));
        } catch (e) {
          console.warn(`[sound] preload ${name} failed`, e);
        }
      }
      for (const { p } of batch) {
        try {
          p.volume = 0;
          p.play();
        } catch {
          /* ignore */
        }
      }
      if (batch.length) await new Promise((r) => setTimeout(r, WARM_PLAY_MS));
      for (const { p, volume } of batch) {
        try {
          p.pause();
          p.seekTo(0).catch(() => {});
          p.volume = volume;
        } catch {
          /* ignore */
        }
      }
      onProgress?.(Math.min(1, (i + WARM_BATCH) / names.length));
      await afterFrames();
    }
    mark('sounds created + warmed');
  })();
  return warmed;
}

/** Warm-up order: UI sounds, then the common pour sizes, then the rest. */
function warmRank(name: FileName): number {
  if (['click', 'whoosh', 'ready', 'notExposed', 'noRoom', 'dailyChime'].includes(name)) return 0;
  const m = /^pour_(\d+)_c(\d)$/.exec(name);
  if (m) return Number(m[1]) <= 8 && Number(m[2]) <= 1 ? 1 : 3;
  if (name.startsWith('coins_')) return 2;
  return 2;
}

export type PlayOptions = {
  /** 0..1, default 1. */
  volume?: number;
};

function start(file: FileName, opts: PlayOptions & { allowInPour?: boolean } = {}) {
  // The ad owns the screen (and the audio session) while it's open.
  if (!enabled || !audioUnlocked() || isAdOpen()) return;
  checkNativeCall(`sound ${file}`, opts.allowInPour);
  const now = Date.now();
  const gap = THROTTLE[file];
  if (gap && now - (lastPlayed.get(file) ?? 0) < gap) return;
  lastPlayed.set(file, now);

  // Normally warmed in the background already; if not, create it now (one-off cost).
  let pool;
  try {
    pool = pools.get(file) ?? ensurePool(file);
  } catch (e) {
    console.warn(`[sound] load ${file} failed`, e);
    return;
  }
  const i = pool.next;
  const player = pool.players[i];
  pool.next = (pool.next + 1) % pool.players.length;
  try {
    const volume = opts.volume ?? 1;
    if (pool.volume[i] !== volume) {
      player.volume = volume;
      pool.volume[i] = volume;
    }
    // Normally already rewound when it finished; only seek if it's mid-play (overlap).
    if (player.playing) player.seekTo(0).catch(() => {});
    player.play();
  } catch (e) {
    console.warn(`[sound] play ${file} failed`, e);
  }
}

export const sound = {
  play: (name: SoundName, opts?: PlayOptions) => start(name, opts),
  // (make-sounds renders exactly the files these name.)
  /** The whole pour's audio, started at tap time (before the pour window opens). */
  pour: (drops: number, completions: number) => start(pourSoundFile(drops, completions) as FileName, { allowInPour: true }),
  /** Clinks for `count` coins flying to the coin pill (FxLayer.coinFly). */
  coins: (count: number) => start(coinsSoundFile(count) as FileName),
};
