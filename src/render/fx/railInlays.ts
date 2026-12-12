import * as THREE from 'three';
import type { Face, Side } from '../../core/index.ts';
import type { Prefs } from '../prefs.ts';
import { FACE_GLOW, PALETTE } from '../palette.ts';

const LIFETIME = 0.35;
const CAPACITY = 12;

/** One short blue bar or two red bars, flush with the brass rail. All active
 * crossings share one draw call and the oldest mark is reused on a busy board. */
export function createRailInlays(x: number, z: number, prefs: Prefs) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    CAPACITY * 2,
  );
  mesh.name = 'Rail inlays';
  mesh.frustumCulled = false;
  mesh.count = 0;
  const marks = Array.from({ length: CAPACITY }, () => ({ x: 0, y: 0, face: 0 as Face, left: 0 }));
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const ink = new THREE.Color(PALETTE.ink);
  mesh.setColorAt(0, ink);
  const bar = (x: number, y: number, height: number) => {
    matrix.makeScale(0.075, height, 1).setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.setColorAt(mesh.count++, colour);
  };
  let cursor = 0;
  let active = false;
  return {
    mesh,
    mark(side: Side, y: number, face: Face) {
      const mark = marks[cursor]!;
      cursor = (cursor + 1) % CAPACITY;
      mark.x = side === 'left' ? -x : x;
      mark.y = y;
      mark.face = face;
      mark.left = LIFETIME;
      active = true;
    },
    update(dt: number) {
      if (!active) return;
      mesh.count = 0;
      for (const mark of marks) {
        mark.left = Math.max(0, mark.left - dt);
        if (mark.left === 0) continue;
        colour.setHex(FACE_GLOW[mark.face]);
        if (prefs.flashes && !prefs.reducedMotion) {
          colour.multiplyScalar(1.8).lerp(ink, 1 - Math.min(1, mark.left / 0.2));
        }
        if (mark.face === 0) bar(mark.x, mark.y, 0.36);
        else {
          bar(mark.x, mark.y - 0.105, 0.15);
          bar(mark.x, mark.y + 0.105, 0.15);
        }
      }
      active = mesh.count > 0;
      if (active) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
    clear() {
      for (const mark of marks) mark.left = 0;
      mesh.count = 0;
      active = false;
    },
  };
}
