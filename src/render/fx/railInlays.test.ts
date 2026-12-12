import { Color, Matrix4 } from 'three';
import { expect, it } from 'vitest';
import { auditAim, auditRun } from '../../../tools/scoring/fixtures.ts';
import { PHYSICS, STARTER_CABINET, step } from '../../core/index.ts';
import { createPlayback, railRebounds, type RailTouch } from '../playback.ts';
import { createRailInlays } from './railInlays.ts';

it('places a single blue bar and twin red bars at independent rail heights, then clears them', () => {
  const inlays = createRailInlays(2, 0.32, { flashes: true, reducedMotion: true, popups: true });
  inlays.mark('right', 1, 0);
  inlays.mark('left', -1, 1);
  inlays.update(0.05);
  const { mesh } = inlays;
  expect(mesh.count).toBe(3);
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBe(2);
  expect(matrix.elements[13]).toBe(1);
  mesh.getMatrixAt(1, matrix);
  expect(matrix.elements[12]).toBe(-2);
  expect(matrix.elements[13]).toBeCloseTo(-1.105);
  mesh.getMatrixAt(2, matrix);
  expect(matrix.elements[13]).toBeCloseTo(-0.895);
  const start = new Color();
  mesh.getColorAt(0, start);
  inlays.update(0.2);
  const later = new Color();
  mesh.getColorAt(0, later);
  expect(later).toEqual(start);
  inlays.update(0.2);
  expect(mesh.count).toBe(0);
  inlays.mark('left', 1, 0);
  inlays.update(0);
  expect(mesh.count).toBe(1);
  inlays.clear();
  expect(mesh.count).toBe(0);
});

it('lights the actual same-face rebound, not the last flip, and skips unseen rebounds', () => {
  const run = auditRun(3, 'mint');
  const drop = step(run, { type: 'launch', at: auditAim(run) }).drop!;
  const touches = railRebounds(drop, STARTER_CABINET);
  const crossings = drop.ledger.filter((event) => event.kind === 'cross');
  expect(touches).toHaveLength(1);
  const rebound = touches[0]!;
  expect(rebound.tick).toBe(525);
  expect(rebound.side).toBe('right');
  expect(rebound.tick).toBeGreaterThan(crossings.at(-1)!.tick);
  expect(rebound.face).toBe(crossings.at(-1)!.face);
  const playback = createPlayback({ sync() {} }, STARTER_CABINET);
  const seen: RailTouch[] = [];
  const handlers = {
    onEvent() {},
    onFinish() {},
    onRebound(touch: RailTouch) {
      seen.push(touch);
    },
  };
  playback.start(drop, handlers);
  playback.update((rebound.tick - 1) / PHYSICS.tickHz);
  expect(seen).toHaveLength(0);
  playback.update(2 / PHYSICS.tickHz);
  expect(seen).toEqual([rebound]);
  playback.skip();
  playback.start(drop, handlers);
  playback.skip();
  expect(seen).toEqual([rebound]);
});
