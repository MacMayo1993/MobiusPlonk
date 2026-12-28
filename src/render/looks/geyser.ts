import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';

/**
 * Struck coins thrown up from a catcher, one draw call. A coin's whole flight is worked out in the
 * vertex shader from where, when and how it left, so the CPU writes each coin once and then
 * nothing. They only take light: nothing they do reaches the score.
 */
const CAPACITY = 220;
const LIFE = 1.25;

export function createGeyser(prefs: Prefs) {
  const coin = new THREE.CylinderGeometry(1, 1, 0.24, 18, 1);
  coin.rotateX(Math.PI / 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = coin.index;
  for (const name of ['position', 'normal', 'uv'])
    geometry.setAttribute(name, coin.getAttribute(name));
  const attribute = (name: string, size: number): THREE.InstancedBufferAttribute => {
    const made = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size);
    made.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, made);
    return made;
  };
  /** xyz: where from. w: when. */
  const from = attribute('coinFrom', 4);
  (from.array as Float32Array).fill(-99);
  /** xyz: velocity. w: gravity. */
  const throws = attribute('coinThrow', 4);
  /** xyz: spin axis. w: turns a second. */
  const spin = attribute('coinSpin', 4);
  geometry.instanceCount = CAPACITY;
  const clock = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffc65c,
    metalness: 1,
    roughness: 0.24,
    envMapIntensity: 1.7,
    emissive: 0x6b3d05,
    emissiveIntensity: 0.6,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['coinClock'] = clock;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 coinFrom, coinThrow, coinSpin;
        uniform float coinClock;
        vec3 tumble(vec3 v, float a) {
          vec3 k = coinSpin.xyz;
          return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a));
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `#include <beginnormal_vertex>
        float coinAge = coinClock - coinFrom.w;
        float coinTurn = coinAge * coinSpin.w * 6.2832;
        objectNormal = tumble(objectNormal, coinTurn);`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float coinSize = coinAge < 0.0 || coinAge > ${LIFE} ? 0.0 :
          0.062 * smoothstep(0.0, 0.08, coinAge) * (1.0 - smoothstep(${LIFE - 0.3}, ${LIFE}, coinAge));
        transformed = tumble(transformed, coinTurn) * coinSize + coinFrom.xyz
          + coinThrow.xyz * coinAge + vec3(0.0, 0.5 * coinThrow.w * coinAge * coinAge, 0.0);`,
      );
  };
  material.customProgramCacheKey = () => 'coin-geyser';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Coin geyser';
  mesh.frustumCulled = false;
  mesh.visible = false;
  let next = 0;
  let last = -99;
  let on = false;
  const axis = new THREE.Vector3();
  return {
    root: mesh,
    count: CAPACITY,
    enable(enabled: boolean): void {
      on = enabled;
      if (!on) mesh.visible = false;
    },
    /** `up` is 1 from the bottom catchers and -1 from the top ones, which rising PLÖNKs reach. */
    burst(at: THREE.Vector3, coins: number, up: 1 | -1): void {
      if (!on || prefs.reducedMotion) return;
      const n = Math.min(coins, CAPACITY);
      for (let i = 0; i < n; i++) {
        const slot = next++ % CAPACITY;
        const lean = (Math.random() - 0.5) * 1.3;
        const speed = 2.7 + Math.random() * 2.2;
        from.setXYZW(
          slot,
          at.x + (Math.random() - 0.5) * 0.4,
          at.y,
          0.34 + Math.random() * 0.1,
          clock.value + (i / n) * 0.16,
        );
        throws.setXYZW(
          slot,
          Math.sin(lean) * speed * 0.62,
          Math.cos(lean) * speed * up,
          Math.random() * 0.5,
          -7.4 * up,
        );
        axis.randomDirection();
        spin.setXYZW(slot, axis.x, axis.y, axis.z, 1 + Math.random() * 2);
      }
      for (const buffer of [from, throws, spin]) buffer.needsUpdate = true;
      last = clock.value + LIFE + 0.2;
      mesh.visible = true;
    },
    update(dt: number): void {
      if (!on) return;
      clock.value += dt;
      mesh.visible = clock.value < last;
    },
  };
}
