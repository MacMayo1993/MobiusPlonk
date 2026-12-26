import * as THREE from 'three';
import { alignPegLayers } from '../pegProjection.ts';

export const MECHANISM_INK = {
  tracingPeg: 0x74eeff,
  monolith: 0xe8b674,
  compoundPeg: 0x89fcb9,
  furnace: 0xff7226,
  supernovaPeg: 0xffd982,
  ouroboros: 0x45dfb0,
  mobiusKnot: 0x69c6ff,
  blackHole: 0x9461ff,
  inverterGate: 0xbe9aff,
  mint: 0xffc354,
  quotientPeg: 0x40e2a7,
} as const;
export type Mechanism = keyof typeof MECHANISM_INK;
export const ACTIVE_PEG_LIMIT = 5;

const tau = Math.PI * 2;
const gold = 0xffc350,
  ivory = 0xffedb7,
  bronze = 0xa54c1c;
const cos = Math.cos,
  sin = Math.sin;

/** A bevelled section of an annulus, with its pivot at the middle of the
 * section. Each piece can roll on the tangent or open on a radial hinge. */
export function leafGeometry() {
  const section = [
    [0.8, -0.08],
    [1.15, -0.08],
    [1.2, -0.035],
    [1.2, 0.04],
    [1.14, 0.1],
    [0.86, 0.1],
    [0.8, 0.04],
    [0.8, -0.08],
  ];
  return new THREE.LatheGeometry(
    section.map(([x, y]) => new THREE.Vector2(x, y)),
    6,
    Math.PI / 2 - tau / 24,
    tau / 12,
  )
    .rotateX(Math.PI / 2)
    .translate(-1, 0, 0);
}

/** Shared by live play and recorded close-ups. Use absolute phase throughout so
 * every piece returns to the same pose when the player scrubs or pauses. */
