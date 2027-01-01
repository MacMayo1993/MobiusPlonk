import { describe, expect, it } from 'vitest';
import {
  advanceSpring,
  bendPose,
  createChipMotion,
  cutPath,
  ringing,
  stepMotion,
  type ChipMotion,
} from './chipMotion.ts';

const FRAME = 1 / 60;
/** Move at a steady velocity (radii a second) for some frames. */
const travel = (m: ChipMotion, vx: number, vy: number, frames = 1, dt = FRAME, still = false) => {
  for (let i = 0; i < frames; i++) stepMotion(m, dt, dt, vx * dt, vy * dt, 0, 0, still);
};
/** Length along a direction of the stretched unit disc's image of that direction. */
const along = (m: ChipMotion, x: number, y: number) =>
  x * (m.xx * x + m.xy * y) + y * (m.xy * x + m.yy * y);

describe('a PLONK in flight', () => {
  it('advances its springs the same way at any frame rate', () => {
    const slow = { at: 0.15, rate: 0 };
    const fast = { at: 0.15, rate: 0 };
    advanceSpring(slow, 1 / 30, 46, 0.3);
    for (let i = 0; i < 4; i++) advanceSpring(fast, 1 / 120, 46, 0.3);
    expect(fast.at).toBeCloseTo(slow.at, 10);
    expect(fast.rate).toBeCloseTo(slow.rate, 8);
  });

  it('flattens against what it hits, leans into it, then rings back to round', () => {
    const m = createChipMotion();
    travel(m, 0, -18, 3);
    expect(m.give.at).toBe(0);
    // Off a peg straight below.
    travel(m, 0, 9);
    expect(along(m, 0, 1)).toBeLessThan(0.93);
    expect(along(m, 1, 0)).toBeGreaterThan(1.03);
    expect(m.shiftY).toBeLessThan(0);
    let longest = 0;
    for (let i = 0; i < 12; i++) {
      travel(m, 0, 9);
      longest = Math.max(longest, along(m, 0, 1));
    }
    expect(longest).toBeGreaterThan(1.02);
    travel(m, 0, 9, 40);
    expect(ringing(m)).toBe(false);
    expect([m.xx, m.xy, m.yy, m.shiftX, m.shiftY]).toEqual([1, 0, 1, 0, 0]);
  });

  it('does not take gravity, a held picture or a seam crossing for a hit', () => {
    const m = createChipMotion();
    // 90 radii a second squared, a brisk fall on this board.
    for (let i = 0; i < 12; i++) travel(m, 0, -1.5 * i);
    expect(m.give.at).toBe(0);
    travel(m, 0, 0, 3);
    travel(m, 0, -18);
    expect(m.give.at).toBe(0);
    cutPath(m);
    travel(m, 0, 18);
    expect(m.give.at).toBe(0);
  });

  it('takes its spin from the hit and carries it through the air', () => {
    const m = createChipMotion();
    travel(m, 8, -10, 2);
    // A floor below: rolling to the right turns it clockwise.
    travel(m, 8, 10);
    const spun = m.spin;
    expect(spun).toBeLessThan(-4);
    travel(m, 8, 10, 6);
    expect(m.spin).toBeLessThan(-4);
    // A peg on its right turns a falling PLONK the other way from one on its left.
    const right = createChipMotion();
    const left = createChipMotion();
    travel(right, 8, -12, 2);
    travel(right, -8, -12);
    travel(left, -8, -12, 2);
    travel(left, 8, -12);
    expect(Math.sign(right.spin)).toBe(-Math.sign(left.spin));
    expect(right.spin).toBeCloseTo(-left.spin, 10);
  });

  it('turns over in a quarter of a second, a little past flat, and hops as it goes', () => {
    const m = createChipMotion();
    let most = 0;
    let widest = 0;
    let flatAt = Infinity;
    for (let i = 1; i <= 40; i++) {
      stepMotion(m, FRAME, FRAME, 0, 0, Math.PI, 0, false);
      most = Math.max(most, m.turn.at);
      widest = Math.max(widest, m.yy);
      if (m.turn.at >= Math.PI) flatAt = Math.min(flatAt, i * FRAME);
    }
    expect(flatAt).toBeLessThan(0.25);
    expect(most).toBeGreaterThan(Math.PI + 0.05);
    expect(most).toBeLessThan(Math.PI + 0.3);
    expect(widest).toBeGreaterThan(1.1);
    expect(m.turn.at).toBe(Math.PI);
    expect(m.yy).toBe(1);
  });

  it('stays round under Reduced motion, and shows a new face at once', () => {
    const m = createChipMotion();
    travel(m, 0, -40, 2, FRAME, true);
    travel(m, 0, 40, 1, FRAME, true);
    expect(ringing(m)).toBe(false);
    stepMotion(m, FRAME, FRAME, 0, 0, Math.PI, 0.5, true);
    expect([m.turn.at, m.lean, m.xx]).toEqual([Math.PI, 0, 1]);
  });

  it('leaves the pose of a round PLONK exactly as it was', () => {
    const pose = [1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0, 10, 11, 12, 1];
    const bent = [...pose];
    bendPose(bent, createChipMotion(), 0.3);
    expect(bent).toEqual(pose);
  });
});

describe('a PLONK at another playback speed', () => {
  /** One frame at `pace` times the drop's own speed. */
  const step = (m: ChipMotion, pace: number, vy: number, dt = FRAME) =>
    stepMotion(m, dt, dt * pace, 0, vy * dt * pace, 0, 0, false);
  const PACES = [0.36, 1, 2, 4];

  it('gives as much to the same hit at every speed', () => {
    for (const change of [6, 10, 16]) {
      const bends = PACES.map((pace) => {
        const m = createChipMotion();
        step(m, pace, -change / 2);
        step(m, pace, change / 2);
        return m.give.at > 0 && m.yy;
      });
      for (const bend of bends) expect(bend).toBeCloseTo(bends[1] as number, 10);
    }
  });

  it('never takes falling for a hit, even at 4x on a slow phone', () => {
    for (const pace of PACES)
      for (const dt of [1 / 60, 1 / 30]) {
        const m = createChipMotion();
        for (let t = 0; t < 0.4; t += dt * pace) {
          step(m, pace, -35 * t, dt);
          expect(m.give.at).toBe(0);
        }
      }
  });

  it('never takes falling for a hit when an event cuts a frame short', () => {
    for (const dt of [1 / 60, 1 / 30, 0.1])
      for (const pace of [1, 2, 4])
        for (let cut = 0.01; cut < 1; cut += 0.07) {
          const m = createChipMotion();
          let t = 0;
          for (const share of [1, cut, 1, 0, 1]) {
            const played = dt * pace * share;
            stepMotion(m, dt, played, 0, -35 * (t + played / 2) * played, 0, 0, false);
            t += played;
            expect(Math.abs(m.give.at)).toBe(0);
          }
        }
  });

  it('does not take a change of speed for a hit', () => {
    const m = createChipMotion();
    for (const pace of [1, 4, 0.03, 0, 1, 2]) step(m, pace, -12);
    expect(m.give.at).toBe(0);
  });

  it('turns over sooner at 2x, and no sooner than that at 4x', () => {
    const frames = (pace: number) => {
      const m = createChipMotion();
      let n = 0;
      while (m.turn.at < Math.PI * 0.9 && n < 100) {
        stepMotion(m, FRAME, FRAME * pace, 0, 0, Math.PI, 0, false);
        n++;
      }
      return n;
    };
    expect(frames(2)).toBeLessThan(frames(1));
    expect(frames(4)).toBe(frames(2));
  });
});
