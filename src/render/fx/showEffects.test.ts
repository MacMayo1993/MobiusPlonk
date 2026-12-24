import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createSkyTwist } from './skyTwist.ts';
import { createWinGlow } from './winGlow.ts';

const enabled = () => ({ flashes: true, reducedMotion: false, popups: true });

it('covers the background only while the sky is turned', () => {
  const sky = createSkyTwist(enabled());
  sky.turn(1, 'left');
  expect(sky.active()).toBe(false);
  sky.setPainting(new THREE.Texture());
  sky.turn(1, 'left');
  sky.update(5, 1);
  expect(sky.active()).toBe(true);
  sky.turnBack();
  sky.update(0.4, 1);
  expect(sky.active()).toBe(true);
  sky.update(1.2, 1);
  expect(sky.active()).toBe(false);
});

it('follows crossings that come faster than a turn', () => {
  const sky = createSkyTwist(enabled());
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  sky.setPainting(new THREE.Texture());
  sky.turn(1, 'left');
  sky.update(0.6, 1);
  sky.turnBack();
  sky.update(0.3, 1);
  const midway = uniforms.turn!.value as number;
  expect(midway).toBeCloseTo(0.2);
  // The third crossing picks the ribbon up where it is and ends on the red side.
  sky.turn(1, 'right');
  expect(uniforms.turn!.value).toBe(midway);
  sky.update(1.5, 1);
  expect(uniforms.turn!.value).toBe(1);
  expect(sky.active()).toBe(true);
});

it('sweeps a turned sky back once and leaves the painting', () => {
  const sky = createSkyTwist(enabled());
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  sky.setPainting(new THREE.Texture());
  sky.turn(1, 'left');
  sky.update(0.6, 1);
  sky.update(1, 1);
  expect(uniforms.turn!.value).toBe(1);
  sky.turnBack();
  sky.update(0.75, 1);
  expect(uniforms.turn!.value).toBeCloseTo(0.5);
  expect(uniforms.mixBack!.value).toBe(1);
  sky.update(0.8, 1);
  expect(sky.active()).toBe(false);
  sky.turnBack();
  expect(sky.active()).toBe(false);
});

it('fades a turned sky back under reduced motion', () => {
  const sky = createSkyTwist({ ...enabled(), reducedMotion: true });
  sky.setPainting(new THREE.Texture());
  sky.turn(1, 'left');
  sky.update(2, 1);
  sky.turnBack();
  sky.update(0.4, 1);
  expect(sky.active()).toBe(true);
  sky.update(0.5, 1);
  expect(sky.active()).toBe(false);
});

it('crossfades the sky without a sweep under reduced motion', () => {
  const sky = createSkyTwist({ ...enabled(), reducedMotion: true });
  sky.setPainting(new THREE.Texture());
  sky.turn(0, 'right');
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  expect(uniforms.flat2d!.value).toBe(1);
  expect(uniforms.mixBack!.value).toBe(0);
});

it('flares on a win, turns pewter on a miss and then leaves the board', () => {
  const at = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 0)];
  const glow = createWinGlow(0.8, 0.6, 7, enabled());
  const { uniforms } = glow.mesh.material as THREE.ShaderMaterial;
  glow.show(at);
  glow.update(1);
  expect(glow.mesh.count).toBe(2);
  glow.release(true);
  expect(uniforms.flare!.value).toBe(1);
  glow.release(false);
  expect(uniforms.ink!.value.getHex()).toBe(0xffc94a);
  glow.update(1);
  expect(glow.mesh.visible).toBe(false);
  glow.show(at);
  glow.release(false);
  expect(uniforms.ink!.value.getHex()).not.toBe(0xffc94a);
});

it('turns the old painting over once and then rests on the new one', () => {
  const sky = createSkyTwist(enabled());
  const [before, after] = [new THREE.Texture(), new THREE.Texture()];
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  sky.setPainting(before);
  sky.reveal(before, after);
  // The old level's sky coming to rest must not cut the new one short.
  sky.turnBack();
  sky.update(0.5, 1);
  expect(sky.active()).toBe(true);
  expect(uniforms.nextMap!.value).toBe(after);
  sky.update(1.1, 1);
  expect(sky.active()).toBe(false);
  expect(uniforms.map!.value).toBe(after);
  // A crossing during the reveal starts from the new painting.
  sky.reveal(after, before);
  sky.turn(1, 'left');
  expect(uniforms.reveal!.value).toBe(0);
  expect(uniforms.map!.value).toBe(before);
  expect(sky.active()).toBe(true);
});
