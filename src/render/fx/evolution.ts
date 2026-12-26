import * as THREE from 'three';
import type { Prefs } from '../prefs.ts';
import { leafGeometry } from './pegMechanisms.ts';
import { lightTier } from './plonkLight.ts';

export const EVOLUTION_SECONDS = 0.72;

/** Three hoops of twelve, and twelve slivers of light. */
const PIECES = 48;

/** Store the latest promotion at each score row. An actual loss retracts
 * the crown immediately. A seek never relies on a previous frame. */
export function promotions(rows: readonly { points: number }[]) {
  let tier = 0,
    last = -1;
  return rows.map((row, i) => {
    const next = lightTier(row.points);
    if (next !== tier) last = next > tier ? i : -1;
    tier = next;
    return last;
  });
}

/** A segmented, bevelled outer casing. All chips share one metal batch.
 * The second and third hoops tip out of plane as the casing comes home. */
export function createEvolution(prefs: Prefs) {
  const root = new THREE.Group();
  root.name = 'PLONK evolution';
  root.renderOrder = 49;
  const mesh = new THREE.InstancedMesh(
    leafGeometry(),
    new THREE.MeshStandardMaterial({
      transparent: true,
      forceSinglePass: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      metalness: 0.58,
      roughness: 0.28,
    }),
    PIECES * 3,
  );
  const body = new THREE.Object3D(),
    ink = new THREE.Color();
  mesh.setColorAt(0, ink);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.count = 0;
  root.add(mesh);
  const spin = new THREE.Quaternion(),
    pitch = new THREE.Quaternion();
  const x = new THREE.Vector3(1, 0, 0),
    z = new THREE.Vector3(0, 0, 1);
  const tau = Math.PI * 2;
  function add(at: THREE.Vector3, r: number, tier: number, age: number) {
    if (
      !tier ||
      age < 0 ||
      age >= EVOLUTION_SECONDS ||
      prefs.reducedMotion ||
      !prefs.flashes ||
      mesh.count > mesh.instanceMatrix.count - PIECES
    )
      return;
    const t = age / EVOLUTION_SECONDS;
    const lift = Math.sin(Math.PI * t);
    const rotate = THREE.MathUtils.smootherstep(t, 0, 1);
    const pearl = tier >= 9 ? 0xfff2ae : tier >= 7 ? 0xaffaff : tier >= 4 ? 0x65ffd1 : 0xffdc94;
    const metal = tier >= 7 ? 0xe4e9ff : tier >= 2 ? 0xffae3e : 0xdf8241;
    const n = tier >= 4 ? 3 : 1;
    for (let ring = 0; ring < n; ring++) {
      const tilt = ring === 0 ? 0 : (ring === 1 ? 1 : -1) * 1.06 * lift;
      const radius = r * (0.95 + lift * (ring ? 0.87 : 0.25 + 0.043 * tier));
      spin.setFromAxisAngle(z, (ring === 2 ? -1 : 1) * (0.45 + rotate * tau * 0.32));
      pitch.setFromAxisAngle(x, tilt);
      spin.multiply(pitch);
      for (let i = 0; i < 12; i++) {
        const a = (tau * i) / 12 + rotate * Math.PI;
        const spread = radius + (ring ? 0 : r * lift * (i % 2) * 0.15);
        body.position
          .set(Math.cos(a) * spread, Math.sin(a) * spread, 0)
          .applyQuaternion(spin)
          .add(at);
        body.rotation.set(0, ring ? 0 : Math.sin(Math.PI * t) * 1.38, a, 'ZYX');
        body.quaternion.premultiply(spin);
        const thickness = r * (ring ? 0.115 : 0.54) * Math.max(0.01, lift);
        body.scale.set(thickness, spread * (ring ? 0.96 : 0.91 - 0.29 * lift), thickness);
        body.updateMatrix();
        mesh.setMatrixAt(mesh.count, body.matrix);
        mesh.setColorAt(
          mesh.count++,
          ink.setHex(ring || i % 3 === 0 ? pearl : metal).multiplyScalar(ring ? 1.8 : 1.15),
        );
      }
    }
    // The casing locks shut a third of the way in, and light is thrown off it.
    const burst = THREE.MathUtils.clamp((t - 0.22) / 0.62, 0, 1);
    if (burst === 0 || burst === 1) return;
    const out = 1 - (1 - burst) ** 3;
    for (let i = 0; i < 12; i++) {
      const a = (tau * (i + 0.5)) / 12 + tier * 0.4;
      const long = i % 2 ? 1 : 0.62;
      const reach = r * (1.15 + out * (1.1 + 0.09 * tier) * long);
      body.position.set(Math.cos(a) * reach, Math.sin(a) * reach, 0).add(at);
      // The leaf is a curved bar along its own Y. Turned to point outward it is a sliver.
      body.rotation.set(0, 0, a - Math.PI / 2);
      const thin = r * 0.24 * (1 - burst);
      body.scale.set(thin, r * 2 * long * (1 - burst) + 0.0001, thin);
      body.updateMatrix();
      mesh.setMatrixAt(mesh.count, body.matrix);
      mesh.setColorAt(mesh.count++, ink.setHex(pearl).multiplyScalar(2.2));
    }
  }
  return {
    root,
    add,
    begin() {
      mesh.count = 0;
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
  };
}
