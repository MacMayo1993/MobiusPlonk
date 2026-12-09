/**
 * Durable key-value text storage. Browser storage can be missing or throw (private windows,
 * blocked site data, quota), so every call is guarded and the game runs without it.
 */

// The game's first name. Kept after the rename to PLONK so saves made before it still load.
const PREFIX = 'mobius-plonk/';

const PAIR = PREFIX + 'contract-start/v1';
type SaveKey = 'mint/v1' | 'run/v1';
type SavePair = Record<SaveKey, string> & { id: string };

let lastPairText: string | null = null;
let lastPair: SavePair | null = null;
function activePair(key: string): SavePair | null {
  if (key !== 'mint/v1' && key !== 'run/v1') return null;
  const raw = window.localStorage.getItem(PAIR);
  if (raw !== lastPairText) {
    lastPair = raw === null ? null : JSON.parse(raw);
    lastPairText = raw;
  }
  return lastPair;
}

/** Opaque 128-bit key for save generations and backups, including on LAN HTTP. */
export function newSaveId(): string {
  const words = crypto.getRandomValues(new Uint32Array(4));
  return Array.from(words, (word) => word.toString(16).padStart(8, '0')).join('');
}

function slot(key: string, pair: SavePair | null): string {
  return pair ? PREFIX + pair.id + '/' + key : PREFIX + key;
}

export function readText(key: string): string | null {
  try {
    const pair = activePair(key);
    return window.localStorage.getItem(slot(key, pair)) ?? pair?.[key as SaveKey] ?? null;
  } catch {
    return null;
  }
}

export function writeText(key: string, text: string): boolean {
  try {
    window.localStorage.setItem(slot(key, activePair(key)), text);
    return true;
  } catch {
    return false;
  }
}

/** An invention transfer publishes its Mint and Contract snapshots in one localStorage write.
 * Later Mint and run writes occupy independent slots for that generation. */
export function writeMintAndRun(
  mint: string,
  run: string,
  expectedMint: string | null,
  expectedRun: string | null,
): boolean {
  try {
    const previous = activePair('mint/v1');
    if (readText('mint/v1') !== expectedMint || readText('run/v1') !== expectedRun) return false;
    const pair: SavePair = { id: newSaveId(), 'mint/v1': mint, 'run/v1': run };
    window.localStorage.setItem(PAIR, JSON.stringify(pair));
    // Once published the old slots are unreachable. Cleanup failure cannot undo the start.
    try {
      for (const key of ['mint/v1', 'run/v1']) window.localStorage.removeItem(slot(key, previous));
    } catch {
      /* Storage may have become unavailable. */
    }
    return true;
  } catch {
    return false;
  }
}

let seenGuide = false;
export function tutorialSeen(): boolean {
  try {
    return seenGuide || window.localStorage.getItem('plonk.tutorialSeen') === '1';
  } catch {
    return seenGuide;
  }
}

export function markTutorialSeen(): void {
  seenGuide = true;
  try {
    window.localStorage.setItem('plonk.tutorialSeen', '1');
  } catch {
    /* Session flag remains available. */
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
