import type { BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import { CatchSpring, catchImpulse, catchCompression } from './catcher.ts';
import { createRailFold } from './railFold.ts';

it('uses airborne, not snapped, samples for mirrored catcher motion', () => {
  const flight = {
    discId: 4,
    startTick: 50,
    ys: new Float32Array([200, 204, 350]),
    xs: new Float32Array(3),
    faces: new Uint8Array(3),
  };
  const down = catchImpulse(flight, 52);
  expect(down).toBeCloseTo(catchImpulse({ ...flight, ys: new Float32Array([200, 196, 2]) }, 52));
  expect(down).toBeGreaterThan(
    catchImpulse({ ...flight, ys: new Float32Array([200, 201, 350]) }, 52),
  );
  expect(catchImpulse(flight, 50)).toBe(1);
  expect(catchImpulse(undefined, 52)).toBe(1);
});

it('settles independently of frame rate and limits stacked arrivals', () => {
  const a = new CatchSpring(),
    b = new CatchSpring();
  a.impact(1);
  b.impact(1);
  for (let i = 0; i < 6; i++) a.advance(1 / 120, false);
  expect(a.depth).toBeCloseTo(b.advance(0.05, false), 8);
  expect(a.depth).toBeGreaterThan(0);
  for (let i = 0; i < 600; i++) {
    if (i < 120) a.impact(1.4);
    expect(Math.abs(a.advance(1 / 120, false))).toBeLessThanOrEqual(0.15);
  }
  expect(a.depth).toBe(0);
  expect(a.speed).toBe(0);
  expect(b.advance(0.01, true)).toBe(0);
  expect(b.speed).toBe(0);
});

it('folds each rail at its recorded height, restores the inlay and leaves idle buffers alone', () => {
  const left = createRailFold(8, -1),
    right = createRailFold(8, 1);
  for (const [rail, y] of [
    [left, 1.5],
    [right, -2],
  ] as const) {
    const pos = rail.geometry.getAttribute('position') as BufferAttribute;
    const xyz = pos.array.slice();
    rail.open(y, rail === left);
    rail.update(0.08, false);
    let peak = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) > pos.getZ(peak)) peak = i;
      if (Math.abs(pos.getY(i) - y) > 0.54) expect(pos.getZ(i)).toBe(0);
    }
    expect(pos.getZ(peak)).toBeGreaterThan(0.04);
    expect(Math.abs(pos.getY(peak) - y)).toBeLessThan(0.12);
    rail.clear();
    expect(pos.array).toEqual(xyz);
    rail.open(y, false);
    rail.update(0.04, true);
    expect(pos.array).toEqual(xyz);
    const version = pos.version;
    rail.update(0.02, false);
    expect(pos.version).toBe(version);
  }
});

it('compresses the arch against its fixed sill with bounded rebound on either row', () => {
  for (const height of [0.4, 0.7, 0.95]) {
    expect(catchCompression(0, height)).toBe(0);
    expect(catchCompression(0.075, height) * height).toBeCloseTo(0.075);
    expect(catchCompression(0.15, height)).toBeLessThanOrEqual(0.24);
    expect(catchCompression(-0.15, height)).toBeGreaterThanOrEqual(-0.055);
  }
});
