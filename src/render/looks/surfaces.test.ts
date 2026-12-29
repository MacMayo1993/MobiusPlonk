import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CabinetSurfaces } from '../cabinetView.ts';
import type { ChipDresser } from '../discsView.ts';
import { createBeam } from './beam.ts';
import { createFinishes, seeStraight } from './finishes.ts';
import { bakeRelief, nacre, reeded } from './relief.ts';

const prefs = { reducedMotion: false, popups: true, flashes: true };

describe('the relief maps', () => {
  it('points straight up on a flat field', () => {
    const { normal } = bakeRelief(() => 1, 4, 8);
    for (let i = 0; i < normal.length; i += 4)
      expect([normal[i], normal[i + 1], normal[i + 2]]).toEqual([128, 128, 255]);
  });
  it('tiles without a step at the edge', () => {
    for (let v = 0.05; v < 1; v += 0.1)
      expect(reeded(4)(1.0001, v)).toBeCloseTo(reeded(4)(0.0001, v), 5);
    const film = nacre(64);
    const step = (a: number, b: number) => Math.abs(film[4 * a + 1]! - film[4 * b + 1]!);
    for (let i = 0; i < 64; i++) {
      expect(step(i * 64 + 63, i * 64)).toBeLessThan(40);
      expect(step(63 * 64 + i, i)).toBeLessThan(40);
    }
  });
  it('is the same on every load', () => {
    expect(bakeRelief(reeded(4), 32, 8)).toEqual(bakeRelief(reeded(4), 32, 8));
    expect(nacre(16)).toEqual(nacre(16));
  });
});

describe('the fluted glass', () => {
  it('refracts through a flat face, so the grooves cannot break up the picture', () => {
    const glass = new THREE.MeshPhysicalMaterial();
    seeStraight(glass);
    const shader = { fragmentShader: '#include <transmission_fragment>' };
    glass.onBeforeCompile(shader as never, null as never);
    // Fails if a three.js update rewords the line this relies on.
    expect(shader.fragmentShader).toMatch(/vec3 n = \w+\( nonPerturbedNormal, viewMatrix \)/);
    expect(THREE.ShaderChunk.normal_fragment_begin).toContain('vec3 nonPerturbedNormal = normal;');
  });
});

describe('the pearl coat', () => {
  const physical = () => new THREE.MeshPhysicalMaterial();
  const board = (): CabinetSurfaces => ({
    size: { width: 6, height: 9 },
    glass: physical(),
    cover: physical(),
    metals: [physical()],
    stones: [physical()],
    jewels: [physical()],
    enamel: physical(),
    partSize: 0.3,
  });
  const dress = () => {
    const surfaces = board();
    const room = new THREE.Texture();
    let dresser: ChipDresser = () => {};
    const finishes = createFinishes(surfaces, { setDresser: (next) => (dresser = next) }, room);
    return { surfaces, room, finishes, chip: (m = physical()) => (dresser(m, 'face'), m) };
  };

  it('hands coated materials the room, and dims with it, chips made later included', () => {
    const { surfaces, room, finishes, chip } = dress();
    const before = chip();
    const full = before.envMapIntensity;
    expect(before.envMap).toBe(room);
    finishes.light(0.5);
    const after = chip();
    expect([before.envMapIntensity, after.envMapIntensity]).toEqual([full / 2, full / 2]);
    // The slab and brass stay on the scene's own light.
    expect(surfaces.glass.envMap).toBeNull();
    expect(surfaces.metals[0]!.envMap).toBeNull();
  });
  it('drops the film from the cover on the slowest phones, onto a shader built in advance', () => {
    const { surfaces, finishes } = dress();
    const { cover } = surfaces;
    expect(cover.iridescence).toBe(1);
    finishes.setQuality('light');
    expect(cover.iridescence).toBe(0);
    const twin = finishes.warm.material;
    expect(finishes.warm.visible).toBe(false);
    expect(twin.onBeforeCompile).toBe(cover.onBeforeCompile);
    expect([twin.iridescence, twin.clearcoat, twin.envMap]).toEqual([
      0,
      cover.clearcoat,
      cover.envMap,
    ]);
    finishes.setQuality('balanced');
    expect(cover.iridescence).toBe(1);
  });
});

describe('the catcher beam', () => {
  const at = new THREE.Vector3(1, -3, 0);
  it('shows on a landing, then stops drawing', () => {
    const beam = createBeam({ height: 9, binWidth: 1 }, prefs);
    expect(beam.root.visible).toBe(false);
    beam.land(at, 0xffffff, false, 1);
    beam.update(0.1);
    expect(beam.root.visible).toBe(true);
    for (let i = 0; i < 120; i++) beam.update(1 / 60);
    expect(beam.root.visible).toBe(false);
  });
  it('stays dark when flashes are off', () => {
    const beam = createBeam({ height: 9, binWidth: 1 }, { ...prefs, flashes: false });
    beam.land(at, 0xffffff, false, 1);
    expect(beam.root.visible).toBe(false);
  });
});
