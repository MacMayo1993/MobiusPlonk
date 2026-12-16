import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { expect, it } from 'vitest';
import { createMotes } from './fx/motes.ts';
import { PART_TABLES, PLONK_RANK, RESOLUTION } from '../core/index.ts';
import { createPlonkLight, lightTier, rimHeat } from './fx/plonkLight.ts';
import { createSeamLens } from './fx/seamLens.ts';
import { crystalCharge, PEG_FINISH } from './pegFinish.ts';

it('lights the rim at the exact threshold and steps back down after losses', () => {
  const scores = [1000, 10000, 100000, 1e6, 1e7, 1e8, 1e9, 1e11, 1e12];
  expect(scores.map(lightTier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(scores.map((x) => lightTier(x - 1))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect(lightTier(-3)).toBe(0);
});

it('batches independent lights, honors motion and flash settings, and clears unused instances', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: false };
  const lights = createPlonkLight(prefs);
  const mesh = lights.root.children[0] as THREE.InstancedMesh;
  const state = mesh.geometry.getAttribute('shine');
  const coin = new THREE.Group();
  lights.begin(0.1);
  for (let i = 0; i < RESOLUTION.maxLiveDiscs + 2; i++)
    lights.add(coin, 0.2, 0xffffff, i === 0 ? 5 : 0, 1);
  lights.flush();
  expect(mesh.count).toBe(RESOLUTION.maxLiveDiscs);
  expect(state.getX(0)).toBe(5);
  expect(state.getX(1)).toBe(0);
  expect(state.getW(0)).toBe(1);
  for (const calm of [false, true]) {
    prefs.reducedMotion = calm;
    prefs.flashes = calm;
    lights.begin(0.1);
    lights.add(coin, 0.2, 0xffffff, 2, 1);
    lights.flush();
    expect(state.getW(0)).toBe(0);
    expect(state.getX(0)).toBe(2);
    expect(mesh.count).toBe(1);
  }
  lights.begin(0);
  lights.flush();
  expect(mesh.visible).toBe(false);
});

it('covers every peg and keeps crystal growth bounded across ranks and resets', () => {
  expect(Object.keys(PEG_FINISH).sort()).toEqual(Object.keys(PART_TABLES[0]!).sort());
  for (const rank of [0, PLONK_RANK]) {
    const cap = PART_TABLES[rank]!.abacusPeg.params.bankCap;
    expect(crystalCharge('abacusPeg', cap / 2, rank)).toBeCloseTo(0.5);
    expect(crystalCharge('abacusPeg', cap * 2, rank)).toBe(1);
    for (const part of [
      'scalingCore',
      'emberPeg',
      'tallyPeg',
      'bellows',
      'debtCollector',
      'monolith',
      'ouroboros',
    ] as const) {
      const first = crystalCharge(part, 1, rank);
      const full = crystalCharge(part, 1e9, rank);
      expect(full).toBeGreaterThan(first);
      expect(full).toBeLessThanOrEqual(1);
      expect(crystalCharge(part, 0, rank)).toBe(0);
    }
  }
  expect(crystalCharge('lantern', 0b1011)).toBeCloseTo(0.25);
  expect(crystalCharge('mint', 42)).toBe(0);
});

it('projects offset rail mouths separately in the final pass and drops both on reset or calm mode', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: true };
  const pass = new OutputPass();
  const lens = createSeamLens(pass, prefs);
  expect(pass.material.fragmentShader).toContain('texture2D(tDiffuse,sampleAt)');
  expect(pass.material.fragmentShader).toContain('vec2 bend(');
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
  camera.position.z = 4;
  const viewport = new THREE.Vector2(400, 400);
  const departure = pass.uniforms.departure!.value as THREE.Vector4;
  const arrival = pass.uniforms.arrival!.value as THREE.Vector4;
  const pulse = () => {
    lens.pulse(new THREE.Vector3(-1, 1, 0), 0, true);
    lens.pulse(new THREE.Vector3(1, -1, 0), 1, false);
    lens.update(camera, viewport, 0.04);
  };
  pulse();
  expect([departure.x, departure.y, arrival.x, arrival.y]).toEqual([0.25, 0.75, 0.75, 0.25]);
  expect(departure.w).toBeGreaterThan(0);
  expect(arrival.w).toBeLessThan(0);
  lens.update(camera, viewport, 0.5);
  expect(Math.abs(arrival.w) + Math.abs(departure.w)).toBe(0);
  pulse();
  lens.clear();
  expect([departure.w, arrival.w]).toEqual([0, 0]);
  pulse();
  prefs.reducedMotion = true;
  lens.update(camera, viewport, 0.02);
  expect([departure.w, arrival.w]).toEqual([0, 0]);
  prefs.reducedMotion = false;
  prefs.flashes = false;
  pulse();
  expect([departure.w, arrival.w]).toEqual([0, 0]);
  pass.dispose();
});

