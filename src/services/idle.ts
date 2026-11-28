type IdleFn = (cb: () => void, opts?: { timeout?: number }) => number;
const ric: IdleFn | undefined = (globalThis as { requestIdleCallback?: IdleFn }).requestIdleCallback;

/** Resolves when the JS thread is idle (requestIdleCallback; setTimeout fallback), capped by `timeout`. */
export function nextIdle(timeout = 500): Promise<void> {
  return new Promise((resolve) => {
    if (ric) ric(() => resolve(), { timeout });
    else setTimeout(resolve, 16);
  });
}

/** Wait `quietMs`, then for an idle moment: "idle for about quietMs". */
export async function whenIdle(quietMs: number): Promise<void> {
  await new Promise((r) => setTimeout(r, quietMs));
  await nextIdle(1000);
}

/** Two animation frames: the UI thread has drawn at least one frame since now. */
export function afterFrames(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

/**
 * Resolves once the JS thread answers timers promptly: a 0 ms timeout fires
 * within `maxLagMs`, `times` in a row (capped by `giveUpMs`).
 */
export async function whenResponsive(maxLagMs = 32, times = 2, giveUpMs = 3000): Promise<void> {
  const start = performance.now();
  let ok = 0;
  while (ok < times && performance.now() - start < giveUpMs) {
    const t = performance.now();
    await new Promise((r) => setTimeout(r, 0));
    ok = performance.now() - t <= maxLagMs ? ok + 1 : 0;
  }
}
