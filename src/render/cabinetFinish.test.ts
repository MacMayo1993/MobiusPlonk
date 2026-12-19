import { expect, it } from 'vitest';
import { ROUNDS } from '../core/index.ts';
import { cabinetFinish, finishPalette, createCapSettings } from './cabinetFinish.ts';

it('changes the cabinet only at each new finish and saves the eclipse for the last round', () => {
  expect(ROUNDS.map((_, i) => cabinetFinish(i + 1))).toEqual([
    'brass',
    'brass',
    'brass',
    'copper',
    'copper',
    'copper',
    'lapis',
    'lapis',
    'lapis',
    'eclipse',
  ]);
});

it('keeps the Endless hardware through repeated paintings and restores the original on restart', () => {
  const first = finishPalette(1);
  const endless = finishPalette(ROUNDS.length + 1);
  expect(cabinetFinish(ROUNDS.length + 1)).toBe('endless');
  expect(finishPalette(ROUNDS.length * 3)).toBe(endless);
  expect(endless.metal).not.toBe(first.metal);
  expect(finishPalette(1)).toBe(first);
});

it('seats the new hardware symmetrically at each stage and resets on a fresh cabinet', () => {
  const { mesh, apply } = createCapSettings(8, 6, 0.306);
  apply(1, 1);
  expect(mesh.count).toBe(6);
  const version = mesh.instanceMatrix.version;
  apply(1, 1);
  expect(mesh.instanceMatrix.version).toBe(version);
  apply(1, 2);
  expect(mesh.count).toBe(8);
  apply(ROUNDS.length, 3);
  expect(mesh.count).toBe(46);
  const sockets = new Set<string>();
  for (let i = 0; i < mesh.count; i++) {
    const m = mesh.instanceMatrix.array;
    sockets.add(m[i * 16 + 12] + ',' + m[i * 16 + 13]);
  }
  expect(sockets.size).toBe(mesh.count);
  for (const key of sockets) {
    const [x, y] = key.split(',').map(Number);
    expect(sockets.has(-x! + ',' + -y!)).toBe(true);
  }
  apply(ROUNDS.length + 5, 3);
  expect(mesh.count).toBe(26);
  apply(ROUNDS.length + 6, 1);
  expect(mesh.count).toBe(6);
  expect(new Set([11, 16, 21].map(finishPalette)).size).toBe(3);
  apply(1, 1);
  expect(mesh.count).toBe(6);
});
