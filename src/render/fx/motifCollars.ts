import * as THREE from 'three';
import { ABSTRACT_TURN, DIES, type Die, type PegMotif } from '../../art/motif.ts';
import type { LedgerEvent, StampId } from '../../core/index.ts';
import { PegInstances } from '../pegInstances.ts';
import { STAMP_COLORS } from '../palette.ts';

/** Extrude once, with a bright bevel and a darker cut wall. The centre is open
 * for both the plain contact tube and the installed part's post. */
function collarGeometry(die: Die, radius: number) {
  const shapes = DIES[die].map(({ outline, hole }) => {
    const points = (path: typeof outline) => path.map(([x, y]) => new THREE.Vector2(x, y));
    const shape = new THREE.Shape(points(outline));
    if (hole) shape.holes.push(new THREE.Path(points(hole)));
    return shape;
  });
  const geometry = new THREE.ExtrudeGeometry(shapes, {
    depth: 5,
    bevelSegments: 1,
    bevelSize: 4.3,
    bevelThickness: 3.5,
  });
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const tones = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < tones.count; i++) {
    const z = normal.getZ(i);
    // Raking highlights along the upper bevel, deep cut on the lower edge.
    const shade =
      z < 0.1 ? 0.36 : z < 0.95 ? Math.max(0.2, 2.2 + 2 * (normal.getY(i) - normal.getX(i))) : 2.15;
    uv.setXY(i, 0.5 + (position.getY(i) + position.getX(i) * 0.42) / 220, 0.5);
    tones.setXYZ(i, shade, shade, shade);
  }
  geometry.setAttribute('color', tones);
  const unit = radius / 100;
  geometry.scale(unit, unit, unit);
  return geometry;
}

// One strip of reflected light, shared by every die and fixed to the turning metal.
function enamelMap() {
  const pixels = new Uint8Array(128 * 4);
  for (let i = 0; i < 128; i++) {
    const x = i / 127;
    const light = 0.64 + 0.18 * x + 0.17 * Math.cos(16 * x - 1.7) + 0.06 * Math.cos(36 * x);
    const value = Math.round(255 * Math.min(1, light));
    pixels.set([value, value, value, 255], i * 4);
  }
  const map = new THREE.DataTexture(pixels, 128, 1);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const DURATION = 0.36;
const TURN_TIME = 0.24;

/** One instanced batch per visible outline, shared enamel material. Resting
 * sockets cost no per-frame matrix writes, even on a fully equipped board. */
export function createMotifCollars(
  positions: readonly THREE.Vector3[],
  capRadius: number,
  boardWidth: number,
) {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    map: enamelMap(),
    vertexColors: true,
    metalness: 0.34,
    roughness: 0.22,
  });
  const radius = capRadius * 2.54;
  let faceScale = 1;
  const batches = new Map<Die, PegInstances>();
  const colour = new THREE.Color();
  for (const die of Object.keys(DIES) as Die[]) {
    const geometry = collarGeometry(die, radius);
    const mesh = new THREE.InstancedMesh(geometry, material, positions.length);
    mesh.name = 'motif-' + die;
    // Warm the instance-colour variant before the first purchase or first broken ring.
    mesh.setColorAt(0, colour);
    batches.set(die, new PegInstances(mesh));
    root.add(mesh);
  }

  const sockets: (PegMotif | undefined)[] = [];
  const spent = new Set<number>();
  const moving = new Set<number>();
  const age = new Float32Array(positions.length);
  const turn = new Float32Array(positions.length);
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Matrix4();
  const shape = (id: number, stamp: PegMotif): Die =>
    stamp === 'minimalist' && spent.has(id) ? 'broken' : stamp;

  function place(id: number) {
    const stamp = sockets[id]!;
    const die = shape(id, stamp);
    const batch = batches.get(die)!;
    const p = positions[id]!;
    const t = age[id]! / DURATION;
    const beat = t >= 1 ? 0 : Math.sin(Math.PI * t * (stamp === 'fractal' ? 2 : 1)) ** 2;
    const angle = stamp === 'abstract' ? ABSTRACT_TURN * (1 - (1 - turn[id]!) ** 3) : 0;
    // Keep the outer footprint fixed. Motion travels up the post, behind the cap.
    // The two outside columns have less room against the rails at phone zoom.
    const edge = Math.min(1, (boardWidth / 2 - Math.abs(p.x) - 0.01) / (radius * faceScale));
    matrix.makeScale(edge, 1, 1).multiply(rotation.makeRotationZ(angle));
    matrix.setPosition(p.x, p.y, 0.017 + 0.016 * beat);
    batch.set(id, matrix);
    colour.setHex(die === 'broken' ? 0x8394a9 : STAMP_COLORS[stamp]);
    batch.color(id, colour.multiplyScalar(1 + beat * 1.45));
  }

  function set(id: number, stamp: StampId | undefined) {
    const next = stamp === 'nonEuclidean' ? undefined : stamp;
    const previous = sockets[id];
    if (previous === next) return;
    if (previous) batches.get(shape(id, previous))!.set(id, null);
    moving.delete(id);
    spent.delete(id);
    sockets[id] = next;
    age[id] = DURATION;
    turn[id] = 0;
    if (next) place(id);
  }

  function activate(id: number, animate: boolean) {
    const stamp = sockets[id];
    if (!stamp) return;
    if (stamp === 'abstract') {
      spent.add(id);
      if (!animate) turn[id] = 1;
    }
    age[id] = animate ? 0 : DURATION;
    if (animate) moving.add(id);
    place(id);
  }

  function read(event: LedgerEvent, animate: boolean) {
    if (event.kind === 'contact') {
      const id = event.pegId;
      // Minimalist pays on a miss. Even a pass-through records a touch in the simulation.
      if (sockets[id] === 'minimalist' && !spent.has(id)) {
        batches.get('minimalist')!.set(id, null);
        spent.add(id);
        place(id);
      } else if (event.stamp && event.stamp === sockets[id]) {
        // A pass-through can leave Fractal with no score or cash to copy.
        if (event.stamp === 'fractal' && !event.ops.length && !event.cash) return;
        activate(id, animate);
      }
    } else if (event.kind === 'stamp') {
      // Untouched at settlement. The ring stays intact.
      activate(event.pegId, animate);
    } else if (event.kind === 'relic' && event.relic === 'savantEuclid') {
      // Euclid resolves motifs again, but his proof is not a physical touch.
      for (const id of event.proofPegs ?? []) {
        if (sockets[id] !== 'minimalist') activate(id, animate);
      }
    }
  }

  function update(dt: number, still: boolean) {
    for (const id of moving) {
      age[id] = still ? DURATION : age[id]! + dt;
      if (sockets[id] === 'abstract')
        turn[id] = still ? 1 : Math.min(1, turn[id]! + dt / TURN_TIME);
      place(id);
      if (age[id]! >= DURATION) moving.delete(id);
    }
  }

  function reset() {
    update(0, true);
    for (const id of spent) {
      if (sockets[id] === 'minimalist') batches.get('broken')!.set(id, null);
      turn[id] = 0;
      spent.delete(id);
      place(id);
    }
  }
  function setFaceScale(scale: number) {
    faceScale = scale;
    sockets.forEach((stamp, id) => {
      if (stamp) place(id);
    });
  }

  return { root, set, read, reset, update, setFaceScale };
}
