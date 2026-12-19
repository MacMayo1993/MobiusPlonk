export type Quality = 'full' | 'balanced' | 'light';

/** The pixel-ratio ceiling at each level. Phones are bound by fill rate: the main pass, the
 * glass's transmission render and the output pass all scale with its square. */
export function pixelCap(level: Quality): number {
  return level === 'light' ? 1.5 : 2;
}

/** Count slow frames in one-second windows. A single upload, launch or GC hitch
 * cannot trigger a downgrade. Recovery takes longer and backs off after retries. */
export function adaptiveQuality() {
  let level: Quality = 'full';
  let last = NaN;
  let elapsed = 0;
  let frames = 0;
  let slow = 0;
  let bad = 0;
  let good = 0;
  let recovery = 8;
  let settle = 0;

  const reset = () => {
    last = NaN;
    elapsed = frames = slow = bad = good = 0;
  };
  return {
    reset,
    sample(time: number): Quality {
      const dt = time - last;
      last = time;
      if (!(dt > 0) || time < settle) return level;
      elapsed += Math.min(100, dt);
      frames++;
      if (dt > 22) slow++;
      if (elapsed < 1000) return level;
      bad = slow / frames >= 0.25 ? bad + 1 : 0;
      good = slow / frames <= 0.05 && elapsed / frames < 18 ? good + 1 : 0;
      elapsed = frames = slow = 0;
      if (bad >= 2 && level !== 'light') {
        level = level === 'full' ? 'balanced' : 'light';
      } else if (good >= recovery && level !== 'full') {
        level = level === 'light' ? 'balanced' : 'full';
        recovery = Math.min(32, recovery * 2);
      } else return level;
      bad = good = 0;
      settle = time + 1000;
      return level;
    },
  };
}