export function createPegMechanisms(radius: number) {
  const root = new THREE.Group();
  root.name = 'Moving peg fittings';
  // Keep the metal in front of the glass flares and behind the moving chip.
  // Depth still sorts the articulated pieces against one another.
  root.renderOrder = 2;
  const material = new THREE.MeshStandardMaterial({
    transparent: true,
    forceSinglePass: true,
    roughness: 0.31,
    metalness: 0.48,
    side: THREE.DoubleSide,
  });
  alignPegLayers([material]);
  function batch(geometry: THREE.BufferGeometry, count: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, ACTIVE_PEG_LIMIT * count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  }
  const leaves = batch(leafGeometry(), 24);
  const studs = batch(new THREE.CylinderGeometry(1, 1, 0.24, 24).rotateX(Math.PI / 2), 16);
  const fragments = batch(new THREE.OctahedronGeometry(), 12);
  const batches = [leaves, studs, fragments];
  const part = new THREE.Object3D(),
    colour = new THREE.Color();
  const floor = new THREE.Vector3().setScalar(radius * 0.001);
  const centre = new THREE.Vector3();
  let size = radius;
  function piece(
    mesh: THREE.InstancedMesh,
    ink: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    sx: number,
    sy: number,
    sz: number,
    roll = 0,
    pitch = 0,
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    part.position.set(centre.x + x * size, centre.y + y * size, centre.z + z * size);
    part.rotation.set(pitch, roll, angle, 'ZYX');
    part.scale.set(size * sx, size * sy, size * sz).max(floor);
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count, part.matrix);
    mesh.setColorAt(mesh.count++, colour.setHex(ink));
  }
  function draw(kind: Mechanism, at: THREE.Vector3, t: number, polarity: number) {
    const close = 1 - THREE.MathUtils.smoothstep(t, 0.75, 1);
    const lift = THREE.MathUtils.smoothstep(t, 0, 0.16) * close;
    const open = Math.sin(Math.PI * t);
    const turn = tau * t;
    size = radius * (0.78 + 0.22 * lift) * (0.18 + 0.82 * close);
    centre.set(at.x, at.y, radius * (1.94 + 0.16 * lift) * close);
    const leaf = (
      a: number,
      r: number,
      ink: number,
      roll = 0,
      swivel = 0,
      z = 0,
      width = 1,
      pitch = 0,
    ) => piece(leaves, ink, cos(a) * r, sin(a) * r, z, a + swivel, width, r, 1, roll, pitch);
    switch (kind) {
      case 'furnace': {
        // Eight overlapping iris blades unmask the molten core.
        const heat = THREE.MathUtils.smoothstep(t, 0, 0.32) * close;
        piece(studs, 0xff4308, 0, 0, -0.06, 0, 1.37, 1.37, 0.5);
        piece(studs, 0xffaf13, 0, 0, 0.02, 0, 0.91 * heat, 0.91 * heat, 0.5);
        for (let i = 0; i < 8; i++) {
          const a = (i * tau) / 8 + heat * 0.76;
          leaf(
            a,
            1.15 + 0.58 * heat,
            i % 2 ? bronze : gold,
            0.48 * heat,
            0.57 - 0.28 * heat,
            0.21 + (i % 2) * 0.06,
            2.15,
          );
          piece(studs, ivory, cos(a) * 1.48, sin(a) * 1.48, 0.43, 0, 0.09, 0.09, 0.75);
        }
        break;
      }
      case 'tracingPeg': {
        // A second comb takes an impression from the first and sweeps right.
        for (let side = 0; side < 2; side++) {
          const x = side === 0 ? -0.85 : -0.65 + 2.32 * open;
          for (let i = 0; i < 5; i++) {
            const y = (i - 2) * 0.57;
            piece(
              fragments,
              side ? 0x85f6ff : ivory,
              x + 0.15 * cos(turn + i),
              y,
              0.26 + side * 0.12,
              0,
              0.85 - 0.12 * Math.abs(i - 2),
              0.21,
              0.26,
              turn,
            );
          }
          piece(studs, side ? 0x4696c5 : gold, x - 0.51, 0, 0.18, 0, 0.12, 1.64, 0.83);
        }
        break;
      }
      case 'monolith': {
        // A monument rises from three independently seated basalt pillars.
        for (let i = -1; i <= 1; i++) {
          const h = (i === 0 ? 2.35 : 1.4) * open;
          const y = h * 0.5 - 0.62;
          piece(studs, 0x28223e, i * 0.83, y, 0.25, 0, 0.46, 0.7 + h * 0.5, 1.8);
          piece(studs, gold, i * 0.83, h + 0.04, 0.42, 0, 0.47, 0.095, 0.9);
          piece(fragments, ivory, i * 0.83, h + 0.22, 0.46, Math.PI / 2, 0.33, 0.18, 0.18, turn);
          piece(studs, bronze, i * 0.83, -1.13, 0.42, 0, 0.49, 0.12, 1);
        }
        break;
      }
      case 'compoundPeg': {
        // The opposing screws press two stacks into one coin.
        const seal = THREE.MathUtils.smoothstep(t, 0.26, 0.51);
        for (const sign of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const a = sign * (turn * 0.45 + (i * tau) / 6);
            leaf(
              a,
              1.58 + 0.16 * sign,
              sign < 0 ? 0x56dea1 : ivory,
              0.57 * sign,
              sign * 0.23,
              sign * 0.12,
              1.22,
            );
            piece(
              fragments,
              sign < 0 ? gold : ivory,
              cos(a) * 2 * (1 - seal),
              sin(a) * 2 * (1 - seal),
              0.25,
              a,
              0.34 * (1 - seal),
              0.17,
              0.11,
            );
          }
        }
        piece(studs, 0x27905d, 0, 0, 0.49, 0, seal, seal, 1.1);
        piece(studs, ivory, 0, 0, 0.66, 0, seal * 0.57, seal * 0.57, 0.7);
        break;
      }
      case 'supernovaPeg':
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12 + 0.18 * t;
          const collapse = THREE.MathUtils.smoothstep(t, 0, 0.14);
          const flare = THREE.MathUtils.smoothstep(t, 0.14, 0.35) * close;
          const r = 1.6 - 1.01 * collapse + flare * (i % 2 ? 1.44 : 2.24);
          leaf(a, r, i % 2 ? ivory : gold, flare * 1.45, 0, 0.32 * open, 1.4);
          piece(fragments, ivory, cos(a) * r, sin(a) * r, 0.45 * open, a, 0.52 * open, 0.14, 0.18);
        }
        break;
      case 'ouroboros': {
        // The head overtakes the tapered tail, closing the last open arc.
        // As the jaw closes, emerald teeth follow the tail into the centre.
        for (let j = 0; j < 6; j++) {
          const angle = turn - j * 0.52,
            r = 0.94 * (1 - t) + 0.42;
          piece(
            fragments,
            j % 2 ? gold : 0x6bffc6,
            r * cos(angle),
            r * sin(angle),
            0.33,
            angle,
            0.14,
            0.24 * open,
            0.12,
          );
        }
        const gap = 0.21 * (1 - THREE.MathUtils.smoothstep(t, 0.12, 0.73));
        for (let i = 0; i < 12; i++) {
          const a = turn - (i * tau * (1 - gap)) / 12;
          leaf(
            a,
            1.59 + 0.07 * sin(3 * a - turn),
            i % 3 === 0 ? gold : 0x25bf81,
            0.35 * sin(a),
            0,
            0.1,
            1.76 - i * 0.088,
          );
        }
        const x = cos(turn) * 1.62,
          y = sin(turn) * 1.62;
        piece(studs, 0x11835a, x, y, 0.28, turn, 0.4, 0.5, 1.5);
        piece(studs, ivory, x + 0.19 * cos(turn), y + 0.19 * sin(turn), 0.5, 0, 0.095, 0.095, 0.5);
        break;
      }
      case 'mobiusKnot':
        // A half-turn of the cross section exchanges the inner and outer edges.
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12 + turn * 0.55,
            twist = a * 0.5 - turn;
          const lift = 0.45 * sin(2 * a - turn);
          leaf(a, 1.63, i % 2 ? 0x51c7eb : ivory, twist, 0, lift, 1.85);
          const r = 1.63 + 0.42 * cos(twist);
          piece(
            fragments,
            0xffc95a,
            r * cos(a),
            r * sin(a),
            lift + 0.39 * sin(twist),
            a,
            0.14,
            0.17,
            0.16,
          );
        }
        break;
      case 'blackHole':
        for (let i = 0; i < 12; i++) {
          const a = (tau * i) / 12 - turn * 1.25;
          const pull = (i % 3) / 3;
          const r = 1.3 + (0.58 + 0.45 * sin(turn + pull * tau)) * open;
          leaf(a, r, i % 2 ? 0x584997 : 0xbf91ff, 0.7, 0.38, 0.27 * sin(a), 0.68);
          piece(fragments, ivory, r * cos(a), r * sin(a), 0.39, a, 0.09, 0.17, 0.07);
        }
        break;
      case 'inverterGate': {
        const flip = THREE.MathUtils.smoothstep(t, 0, 0.79) * Math.PI;
        for (let i = 0; i < 12; i++) {
          const a = ((i + 0.5) * tau) / 12 + flip;
          const blue = i < 6 === (polarity === 0);
          leaf(a, 1.48 + 0.33 * open, blue ? 0x489dfb : 0xf4532e, 0.45 * open, 0, 0.18, 1.65);
          const r = 1.97 + 0.33 * open;
          piece(studs, ivory, cos(a) * r, sin(a) * r, 0.17, 0, 0.067, 0.067, 0.5);
        }
        break;
      }
      case 'mint': {
        const eject = THREE.MathUtils.smoothstep(t, 0.17, 0.98);
        const x = eject * 0.89,
          y = 3.28 * eject + 1.32 * sin(Math.PI * eject);
        const spin = tau * eject;
        const r = (0.83 + 0.28 * open) * close;
        for (let i = 0; i < 12; i++)
          leaf(
            (i * tau) / 12,
            1.47 - 0.25 * sin(Math.min(1, t * 5) * Math.PI),
            i % 2 ? gold : bronze,
          );
        piece(studs, gold, x, y, 0.67, 0, r, r, 1.28, spin);
        piece(
          studs,
          bronze,
          x + 0.15 * sin(spin),
          y,
          0.67 + 0.15 * cos(spin),
          0,
          0.76 * r,
          0.76 * r,
          0.25,
          spin,
        );
        piece(
          fragments,
          ivory,
          x + 0.2 * sin(spin),
          y,
          0.67 + 0.2 * cos(spin),
          0,
          0.31 * r,
          0.52 * r,
          0.09,
          spin,
        );
        break;
      }
      case 'quotientPeg':
        for (let i = 0; i < 12; i++) {
          const a = (i * tau) / 12;
          const r = 1.28 + open * (0.92 + 0.28 * cos(5 * a));
          leaf(a, 1.65 - 0.3 * t, 0x4aeeb5, 0.4 * open, 0, 0, 0.86);
          const scale = 1 - t;
          piece(
            fragments,
            t < 0.39 ? 0xb23840 : 0x8efde0,
            r * cos(a),
            r * sin(a),
            0.3,
            a + turn,
            0.44 * scale,
            0.23 * scale,
            0.21 * scale,
          );
        }
    }
  }
  return {
    root,
    draw,
    begin() {
      for (const mesh of batches) mesh.count = 0;
    },
    end() {
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    },
  };
}
