import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useSharedValue, withTiming } from 'react-native-reanimated';

const TICK_MS = 100;

/**
 * Level countdown. Only runs while `running` is true (the screen turns it off
 * for pause, background, modals, intro and game over). Freeze time is spent
 * before real time. Re-renders the caller once per displayed second.
 * `onTimeUp` fires once each time the clock reaches 0 (set() re-arms it).
 */
export function useGameTimer({ total, running, onTimeUp }: { total: number; running: boolean; onTimeUp: () => void }) {
  const time = useRef(total);
  const freeze = useRef(0);
  const firedUp = useRef(false);
  const [seconds, setSeconds] = useState(Math.ceil(total));
  const [freezeSeconds, setFreezeSeconds] = useState(0);
  const progress = useSharedValue(1);

  const publish = useCallback(
    (duration: number) => {
      progress.set(withTiming(total > 0 ? time.current / total : 0, { duration }));
      setSeconds(Math.ceil(time.current));
      setFreezeSeconds(Math.ceil(freeze.current));
    },
    [progress, total],
  );

  const tick = useEffectEvent((dt: number) => {
    if (!running || firedUp.current) return;
    if (freeze.current > 0) {
      const used = Math.min(freeze.current, dt);
      freeze.current -= used;
      dt -= used;
    }
    if (dt > 0 && time.current > 0) time.current = Math.max(0, time.current - dt);
    publish(TICK_MS);
    if (time.current <= 0) {
      firedUp.current = true;
      onTimeUp();
    }
  });

  useEffect(() => {
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      // Cap dt so a stalled JS thread can't eat seconds in one jump.
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      tick(dt);
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  /** Stable across renders, safe to use in callback deps. */
  const controls = useMemo(
    () => ({
      /** Current time left (seconds, fractional). */
      get: () => time.current,
      /** Set time left (continue, undo, restart). Re-arms onTimeUp. */
      set: (s: number) => {
        time.current = Math.max(0, s);
        if (time.current > 0) firedUp.current = false;
        publish(250);
      },
      freezeFor: (s: number) => {
        freeze.current += s;
        publish(250);
      },
      clearFreeze: () => {
        freeze.current = 0;
        publish(250);
      },
    }),
    [publish],
  );

  return { seconds, freezeSeconds, progress, controls };
}
