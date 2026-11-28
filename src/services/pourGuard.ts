/**
 * PERF rule: while a pour animates, nothing may call into expo-audio or
 * expo-haptics (each call runs on the iOS main thread and hitches the frame).
 * A pour's sound is one pre-rendered file started at tap time; its haptics are
 * one light impact at tap and one impact at the first bucket completion.
 *
 * GameScreen opens the window right after the tap-time calls and closes it
 * when the pour ends. In dev, sound/haptics/music warn on any other call made
 * inside the window. Production pays one boolean check.
 */
let pouring = false;

export function setPouring(value: boolean) {
  pouring = value;
}

export function isPouring() {
  return pouring;
}

/** Call from a native wrapper; `allowed` marks the pour's own sanctioned calls. */
export function checkNativeCall(what: string, allowed = false) {
  if (__DEV__ && pouring && !allowed) {
    console.warn(`[perf] native call during a pour: ${what}. Pre-render it into the pour sound or move it out of the pour.`);
  }
}
