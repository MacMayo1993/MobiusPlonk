/**
 * Seeded randomness for gameplay.
 *
 * Every gameplay draw comes from a stream derived from the Contract seed and a path such as
 * ('drop', round, dropIndex). Deriving by path instead of drawing from one shared generator
 * keeps streams independent: rerolling the shop never changes how the next drop falls.
 *
 * Changing anything in this file changes every seeded outcome. The golden values in
 * rng.test.ts exist to make that a deliberate decision.
 */

export interface Rng {
  /** Next unsigned 32-bit integer. */
  nextU32(): number;
  /** Next float in [0, 1). */
  next(): number;
  /** Next integer in [0, n). */
  int(n: number): number;
  /** Next float in [min, max). */
  range(min: number, max: number): number;
  /** A uniformly chosen element. Throws on an empty array. */
  pick<T>(items: readonly T[]): T;
  /** A shuffled copy (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[];
}

const U32 = 4294967296;

/** murmur3 finaliser: spreads the bits of a 32-bit integer. */
function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function mixWord(h: number, word: number): number {
  return fmix32(Math.imul(h ^ (word >>> 0), 0x9e3779b1) >>> 0);
}

/**
 * Derive a 32-bit seed from a root seed and a path of labels and integers.
 * `deriveSeed(contractSeed, 'drop', 3, 2)` names round 3, drop 2.
 */
export function deriveSeed(root: number, ...path: readonly (string | number)[]): number {
  let h = fmix32(root >>> 0);
  for (const part of path) {
    if (typeof part === 'number') {
      if (!Number.isInteger(part)) throw new Error(`deriveSeed: non-integer path part ${part}`);
      h = mixWord(mixWord(h, 0x6e756d), part); // tag numbers so 'a',1 differs from 'a1'
    } else {
      h = mixWord(h, 0x737472);
      for (let i = 0; i < part.length; i++) h = mixWord(h, part.charCodeAt(i));
      h = mixWord(h, part.length);
    }
  }
  return h;
}

/** sfc32 generator seeded through splitmix32. Small, fast, and uses only integer operations. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const splitmix = (): number => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  let a = splitmix();
  let b = splitmix();
  let c = splitmix();
  let d = splitmix();

  const nextU32 = (): number => {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  };
  // Warm up so nearby seeds diverge immediately.
  for (let i = 0; i < 12; i++) nextU32();

  const next = (): number => nextU32() / U32;

  return {
    nextU32,
    next,
    int(n) {
      if (!Number.isInteger(n) || n <= 0) throw new Error(`Rng.int: bad bound ${n}`);
      return Math.floor(next() * n);
    },
    range(min, max) {
      return min + next() * (max - min);
    },
    pick(items) {
      if (items.length === 0) throw new Error('Rng.pick: empty array');
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
    shuffle(items) {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = out[i] as (typeof out)[number];
        out[i] = out[j] as (typeof out)[number];
        out[j] = tmp;
      }
      return out;
    },
  };
}
