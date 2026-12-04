import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';
import { glowPoints } from './particles.ts';

/**
 * Dust in the void behind and around the cabinet: slow and faint, so the band and
 * the board sit in a space with depth. Purely ambient; reduced motion freezes it.
 */
export interface Motes {
  readonly root: THREE.Object3D;
  update(dt: number): void;
}

const COUNT = 90;
const SPAN = { x: 8, y: 5.5, zNear: -0.3, zFar: -9 };

export function createMotes(prefs: Prefs): Motes {
  const position = new Float32Array(COUNT * 3);
  const tint = new Float32Array(COUNT * 4);
  const size = new Float32Array(COUNT);
  const phase = new Float32Array(COUNT);
  const rise = new Float32Array(COUNT);
  const colour = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    position[i * 3] = (Math.random() * 2 - 1) * SPAN.x;
    position[i * 3 + 1] = (Math.random() * 2 - 1) * SPAN.y;
    position[i * 3 + 2] = SPAN.zFar + Math.random() * (SPAN.zNear - SPAN.zFar);
    colour
      .setHex(Math.random() < 0.7 ? 0xbfd6ff : 0xffd9a0)
      .multiplyScalar(0.3 + Math.random() * 0.5);
    tint.set([colour.r, colour.g, colour.b, 0], i * 4);
    size[i] = 0.018 + Math.random() * 0.03;
    phase[i] = Math.random() * Math.PI * 2;
    rise[i] = 0.04 + Math.random() * 0.1;
  }
  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positionAttr);
  geometry.setAttribute('tint', tintAttr);
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const points = glowPoints(geometry);
  points.renderOrder = 0;
  let clock = 0;

  return {
    root: points,
    update(dt) {
      clock += prefs.reducedMotion ? 0 : dt;
      for (let i = 0; i < COUNT; i++) {
        if (!prefs.reducedMotion) {
          let y = position[i * 3 + 1]! + rise[i]! * dt;
          if (y > SPAN.y) y -= 2 * SPAN.y;
          position[i * 3 + 1] = y;
          position[i * 3] = position[i * 3]! + Math.sin(clock * 0.4 + phase[i]!) * 0.02 * dt;
        }
        tint[i * 4 + 3] = 0.25 + 0.2 * Math.sin(clock * 1.3 + phase[i]!);
      }
      positionAttr.needsUpdate = true;
      tintAttr.needsUpdate = true;
    },
  };
}