it('tracks the Magritte twin and drops the lens when the twin disappears or motion is reduced', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: false };
  const pass = new OutputPass();
  const lens = createSeamLens(pass, prefs);
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
  const viewport = new THREE.Vector2(400, 400);
  const twin = pass.uniforms.magritte!.value as THREE.Vector4;
  let position: THREE.Vector3 | null = new THREE.Vector3(1, 0, -1);
  lens.followTwin(() => position, 1);
  lens.update(camera, viewport, 0.02);
  expect(twin.x).toBe(0.75);
  expect(twin.w).toBeLessThan(0);
  position.x = -1;
  lens.update(camera, viewport, 0.02);
  expect(twin.x).toBe(0.25);
  position = null;
  lens.update(camera, viewport, 0.02);
  expect(twin.w).toBe(0);
  lens.followTwin(() => new THREE.Vector3(), 0);
  prefs.reducedMotion = true;
  lens.update(camera, viewport, 0.02);
  expect(twin.w).toBe(0);
  pass.dispose();
});

it('heats only the individual rim and keeps the original score tier and one draw batch', () => {
  expect(rimHeat(1499)).toBe(0);
  const levels = [1500, 4000, 10000, 25000].map(rimHeat);
  expect(levels[0]).toBeGreaterThan(0);
  expect(levels).toEqual([...levels].sort((a, b) => a - b));
  expect(rimHeat(500000)).toBe(1);
  const lights = createPlonkLight({ reducedMotion: true, popups: false, flashes: false });
  const coin = new THREE.Group();
  lights.begin(0.01);
  lights.add(coin, 0.2, 0xff0000, 0, 0, levels[3]);
  lights.add(coin, 0.2, 0x0000ff, 5, 0, 0);
  lights.flush();
  expect(lights.root.children).toHaveLength(1);
  const heat = (lights.root.children[0] as THREE.InstancedMesh).geometry.getAttribute('heat');
  expect([heat.getX(0), heat.getX(1)]).toEqual([1, 0]);
  lights.begin(0.01);
  lights.add(coin, 0.2, 0xff0000, 0, 0);
  expect(heat.getX(0)).toBe(0);
});

it('projects only current high scorers into the existing glass pass and clears stale lenses', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: false };
  const pass = new OutputPass();
  const lens = createSeamLens(pass, prefs);
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
  camera.position.z = 4;
  const size = new THREE.Vector2(400, 400);
  const at = new THREE.Vector3(-1, 1, 0);
  const count = () => pass.uniforms.powerCount!.value;
  lens.beginPower();
  lens.addPower(at, 0.2, 5);
  expect(count()).toBe(0);
  lens.addPower(at, 0.2, 6);
  for (let i = 0; i < RESOLUTION.maxLiveDiscs; i++) lens.addPower(at, 0.2, 7);
  lens.update(camera, size, 0.01);
  expect(count()).toBe(RESOLUTION.maxLiveDiscs);
  const data = pass.uniforms.powerGlass!.value as THREE.Vector4[];
  expect(data[0]!.x).toBeCloseTo(0.25);
  expect(data[0]!.y).toBeCloseTo(0.75);
  expect(data[0]!.z).toBeCloseTo(0.05);
  expect(data[0]!.w).toBeGreaterThan(0);
  expect(data[0]!.w).toBeLessThan(data[1]!.w);
  lens.beginPower();
  expect(count()).toBe(0);
  lens.addPower(at, 0.2, 9);
  prefs.flashes = false;
  lens.update(camera, size, 0.01);
  expect(count()).toBe(0);
  prefs.reducedMotion = true;
  prefs.flashes = true;
  lens.addPower(at, 0.2, 9);
  expect(count()).toBe(0);
  pass.dispose();
});

it('drifts suspended dust with steering in either direction and freezes it with reduced motion', () => {
  const prefs = { reducedMotion: false, flashes: true, popups: true };
  const motes = createMotes(prefs);
  const positions = (motes.root as THREE.Points).geometry.getAttribute('position');
  // Start at the centre so a wrap cannot change the measured direction.
  positions.setX(0, 0);
  motes.update(0.1, 1);
  const right = positions.getX(0);
  expect(right).toBeGreaterThan(0);
  motes.update(0.1, -1);
  expect(positions.getX(0)).toBeLessThan(right);
  const neutral = positions.getX(0);
  prefs.reducedMotion = true;
  motes.update(0.1, 1);
  expect(positions.getX(0)).toBe(neutral);
});
