import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ABSTRACT_TURN, DIES } from '../../art/motif.ts';
import {
  buildPegs,
  pegCapRadius,
  playWidth,
  STARTER_CABINET as cabinet,
  simulateDrop,
  PEG_STAMP_IDS,
  type StampId,
} from '../../core/index.ts';
import { cabinetFrame } from '../coords.ts';
import { createMotifCollars } from './motifCollars.ts';

const pegs = buildPegs(cabinet);
const frame = cabinetFrame(cabinet);
const positions = pegs.map((p) => frame.toWorld(p.x, p.y));
function setup() {
  const collars = createMotifCollars(
    positions,
    frame.len(pegCapRadius(cabinet)),
    frame.len(playWidth(cabinet)),
  );
  const mesh = (name: string) =>
    collars.root.getObjectByName('motif-' + name) as THREE.InstancedMesh;
  const matrix = (name: string, index = 0) => {
    const m = new THREE.Matrix4();
    mesh(name).getMatrixAt(index, m);
    return m;
  };
  return { ...collars, mesh, matrix };
}
function play(stamp: StampId) {
  const stamps = new Map(pegs.map((p) => [p.id, stamp]));
  return simulateDrop({ cabinet, placements: new Map(), stamps, x: 300, seed: 0, discs: 3 });
}

