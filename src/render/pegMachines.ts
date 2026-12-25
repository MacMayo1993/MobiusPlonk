import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PartId } from '../core/index.ts';
import { HEAD_BORDER, PEG_HEADS, PEG_JOB, headOutline, type PegJob } from './pegFinish.ts';
import { ENAMEL, lathe, paint, slab, type Tone } from './pegPaint.ts';
import { MOVES, SCULPTS } from './pegSculpts.ts';

/* The board's pegs as solids: studs, heads, and how the machines on them stand and move. */

/** A plain peg: an ivory stud in a black collar. `outer` is the collar's radius. */
export function studGeometry(outer: number): THREE.BufferGeometry {
  const collar = lathe(
    [
      [0.62, 0],
      [1, 0],
      [1, 0.22],
      [0.92, 0.32],
      [0.7, 0.32],
      [0.6, 0.2],
    ],
    28,
  );
  const stud = lathe(
    [
      [0.66, 0.05],
      [0.66, 0.38],
      [0.58, 0.46],
      [0, 0.5],
    ],
    28,
  );
  const geometry = mergeGeometries([
    paint(collar, '#17181d', ENAMEL),
    paint(stud, '#f6ead0', [0, 0.36, 0.16]),
  ]);
  return geometry.rotateX(Math.PI / 2).scale(outer, outer, outer);
}

/** The border and ink of a head, white, for the batch to tint. */
export function headGeometry(job: PegJob, unit: number) {
  const rim = paint(slab(headOutline(job), 0.06, HEAD_BORDER), 0xffffff, ENAMEL);
  const face = paint(slab(headOutline(job, -0.01), 0.2, 0.02), 0xffffff, ENAMEL);
  face.translate(0, 0, 0.12);
  return { rim: rim.scale(unit, unit, unit), face: face.scale(unit, unit, unit) };
}
/** Height of a head's inked face, in head units. */
export const FACE_HEIGHT = 0.34;

/** Colour the left of a face for blue PLONKS and the right for red: the way each is sent. */
export function splitFace(face: THREE.BufferGeometry, left: Tone, right: Tone) {
  const position = face.getAttribute('position');
  const sides = [new THREE.Color(left), new THREE.Color(right)];
  // The outline is mirrored about x = 0, but its flat cap may be cut anywhere. Pinch the
  // vertices of each side to the middle, one copy a side, so the seam is a clean line.
  const halves = sides.map((tone, side) => {
    const half = face.clone();
    const at = half.getAttribute('position') as THREE.BufferAttribute;
    const tint = half.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      at.setX(i, side ? Math.max(0, position.getX(i)) : Math.min(0, position.getX(i)));
      tint.setXYZ(i, tone.r, tone.g, tone.b);
    }
    return half;
  });
  return mergeGeometries(halves);
}

export function dotGeometry(unit: number): THREE.BufferGeometry {
  const dot = new THREE.SphereGeometry(0.08 * unit, 10, 6);
  return paint(dot, '#f7edd4', ENAMEL);
}

export interface Machine {
  /** Built round its pivot, sized to fit inside its head. */
  readonly geometry: THREE.BufferGeometry;
  /** The pivot's place on the head's face, in world units before any peg scale. */
  readonly at: THREE.Vector3;
  readonly lean: THREE.Quaternion;
}

/** Build a machine to stand inside its head. `unit` is the head's scale. */
export function buildMachine(id: PartId, unit: number): Machine {
  const { parts, pivot = [0, 0, 0], lean = [0, 0, 0] } = SCULPTS[id]();
  const geometry = mergeGeometries([...parts]).translate(-pivot[0], -pivot[1], -pivot[2]);
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...lean));
  const stood = geometry.clone().applyQuaternion(turn);
  stood.computeBoundingBox();
  const { min, max } = stood.boundingBox!;
  stood.dispose();
  const wide = max.x - min.x;
  const tall = max.y - min.y;
  const { reach, lift } = PEG_HEADS[PEG_JOB[id]];
  const size = ((2 * reach) / Math.max(Math.hypot(wide, tall) * 0.8, wide, tall)) * unit;
  geometry.scale(size, size, size);
  // What turns right over stands clear of the face by its own radius.
  const deep = Math.max(max.z, -min.z);
  const over = { flip: Math.hypot(wide / 2, deep), roll: Math.hypot(tall / 2, deep) };
  const move = MOVES[id];
  const clear = (move === 'flip' || move === 'roll' ? over[move] : -min.z) * size;
  const at = new THREE.Vector3(
    (-(min.x + max.x) / 2) * size,
    (-(min.y + max.y) / 2) * size + lift * unit,
    clear + 0.01 * unit,
  );
  return { geometry, at, lean: turn };
}

const spinAxis = new THREE.Vector3(0, 0, 1);
const flipAxis = new THREE.Vector3(0, 1, 0);
const rollAxis = new THREE.Vector3(1, 0, 0);

/**
 * How a struck machine moves: a turn applied before its lean, and a squash about its pivot. It
 * starts and ends at rest, so a machine nobody has hit costs nothing. `t` runs 0 to 1.
 */
export function machinePose(
  id: PartId,
  t: number,
  power: number,
  held: boolean,
  turn: THREE.Quaternion,
  size: THREE.Vector3,
): void {
  turn.identity();
  size.set(1, 1, 1);
  const move = MOVES[id];
  if (move === 'spring') {
    const bounce = t < 1 ? 0.45 * Math.cos(t * 16) * (1 - t) ** 2 : 0;
    size.y = held ? 0.55 : 1 - bounce;
    return;
  }
  if (t >= 1) return;
  const fade = (1 - t) ** 2;
  const lap = Math.PI * 2 * (1 - (1 - t) ** 3);
  const swell = Math.sin(Math.PI * t);
  switch (move) {
    case 'flip':
      turn.setFromAxisAngle(flipAxis, lap);
      break;
    case 'roll':
      turn.setFromAxisAngle(rollAxis, lap);
      break;
    case 'spin':
      turn.setFromAxisAngle(spinAxis, -lap);
      break;
    case 'third':
      // Three arms: a third of a turn lands on the same figure.
      turn.setFromAxisAngle(spinAxis, -lap / 3);
      break;
    case 'burst':
      turn.setFromAxisAngle(spinAxis, lap / 4);
      size.setScalar(1 + 0.25 * swell);
      break;
    case 'wiggle':
      turn.setFromAxisAngle(spinAxis, 0.3 * Math.sin(t * 30) * fade * power);
      break;
    case 'swing':
      turn.setFromAxisAngle(spinAxis, 0.6 * Math.sin(t * 16) * fade * power);
      break;
    case 'rock':
      turn.setFromAxisAngle(spinAxis, 0.3 * Math.sin(t * 20) * fade * power);
      size.y = 1 + 0.2 * swell;
      break;
    case 'flare':
      size.y = 1 + 0.35 * Math.abs(Math.sin(t * 14)) * fade * power;
      break;
    case 'grow':
      size.y = 1 + 0.28 * swell * power;
      break;
    case 'dash':
      size.x = 1 + 0.3 * swell * power;
      break;
    case 'pulse':
      size.setScalar(1 + 0.25 * swell * power);
      break;
    case 'press':
      size.y = 1 - 0.4 * Math.cos(t * 12) * fade;
      size.x = 2 - size.y;
      break;
  }
}
