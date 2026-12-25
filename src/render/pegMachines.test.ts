import * as THREE from 'three';
import { expect, it } from 'vitest';
import { PARTS, type PartId } from '../core/index.ts';
import { HEAD_BORDER, PEG_HEADS, PEG_JOB, headOutline, type PegJob } from './pegFinish.ts';
import { MOVES } from './pegSculpts.ts';
import { buildMachine, headGeometry, machinePose, splitFace } from './pegMachines.ts';

const PART_IDS = Object.keys(PARTS) as PartId[];
const JOBS = Object.keys(PEG_HEADS) as PegJob[];

it('rounds every head into one closed outline, larger with its border', () => {
  const area = (points: [number, number][]) =>
    points.reduce((sum, [x, y], i) => {
      const [u, v] = points[(i + 1) % points.length]!;
      return sum + (x * v - u * y) / 2;
    }, 0);
  for (const job of JOBS) {
    expect(area(headOutline(job))).toBeGreaterThan(0);
    expect(area(headOutline(job, HEAD_BORDER))).toBeGreaterThan(area(headOutline(job)));
  }
});

it('gives every job to some part and stands every machine inside its head', () => {
  expect(new Set(Object.values(PEG_JOB))).toEqual(new Set(JOBS));
  for (const id of PART_IDS) {
    const { geometry, at, lean } = buildMachine(id, 1);
    const solid = geometry.clone().applyQuaternion(lean).translate(at.x, at.y, at.z);
    const outline = headOutline(PEG_JOB[id]);
    const place = solid.getAttribute('position');
    let outside = 0;
    for (let i = 0; i < place.count; i++) {
      const x = place.getX(i);
      const y = place.getY(i);
      // Inside a convex outline that runs counter-clockwise, every edge has the point on its left.
      const inside = outline.every(([ax, ay], k) => {
        const [bx, by] = outline[(k + 1) % outline.length]!;
        return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -1e-6;
      });
      if (!inside) outside++;
    }
    expect([id, outside]).toEqual([id, 0]);
    solid.computeBoundingBox();
    expect(solid.boundingBox!.min.z).toBeGreaterThanOrEqual(0);
  }
});

it('splits a face down the middle without changing its outline', () => {
  const widest = (geometry: THREE.BufferGeometry) => {
    const at = geometry.getAttribute('position');
    let r = 0;
    for (let i = 0; i < at.count; i++) r = Math.max(r, Math.hypot(at.getX(i), at.getY(i)));
    return r;
  };
  for (const job of ['score', 'move'] as const) {
    const { face } = headGeometry(job, 1);
    const split = splitFace(face, 0x0000ff, 0xff0000);
    expect(widest(split)).toBeCloseTo(widest(face));
    const at = split.getAttribute('position');
    const tone = split.getAttribute('color');
    for (let i = 0; i < at.count; i++) {
      if (at.getX(i) < 0) expect(tone.getZ(i)).toBe(1);
      if (at.getX(i) > 0) expect(tone.getX(i)).toBe(1);
    }
  }
  // The round face clears a bore the diamond's corners would cross.
  expect(widest(headGeometry('score', 1).face)).toBeLessThan(0.9);
  expect(widest(headGeometry('move', 1).face)).toBeGreaterThan(1);
});

it('starts and ends every stroke at rest, and holds a caught spring down', () => {
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const rest = new THREE.Quaternion();
  for (const id of PART_IDS) {
    machinePose(id, 1, 1.6, false, turn, size);
    expect(turn.angleTo(rest)).toBeCloseTo(0);
    expect(size.toArray()).toEqual([1, 1, 1]);
    // A part turn that lands on the same figure.
    if (MOVES[id] === 'burst' || MOVES[id] === 'third') continue;
    machinePose(id, 0.9999, 1.6, false, turn, size);
    expect(turn.angleTo(rest)).toBeLessThan(0.01);
    expect(size.distanceTo(new THREE.Vector3(1, 1, 1))).toBeLessThan(0.01);
  }
  machinePose('springCup', 1, 1, true, turn, size);
  expect(size.y).toBeLessThan(0.7);
});