describe('machined peg settings', () => {
  it('lowers and turns each actual die into its normal fitted pose without moving its neighbour', () => {
    const { set, matrix, fitMotif } = setup();
    for (const stamp of PEG_STAMP_IDS) {
      set(3, stamp, 0.79);
      set(5, stamp);
      const rest = matrix(stamp);
      const neighbour = matrix(stamp, 1);
      fitMotif(3, 0.5);
      const arriving = matrix(stamp);
      expect(arriving.elements[14]).toBeGreaterThan(rest.elements[14]!);
      expect(arriving.elements[1]).not.toBeCloseTo(rest.elements[1]!);
      expect(matrix(stamp, 1)).toEqual(neighbour);
      fitMotif(3, 1);
      expect(matrix(stamp)).toEqual(rest);
    }
  });

  it('prints six distinct light and dark patterns in the enamel, with a quiet spent ring', () => {
    const { mesh } = setup();
    const signatures = new Set<string>();
    for (const die of Object.keys(DIES)) {
      const material = mesh(die).material as THREE.MeshPhysicalMaterial;
      const { width, height, data } = (material.map as THREE.DataTexture).image;
      if (!data) throw new Error('Missing enamel texture for ' + die);
      // Ignore hue. Read three tracks across the baked channel at 10° intervals.
      const tones = [0.39, 0.54, 0.72].flatMap((v) =>
        Array.from({ length: 36 }, (_, i) => {
          const x = Math.floor(((i + 0.5) * width) / 36);
          const k = (Math.floor(v * height) * width + x) * 4;
          return 0.21 * data[k]! + 0.72 * data[k + 1]! + 0.07 * data[k + 2]!;
        }),
      );
      const range = Math.max(...tones) - Math.min(...tones);
      if (die === 'broken') {
        expect(range).toBeLessThan(20);
        continue;
      }
      expect(range, die).toBeGreaterThan(90);
      signatures.add(tones.map((tone) => Number(tone > 128)).join(''));
    }
    expect(signatures.size).toBe(PEG_STAMP_IDS.length);
  });

  it('centres every rim on its bore and keeps opposing edges equidistant', () => {
    for (const [name, die] of Object.entries(DIES)) {
      for (let i = 0; i < die.steps; i++) {
        const angle = (i * Math.PI * 2) / die.steps;
        expect(die.radius(angle), name).toBeCloseTo(die.radius(angle + Math.PI), 8);
      }
    }
    expect(DIES.surreal.radius(0)).toBeGreaterThan(DIES.surreal.radius(Math.PI / 2));
  });

  it('fits upgraded settings at either rail without squeezing the bore or shifting its centre', () => {
    const { set, mesh, matrix, railFit } = setup();
    const half = frame.len(playWidth(cabinet)) / 2;
    for (const name of PEG_STAMP_IDS) {
      for (const faceScale of [1, 1.38]) {
        for (const id of [0, 3, 6]) {
          const scale = 1.069 * railFit(id, name, 1.069, faceScale);
          set(id, name, scale);
          const m = matrix(name);
          expect(m.elements[0]).toBeCloseTo(m.elements[5]!, 7);
          expect(m.elements[12]).toBeCloseTo(positions[id]!.x, 6);
          expect(m.elements[13]).toBeCloseTo(positions[id]!.y, 6);
          mesh(name).geometry.computeBoundingBox();
          const width = mesh(name).geometry.boundingBox!.max.x * scale * faceScale;
          expect(Math.abs(positions[id]!.x) + width).toBeLessThan(half);
          set(id, undefined);
        }
      }
    }
  });

  it('keeps Euclidean square and Abstract diagonal before and after a payment, even without colour', () => {
    const diagonal = Math.PI / 4;
    const square = DIES.euclidean.radius;
    expect(square(diagonal)).toBeGreaterThan(square(0) + 0.15);
    const diamond = DIES.abstract.radius;
    for (const turn of [0, ABSTRACT_TURN]) {
      expect(diamond(turn)).toBeGreaterThan(diamond(diagonal + turn) + 0.15);
    }
  });

  it('keeps the pivot centred and clears glass and rails throughout each 3D stroke', () => {
    const { set, read, update, mesh, matrix, railFit } = setup();
    const half = frame.len(playWidth(cabinet)) / 2;
    const point = new THREE.Vector3();
    for (const name of PEG_STAMP_IDS) {
      const hit = play(name).ledger.find((e) => e.kind === 'contact')!;
      const die = name === 'minimalist' ? 'broken' : name;
      const vertices = mesh(die).geometry.getAttribute('position');
      for (const faceScale of [1, 1.38]) {
        for (const id of [0, 6]) {
          const scale = 1.069 * railFit(id, name, 1.069, faceScale);
          set(id, name, scale, faceScale);
          read({ ...hit, pegId: id }, true);
          let maxTilt = 0;
          let minZ = Infinity;
          let extent = 0;
          for (let i = 0; i < 24; i++) {
            update(1 / 60, false);
            const m = matrix(die);
            expect(m.elements[12]).toBeCloseTo(positions[id]!.x, 6);
            expect(m.elements[13]).toBeCloseTo(positions[id]!.y, 6);
            maxTilt = Math.max(maxTilt, Math.hypot(m.elements[8], m.elements[9]));
            for (let j = 0; j < vertices.count; j++) {
              point.fromBufferAttribute(vertices, j);
              point.x *= faceScale;
              point.y *= faceScale;
              point.applyMatrix4(m);
              minZ = Math.min(minZ, point.z);
              extent = Math.max(extent, Math.abs(point.x));
            }
          }
          expect(maxTilt, name).toBeGreaterThan(0.04);
          expect(minZ, name).toBeGreaterThan(0);
          expect(extent, name).toBeLessThan(half);
          set(id, undefined);
        }
      }
    }
  });

  it('does not rewind moving rims, and settles immediately when motion is disabled', () => {
    const { set, read, update, mesh, matrix, reset } = setup();
    for (const name of PEG_STAMP_IDS) {
      const hit = play(name).ledger.find((e) => e.kind === 'contact')!;
      const die = name === 'minimalist' ? 'broken' : name;
      set(hit.pegId, name);
      const rest = matrix(name);
      read(hit, true);
      update(0.07, false);
      const moving = matrix(die);
      read(hit, true);
      expect(matrix(die)).toEqual(moving);
      update(0, true);
      const still = matrix(die);
      expect(still).not.toEqual(moving);
      const version = mesh(die).instanceMatrix.version;
      update(0.3, false);
      expect(mesh(die).instanceMatrix.version).toBe(version);
      reset();
      expect(matrix(name)).toEqual(rest);
      read(hit, false);
      expect(matrix(die)).toEqual(still);
      set(hit.pegId, undefined);
    }
  });

  it('gives each inlay a distinct turn and leaves the untouched Minimalist intact on payout', () => {
    const { set, read, update, matrix, mesh } = setup();
    const tracks = new Set<string>();
    for (const name of PEG_STAMP_IDS) {
      const hit = play(name).ledger.find((e) => e.kind === 'contact')!;
      const die = name === 'minimalist' ? 'broken' : name;
      set(hit.pegId, name);
      read(hit, true);
      const track = [0.045, 0.045, 0.18].map((dt) => {
        update(dt, false);
        const m = matrix(die).elements;
        return Math.round((Math.atan2(m[1], m[0]) * 180) / Math.PI);
      });
      if (name === 'fractal') {
        expect(track[1]).toBeGreaterThan(15);
        expect(track[2]).toBeLessThan(-15);
      }
      tracks.add(track.join());
      set(hit.pegId, undefined);
    }
    expect(tracks.size).toBe(6);
    const paid = play('minimalist').ledger.find((e) => e.kind === 'stamp')!;
    set(paid.pegId, 'minimalist');
    const rest = matrix('minimalist');
    read(paid, true);
    update(0.18, false);
    expect(mesh('broken').count).toBe(0);
    expect(matrix('minimalist')).not.toEqual(rest);
    update(0.2, false);
    expect(matrix('minimalist')).toEqual(rest);
  });

  it('preserves a broken rim when a fitted part enlarges the same socket', () => {
    const { set, read, mesh, matrix, reset } = setup();
    const hit = play('minimalist').ledger.find((e) => e.kind === 'contact')!;
    set(hit.pegId, 'minimalist', 0.79);
    read(hit, false);
    expect(matrix('broken').elements[5]).toBeCloseTo(0.79);
    set(hit.pegId, 'minimalist', 1.069);
    expect(mesh('minimalist').count).toBe(0);
    expect(mesh('broken').count).toBe(1);
    expect(matrix('broken').elements[5]).toBeCloseTo(1.069);
    reset();
    expect(matrix('minimalist').elements[5]).toBeCloseTo(1.069);
  });

  it('batches all 72 sockets by outline, with no hidden or gallery-only geometry', () => {
    const { set, mesh, root, update } = setup();
    for (const p of pegs) set(p.id, PEG_STAMP_IDS[p.id % PEG_STAMP_IDS.length]);
    expect(root.children.filter((child) => child.visible)).toHaveLength(6);
    for (const stamp of PEG_STAMP_IDS) {
      const batch = mesh(stamp);
      expect(batch.count).toBe(12);
      batch.geometry.computeBoundingBox();
      const bounds = batch.geometry.boundingBox!;
      expect(bounds.max.z - bounds.min.z).toBeGreaterThan(0.02);
      expect(bounds.max.x).toBeLessThan(0.26);
      const version = batch.instanceMatrix.version;
      update(0.1, false);
      expect(batch.instanceMatrix.version).toBe(version);
    }
    set(0, 'nonEuclidean');
    set(6, undefined);
    expect(mesh(PEG_STAMP_IDS[0]!).count).toBe(10);
  });

  it('turns the Abstract indices a quarter turn once across chips, even in reduced motion, and rearms for a new drop', () => {
    const hits = play('abstract').ledger.filter(
      (e) => e.kind === 'contact' && e.stamp === 'abstract',
    );
    const hit = hits.find(
      (e) =>
        e.kind === 'contact' &&
        hits.some(
          (other) =>
            other.kind === 'contact' && other.pegId === e.pegId && other.discId !== e.discId,
        ),
    );
    if (!hit || hit.kind !== 'contact') throw new Error('Missing repeat contact');
    for (const animate of [false, true]) {
      const { set, read, matrix, update, reset } = setup();
      set(hit.pegId, 'abstract');
      set(0, 'abstract');
      read(hit, animate);
      if (animate) {
        update(0.06, false);
        expect(matrix('abstract').elements[1]).toBeGreaterThan(0);
        expect(matrix('abstract').elements[1]).toBeLessThan(1);
        update(0.04, true);
      }
      expect(matrix('abstract').elements[1]).toBeCloseTo(1);
      for (const e of hits) if (e.kind === 'contact' && e.pegId === hit.pegId) read(e, animate);
      update(0.5, false);
      expect(matrix('abstract').elements[1]).toBeCloseTo(1);
      expect(matrix('abstract', 1).elements[1]).toBe(0);
      reset();
      expect(matrix('abstract').elements[1]).toBe(0);
    }
  });

  it('breaks exactly the touched rings and keeps untapped Minimalists intact through settlement', () => {
    const { set, read, mesh, reset, matrix } = setup();
    for (const p of pegs) set(p.id, 'minimalist');
    const { ledger } = play('minimalist');
    for (const event of ledger) read(event, false);
    const paid = ledger.filter((e) => e.kind === 'stamp');
    expect(paid.length).toBeGreaterThan(0);
    expect(mesh('minimalist').count).toBe(paid.length);
    expect(mesh('broken').count).toBe(pegs.length - paid.length);
    const id = ledger.find((e) => e.kind === 'contact')!.pegId;
    expect(matrix('broken').elements[12]).toBeCloseTo(positions[id]!.x);
    set(id, 'fractal');
    reset();
    expect(mesh('minimalist').count).toBe(pegs.length - 1);
    expect(mesh('broken').count).toBe(0);
    expect(mesh('fractal').count).toBe(1);
  });

  it('keeps the two raised Fractal beats separate and restores the idle height', () => {
    const { set, read, update, matrix } = setup();
    const hit = play('fractal').ledger.find((e) => e.kind === 'contact')!;
    set(hit.pegId, 'fractal');
    const z = () => matrix('fractal').elements[14];
    const rest = z();
    read({ ...hit, passed: true, ops: [], cash: 0 }, true);
    update(0.09, false);
    expect(z()).toBeCloseTo(rest);
    read(hit, true);
    for (let i = 0; i < 2; i++) {
      update(0.09, false);
      expect(z()).toBeGreaterThan(rest);
      update(0.09, false);
      expect(z()).toBeCloseTo(rest);
    }
  });
});

