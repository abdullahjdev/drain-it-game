import { useCallback, useRef } from 'react';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useDevSettings } from '@/config/devFlags';

/**
 * Dev-only probe (off by default: dev sheet → "Log pour perf"): measures UI-thread frame gaps during a pour and
 * logs one line per pour ("[perf] pour 8 drops: 71 frames, 3 dropped, worst 41 ms").
 * A frame counts as dropped for every whole 16.7 ms beyond the expected one.
 * `mark(name, parts)` records JS-side sub-step timings (performance.now) with
 * their time since the tap, printed on the same line as "marks:", so they can
 * be matched against the long UI frames. Disabled in production bundles.
 */
export function usePourPerf() {
  const frames = useSharedValue(0);
  const dropped = useSharedValue(0);
  const worst = useSharedValue(0);
  const worstAt = useSharedValue(0);
  const elapsed = useSharedValue(0);
  const longFrames = useSharedValue<string>('');
  const t0 = useRef(0);
  const marks = useRef<string[]>([]);

  const probe = useFrameCallback((info) => {
    const dt = info.timeSincePreviousFrame;
    if (dt == null) return;
    frames.value += 1;
    elapsed.value += dt;
    if (dt > worst.value) {
      worst.value = dt;
      worstAt.value = elapsed.value;
    }
    if (dt > 16.7 * 1.5) {
      dropped.value += Math.round(dt / 16.7) - 1;
      longFrames.value += ` ${Math.round(dt)}@${Math.round(elapsed.value)}`;
    }
  }, false);

  const on = useRef(false);
  const start = useCallback(() => {
    on.current = __DEV__ && useDevSettings.getState().perfLog;
    if (!on.current) return;
    frames.set(0);
    dropped.set(0);
    worst.set(0);
    worstAt.set(0);
    elapsed.set(0);
    longFrames.set('');
    t0.current = performance.now();
    marks.current = [];
    probe.setActive(true);
  }, [dropped, elapsed, frames, longFrames, probe, worst, worstAt]);

  const stop = useCallback(
    (label: string) => {
      if (!on.current) return;
      on.current = false;
      probe.setActive(false);
      console.log(
        `[perf] ${label}: ${frames.get()} frames, ${dropped.get()} dropped, worst ${Math.round(worst.get())} ms at +${Math.round(worstAt.get())} ms; long frames (ms@t):${longFrames.get() || ' none'}` +
          (marks.current.length ? `; marks: ${marks.current.join(' | ')}` : ''),
      );
    },
    [dropped, frames, longFrames, probe, worst, worstAt],
  );

  /** Record a sub-step: `parts` are JS durations in ms, e.g. { sounds: 0.4, coins: 2.1 }. */
  const mark = useCallback((name: string, parts: Record<string, number> = {}) => {
    if (!on.current) return;
    const at = Math.round(performance.now() - t0.current);
    const detail = Object.entries(parts)
      .map(([k, v]) => `${k} ${v.toFixed(1)}`)
      .join(', ');
    marks.current.push(`${name}@${at}${detail ? ` (${detail} ms)` : ''}`);
  }, []);

  return { start, stop, mark };
}
