import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCompass, lineTurn, restAngle } from './compass.ts';
import { bakeRelief, flakeSlopes, guilloche, hammered, nacre, reeded } from './relief.ts';
import { createWardrobe } from './wardrobe.ts';

const prefs = { reducedMotion: false, popups: true, flashes: true };

describe('the compass field', () => {
  it('rests as the same line at both rails, half a turn apart', () => {
    expect(restAngle(1) - restAngle(-1)).toBeCloseTo(Math.PI);
    // As lines they agree, which is what lets the field cross the seam. As arrows they oppose.
    expect(lineTurn(restAngle(-1), restAngle(1))).toBeCloseTo(0);
    expect(Math.cos(restAngle(1))).toBeCloseTo(-Math.cos(restAngle(-1)));
  });
  it('never turns a needle more than a quarter turn to reach a line', () => {
    for (let a = -7; a < 7; a += 0.31)
      for (let b = -7; b < 7; b += 0.37) {
        const turn = lineTurn(a, b);
        expect(Math.abs(turn)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
        expect(Math.sin(a + turn - b)).toBeCloseTo(0);
      }
  });

  const area = { width: 6, top: 3, bottom: -3, pegs: [new THREE.Vector3(1, 1, 0)], clear: 0.2 };
  const poses = (compass: ReturnType<typeof createCompass>) =>
    (compass.root as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry.getAttribute('pose');

  it('leaves the pegs clear', () => {
    const compass = createCompass(area, prefs);
    const place = (compass.root as THREE.Mesh).geometry.getAttribute('place');
    expect(place.count).toBe(compass.count);
    for (let i = 0; i < place.count; i++)
      expect(Math.hypot(place.getX(i) - 1, place.getY(i) - 1)).toBeGreaterThanOrEqual(0.2);
  });
  it('swings to a passing chip, then settles and stops uploading', () => {
    const compass = createCompass(area, prefs);
    compass.root.visible = true;
    const before = Float32Array.from(poses(compass).array);
    for (let i = 0; i < 30; i++) {
      compass.begin();
      compass.magnet(0, 0);
      compass.update(1 / 60);
    }
    const during = Float32Array.from(poses(compass).array);
    expect(during.some((v, i) => Math.abs(v - before[i]!) > 0.5)).toBe(true);
    expect(during.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < 400; i++) {
      compass.begin();
      compass.update(1 / 60);
    }
    const array = poses(compass).array;
    for (let i = 0; i < compass.count; i++)
      expect(Math.abs(lineTurn(array[i * 2]!, before[i * 2]!))).toBeLessThan(0.01);
    const attribute = poses(compass) as THREE.InstancedBufferAttribute;
    const uploads = attribute.version;
    compass.begin();
    compass.update(1 / 60);
    expect(attribute.version).toBe(uploads);
  });
  it('holds still under reduced motion', () => {
    const compass = createCompass(area, { ...prefs, reducedMotion: true });
    compass.root.visible = true;
    const before = Float32Array.from(poses(compass).array);
    compass.begin();
    compass.magnet(0, 0);
    compass.update(1 / 60);
    expect(poses(compass).array).toEqual(before);
  });
});

describe('the relief maps', () => {
  it('points straight up on a flat field', () => {
    const { normal } = bakeRelief(() => 1, 4, 8);
    for (let i = 0; i < normal.length; i += 4)
      expect([normal[i], normal[i + 1], normal[i + 2]]).toEqual([128, 128, 255]);
  });
  it('tiles without a step at the edge', () => {
    for (const height of [reeded(4), hammered(6)])
      for (let v = 0.05; v < 1; v += 0.1) {
        expect(height(1.0001, v)).toBeCloseTo(height(0.0001, v), 5);
        expect(height(v, 1.0001)).toBeCloseTo(height(v, 0.0001), 5);
      }
  });
  it('is the same on every load', () => {
    expect(bakeRelief(hammered(5), 32, 8)).toEqual(bakeRelief(hammered(5), 32, 8));
    expect(flakeSlopes(32, 4)).toEqual(flakeSlopes(32, 4));
    expect(nacre(16)).toEqual(nacre(16));
  });
  it('keeps the engraving round on a tall board', () => {
    const cut = guilloche(12, 1, 1.5);
    // Beyond the waviness, a point across and a point up at one distance lie on one ring.
    const plain = guilloche(12, 0, 1.5);
    expect(plain(0.5 + 0.3, 0.5)).toBeCloseTo(plain(0.5, 0.5 + 0.3 / 1.5), 6);
    expect(cut(0.5, 0.5)).toBeGreaterThan(0.99);
  });
});

describe('the wardrobe', () => {
  it('gives every borrowed property back, once, whatever was worn over it', () => {
    const wardrobe = createWardrobe();
    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3 });
    material.normalScale.setScalar(0.7);
    const map = new THREE.Texture();
    wardrobe.wear(material, { roughness: 0.1, normalMap: map, normalScale: 2 });
    wardrobe.wear(material, { roughness: 0.9, clearcoat: 1 });
    expect(material.roughness).toBe(0.9);
    // The board rewrites its own properties every frame. One no look has set must survive.
    material.transmission = 0.8;
    const copy = material.clone();
    wardrobe.copied(material, copy);
    wardrobe.strip();
    for (const each of [material, copy]) {
      expect(each.roughness).toBe(0.4);
      expect(each.clearcoat).toBe(0.3);
      expect(each.normalMap).toBeNull();
      expect(each.normalScale.x).toBe(0.7);
      expect(each.transmission).toBe(0.8);
    }
  });
  it('hands a shining material the room, dims with it, and takes it away again', () => {
    const room = new THREE.Texture();
    const wardrobe = createWardrobe(() => room);
    const material = new THREE.MeshPhysicalMaterial();
    wardrobe.wear(material, { shine: 3 });
    expect([material.envMap, material.envMapIntensity]).toEqual([room, 3]);
    const copy = material.clone();
    wardrobe.copied(material, copy);
    wardrobe.light(0.5);
    expect([material.envMapIntensity, copy.envMapIntensity]).toEqual([1.5, 1.5]);
    wardrobe.strip();
    for (const each of [material, copy])
      expect([each.envMap, each.envMapIntensity]).toEqual([null, 1]);
  });
});
