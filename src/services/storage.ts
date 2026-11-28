import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Typed AsyncStorage wrapper for small standalone values. Player progress
 * lives in the persisted zustand store (src/state/progress.ts) instead.
 * Every key and its value type is declared here, so callers can't typo a key.
 * Reads never throw: a missing or corrupt value returns the fallback.
 */
export type StorageSchema = {
  /** Last app version that ran (for future migrations / "what's new"). */
  lastRunVersion: string;
};

export type StorageKey = keyof StorageSchema;

const PREFIX = 'drainit:';

export async function getItem<K extends StorageKey>(
  key: K,
  fallback: StorageSchema[K],
): Promise<StorageSchema[K]> {
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as StorageSchema[K];
  } catch (e) {
    console.warn(`[storage] get ${key} failed`, e);
    return fallback;
  }
}

export async function setItem<K extends StorageKey>(key: K, value: StorageSchema[K]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn(`[storage] set ${key} failed`, e);
    return false;
  }
}

export async function removeItem(key: StorageKey): Promise<void> {
  try {
    await AsyncStorage.removeItem(PREFIX + key);
  } catch (e) {
    console.warn(`[storage] remove ${key} failed`, e);
  }
}

/** Pending (debounced) writes: name → latest value. */
const pending = new Map<string, string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const WRITE_DEBOUNCE_MS = 1000;

/**
 * Write all debounced values now. Called ~1 s after the last change, when the
 * app goes to the background, and at the end of a level.
 */
export async function flushStorage(): Promise<void> {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  const entries = [...pending.entries()];
  pending.clear();
  await Promise.all(
    entries.map(async ([name, value]) => {
      try {
        await AsyncStorage.setItem(PREFIX + name, value);
      } catch (e) {
        console.warn(`[storage] write ${name} failed`, e);
      }
    }),
  );
}

/**
 * String storage for zustand's persist middleware (see src/state/progress.ts).
 * Same try/catch contract: failures are logged, never thrown.
 * PERF: writes are debounced (a +5 coin update no longer hits AsyncStorage each time).
 */
export const persistStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const unsaved = pending.get(name);
    if (unsaved !== undefined) return unsaved;
    try {
      return await AsyncStorage.getItem(PREFIX + name);
    } catch (e) {
      console.warn(`[storage] read ${name} failed`, e);
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    pending.set(name, value);
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flushStorage(), WRITE_DEBOUNCE_MS);
  },
  removeItem: async (name: string): Promise<void> => {
    pending.delete(name);
    try {
      await AsyncStorage.removeItem(PREFIX + name);
    } catch (e) {
      console.warn(`[storage] remove ${name} failed`, e);
    }
  },
};
