/**
 * Durable key-value text storage. Browser storage can be missing or throw (private windows,
 * blocked site data, quota), so every call is guarded and the game runs without it.
 */

// The game's first name. Kept after the rename to PLONK so saves made before it still load.
const PREFIX = 'mobius-plonk/';

export function readText(key: string): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writeText(key: string, text: string): boolean {
  try {
    window.localStorage.setItem(PREFIX + key, text);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing stored, nothing to remove.
  }
}

/** Parse stored JSON and merge it over defaults, keeping only known keys of the same type. */
export function readJson<T extends object>(key: string, defaults: T): T {
  const text = readText(key);
  if (!text) return { ...defaults };
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) return { ...defaults };
    const merged: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
    for (const [name, fallback] of Object.entries(defaults)) {
      const value = (parsed as Record<string, unknown>)[name];
      if (typeof value === typeof fallback) merged[name] = value;
    }
    return merged as T;
  } catch {
    return { ...defaults };
  }
}