describe('collar finish under auto-quality', () => {
  it('swaps the lacquer for a plain finish with the same textures, and back', () => {
    const collars = setup();
    const lacquered = collars.meshes.map((mesh) => mesh.material as THREE.MeshPhysicalMaterial);
    collars.setLacquer(false);
    for (const [i, mesh] of collars.meshes.entries()) {
      const plain = mesh.material as THREE.MeshStandardMaterial;
      expect(plain).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
      expect(plain).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(plain.map).toBe(lacquered[i]!.map);
      expect(plain.roughnessMap).toBe(lacquered[i]!.roughnessMap);
      expect(collars.materials).toContain(plain);
    }
    collars.setLacquer(true);
    expect(collars.meshes.map((mesh) => mesh.material)).toEqual(lacquered);
  });

  it('keeps a hidden plain batch so start-up compiles the cheaper shader', () => {
    const collars = setup();
    const warm = collars.root.getObjectByName('motif-plain-warm-up') as THREE.InstancedMesh;
    const batch = collars.meshes[0]!;
    expect(warm.visible).toBe(false);
    expect(warm.instanceColor).not.toBeNull();
    expect(batch.instanceColor).not.toBeNull();
    expect(Object.keys(warm.geometry.attributes)).toEqual(Object.keys(batch.geometry.attributes));
    collars.setLacquer(false);
    expect(warm.material).toBe(batch.material);
  });
});
