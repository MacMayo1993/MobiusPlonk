import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PartId } from '../core/index.ts';
import { HEAD_BORDER, PEG_HEADS, PEG_JOB, headOutline, type PegJob } from './pegFinish.ts';

/*
 * The board's pegs as solids: studs, heads and the little machines that stand on them. Every
 * vertex carries its own colour and finish, so all of them draw with one shader.
 */

/** Metalness, roughness and own light of a surface. */
type Finish = readonly [metal: number, rough: number, glow: number];
const ENAMEL: Finish = [0, 0.32, 0.1];
const METAL: Finish = [0.85, 0.26, 0.12];
const LAMP: Finish = [0, 0.4, 0.75];

type Tone = THREE.ColorRepresentation;
const BRASS = '#e0a93f';
const STEEL = '#cfd6de';

function paint(geometry: THREE.BufferGeometry, tone: Tone, finish: Finish): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const { count } = flat.getAttribute('position');
  const colour = new THREE.Color(tone);
  const colours = new Float32Array(count * 3);
  const finishes = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colour.toArray(colours, i * 3);
    finishes.set(finish, i * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  flat.setAttribute('finish', new THREE.BufferAttribute(finishes, 3));
  return flat;
}

/** The one material every painted solid shares. */
export function paintedMaterial(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.1,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 finish;\nvarying vec3 vFinish;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFinish;')
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.x;\nroughnessFactor = vFinish.y;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vFinish.z;',
      );
  };
  material.customProgramCacheKey = () => 'painted-peg';
  return material;
}

const lathe = (points: readonly (readonly [number, number])[], segments = 24) =>
  new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  );

function slab(points: readonly (readonly [number, number])[], depth: number, bevel: number) {
  return new THREE.ExtrudeGeometry(
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))),
    { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 },
  );
}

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

/** An S drawn as a tube with a bar through it, raised off both faces of a coin. */
function dollar(z: number): THREE.BufferGeometry[] {
  const points = [
    [0.2, 0.22],
    [0.08, 0.31],
    [-0.12, 0.29],
    [-0.2, 0.16],
    [-0.1, 0.04],
    [0.1, -0.04],
    [0.2, -0.17],
    [0.11, -0.29],
    [-0.09, -0.31],
    [-0.21, -0.21],
  ].map(([x, y]) => new THREE.Vector3(Math.sign(z) * x!, y, z));
  const s = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 28, 0.055, 6);
  const bar = new THREE.BoxGeometry(0.075, 0.9, 0.07).translate(0, 0, z);
  return [s, bar].map((part) => paint(part, '#7a4a08', ENAMEL));
}

/**
 * A strip closed with one half-twist, given a little thickness. The two colours follow the walk
 * of two laps that covers it, so they never jump where the strip joins itself.
 */
function mobiusStrip(radius: number, width: number, a: Tone, b: Tone): THREE.BufferGeometry {
  const steps = 72;
  const across = [-1, -0.8, -0.79, 0, 0.79, 0.8, 1];
  const warm = new THREE.Color(a);
  const cool = new THREE.Color(b);
  const edge = new THREE.Color('#fff3d2');
  const at = (u: number, v: number) => {
    const r = radius + v * width * Math.cos(u / 2);
    return new THREE.Vector3(Math.cos(u) * r, Math.sin(u) * r, v * width * Math.sin(u / 2));
  };
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const first = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * Math.PI * 2;
      const mix = THREE.MathUtils.smoothstep(Math.cos(u / 2 + Math.PI / 2) * side, -0.55, 0.55);
      for (const v of across) {
        const p = at(u, v);
        const n = at(u + 1e-3, v)
          .sub(at(u - 1e-3, v))
          .cross(at(u, v + 1e-3).sub(at(u, v - 1e-3)))
          .normalize()
          .multiplyScalar(side);
        position.push(...p.addScaledVector(n, 0.02));
        normal.push(...n);
        const tone = Math.abs(v) >= 0.8 ? edge : cool.clone().lerp(warm, mix);
        colour.push(tone.r, tone.g, tone.b);
      }
    }
    const row = across.length;
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < row - 1; j++) {
        const k = first + i * row + j;
        if (side > 0) index.push(k, k + row, k + 1, k + row, k + row + 1, k + 1);
        else index.push(k, k + 1, k + row, k + row, k + 1, k + row + 1);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  const painted = paint(geometry, 0xffffff, [0.2, 0.28, 0.35]);
  const tones = painted.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < index.length; i++) {
    const k = index[i]! * 3;
    tones.setXYZ(i, colour[k]!, colour[k + 1]!, colour[k + 2]!);
  }
  return painted;
}

/** Where a machine turns or squashes about, and how it leans at rest. */
interface Sculpt {
  readonly parts: readonly THREE.BufferGeometry[];
  readonly pivot?: readonly [number, number, number];
  readonly lean?: readonly [number, number, number];
}

class Coil extends THREE.Curve<THREE.Vector3> {
  // The base class hides its constructor in these types.
  constructor() {
    super();
  }
  override getPoint(t: number): THREE.Vector3 {
    const a = t * Math.PI * 7;
    return new THREE.Vector3(Math.cos(a) * 0.3, t * 0.56, Math.sin(a) * 0.3);
  }
}

const upright = (points: readonly (readonly [number, number])[], segments?: number) =>
  lathe(points, segments);
const coin = (radius: number, thick: number) =>
  lathe(
    [
      [0, -thick],
      [radius * 0.92, -thick],
      [radius, 0],
      [radius * 0.92, thick],
      [0, thick],
    ],
    24,
  ).rotateX(Math.PI / 2);

const SCULPTS = {
  mint: () => ({
    parts: [
      paint(
        lathe(
          [
            [0, -0.05],
            [0.56, -0.05],
            [0.62, -0.09],
            [0.7, -0.05],
            [0.7, 0.05],
            [0.62, 0.09],
            [0.56, 0.05],
            [0, 0.05],
          ],
          32,
        ).rotateX(Math.PI / 2),
        '#fff0c4',
        [0.35, 0.34, 0.2],
      ),
      ...dollar(0.07),
      ...dollar(-0.07),
    ],
  }),
  furnace: () => {
    const flame = (tone: Tone, size: number, z: number, deep: number) => {
      const cone = upright(
        [
          [0, 0],
          [0.34, 0.1],
          [0.46, 0.34],
          [0.36, 0.64],
          [0.2, 0.86],
          [0.1, 1.05],
          [0, 1.24],
        ],
        7,
      ).toNonIndexed();
      cone.computeVertexNormals();
      return paint(cone.scale(size, size, deep).translate(0, 0, z), tone, [0, 0.5, 0.55]);
    };
    return {
      parts: [
        flame('#ffb81f', 1.05, 0, 0.45),
        flame('#ffe08a', 0.74, 0.26, 0.36),
        flame('#fffbe8', 0.44, 0.44, 0.25),
      ],
    };
  },
  seamMagnet: () => {
    const arc = new THREE.TorusGeometry(0.4, 0.19, 10, 22, Math.PI).translate(0, 0.12, 0);
    const parts = [paint(arc, '#e0333f', ENAMEL)];
    for (const x of [-0.4, 0.4]) {
      const leg = new THREE.CylinderGeometry(0.19, 0.19, 0.42, 16).translate(x, -0.08, 0);
      const tip = new THREE.CylinderGeometry(0.195, 0.195, 0.24, 16).translate(x, -0.41, 0);
      parts.push(paint(leg, '#e0333f', ENAMEL), paint(tip, STEEL, METAL));
    }
    return { parts };
  },
  splitterPrism: () => {
    const glass = slab(
      [
        [0, 0.68],
        [-0.59, -0.34],
        [0.59, -0.34],
      ],
      0.26,
      0.05,
    ).translate(-0.05, -0.02, 0);
    const beam = (tone: Tone, long: number, x: number, y: number, turn: number) =>
      paint(
        new THREE.BoxGeometry(long, 0.085, 0.06).rotateZ(turn).translate(x, y, 0.2),
        tone,
        LAMP,
      );
    return {
      parts: [
        paint(glass, '#b9dfec', [0.1, 0.08, 0.25]),
        beam('#ffffff', 0.46, -0.62, -0.02, 0.12),
        beam('#4aa2ff', 0.54, 0.52, 0.27, 0.36),
        beam('#ff6040', 0.54, 0.52, -0.15, -0.2),
      ],
    };
  },
  chainBell: () => ({
    parts: [
      paint(
        upright(
          [
            [0, 0.02],
            [0.14, 0],
            [0.27, -0.12],
            [0.33, -0.42],
            [0.42, -0.72],
            [0.6, -0.92],
            [0.58, -1],
          ],
          28,
        ),
        '#f5bd40',
        METAL,
      ),
      paint(new THREE.SphereGeometry(0.14, 12, 8).translate(0, -1.05, 0), STEEL, METAL),
      paint(new THREE.TorusGeometry(0.1, 0.04, 6, 16).translate(0, 0.08, 0), BRASS, METAL),
    ],
    pivot: [0, 0.08, 0],
  }),
  blackHole: () => ({
    parts: [
      paint(new THREE.SphereGeometry(0.34, 20, 14), '#030208', [0, 0.9, 0]),
      ...(['#ffd9a0', '#ffd08a', '#ff8b4a', '#a562ff', '#5a41dd'] as const).map((tone, i) =>
        paint(
          new THREE.TorusGeometry(0.4 + 0.105 * i, 0.055, 5, 36, Math.PI * 2 * (1 - i * 0.05))
            .rotateZ(i * 1.3)
            .scale(1, 1, 0.4),
          tone,
          LAMP,
        ),
      ),
    ],
    lean: [-1.02, 0.32, 0],
  }),
  springCup: () => ({
    parts: [
      paint(new THREE.TubeGeometry(new Coil(), 70, 0.065, 6), STEEL, METAL),
      paint(
        upright(
          [
            [0, 0.6],
            [0.3, 0.62],
            [0.54, 0.78],
            [0.62, 1.02],
            [0.54, 1.04],
            [0.46, 0.84],
            [0.24, 0.7],
            [0, 0.68],
          ],
          28,
        ),
        '#1eb39e',
        ENAMEL,
      ),
      paint(
        new THREE.TorusGeometry(0.58, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 1.02, 0),
        BRASS,
        METAL,
      ),
    ],
    lean: [0.42, 0, 0],
  }),
  supernovaPeg: () => {
    const points = Array.from({ length: 16 }, (_, i): [number, number] => {
      const r = i % 2 ? 0.34 : i % 4 ? 0.62 : 0.86;
      const a = (i * Math.PI) / 8;
      return [Math.sin(a) * r, Math.cos(a) * r];
    });
    const star = new THREE.ExtrudeGeometry(
      new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))),
      { depth: 0.02, bevelThickness: 0.24, bevelSize: 0.16, bevelOffset: -0.16, bevelSegments: 1 },
    );
    return {
      parts: [
        paint(star, '#ffc93f', [0.5, 0.28, 0.4]),
        paint(new THREE.IcosahedronGeometry(0.24, 1).translate(0, 0, 0.24), '#fff3c4', LAMP),
      ],
    };
  },
  mobiusKnot: () => ({ parts: [mobiusStrip(0.52, 0.24, '#fff3d2', '#4fb2ff')] }),
  jackpotPeg: () => ({
    parts: [
      paint(
        upright(
          [
            [0, -0.5],
            [0.26, -0.48],
            [0.56, -0.2],
            [0.64, 0.04],
            [0.56, 0.04],
            [0.46, -0.14],
            [0, -0.3],
          ],
          28,
        ),
        '#fbf0d6',
        ENAMEL,
      ),
      paint(
        new THREE.TorusGeometry(0.6, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 0.04, 0),
        BRASS,
        METAL,
      ),
      ...(
        [
          [-0.25, 0.16, 0.45],
          [0.26, 0.17, -0.45],
          [0, 0.42, 0.1],
        ] as const
      ).map(([x, y, turn]) =>
        paint(coin(0.22, 0.05).rotateY(turn).translate(x, y, 0.16), '#ffcb45', [0.5, 0.3, 0.3]),
      ),
    ],
    lean: [0.4, 0, 0],
  }),
} satisfies Partial<Record<PartId, () => Sculpt>>;

export type MachineId = keyof typeof SCULPTS;
export const MACHINE_IDS = Object.keys(SCULPTS) as MachineId[];
export const isMachine = (part: PartId | undefined): part is MachineId =>
  part !== undefined && part in SCULPTS;

export interface Machine {
  /** Built round its pivot, sized to fit inside its head. */
  readonly geometry: THREE.BufferGeometry;
  /** The pivot's place on the head's face, in world units before any peg scale. */
  readonly at: THREE.Vector3;
  readonly lean: THREE.Quaternion;
}

/** Build a machine to stand inside its head. `unit` is the head's scale. */
export function buildMachine(id: MachineId, unit: number): Machine {
  const { parts, pivot = [0, 0, 0], lean = [0, 0, 0] }: Sculpt = SCULPTS[id]();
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
  // A coin turns right over, so it stands clear of the face by its own radius.
  const clear = id === 'mint' ? (wide / 2) * size : -min.z * size;
  const at = new THREE.Vector3(
    (-(min.x + max.x) / 2) * size,
    (-(min.y + max.y) / 2) * size + lift * unit,
    clear + 0.01 * unit,
  );
  return { geometry, at, lean: turn };
}

const spinAxis = new THREE.Vector3(0, 0, 1);
const flipAxis = new THREE.Vector3(0, 1, 0);

/**
 * How a struck machine moves: a turn applied before its lean, and a squash about its pivot. It
 * starts and ends at rest, so a machine nobody has hit costs nothing. `t` runs 0 to 1.
 */
export function machinePose(
  id: MachineId,
  t: number,
  power: number,
  held: boolean,
  turn: THREE.Quaternion,
  size: THREE.Vector3,
): void {
  turn.identity();
  size.set(1, 1, 1);
  if (id === 'springCup') {
    const bounce = t < 1 ? 0.45 * Math.cos(t * 16) * (1 - t) ** 2 : 0;
    size.y = held ? 0.55 : 1 - bounce;
    return;
  }
  if (t >= 1) return;
  const fade = (1 - t) ** 2;
  const ease = 1 - (1 - t) ** 3;
  const lap = Math.PI * 2 * ease;
  switch (id) {
    case 'mint':
      turn.setFromAxisAngle(flipAxis, lap);
      break;
    case 'furnace':
      size.y = 1 + 0.35 * Math.abs(Math.sin(t * 14)) * fade * power;
      break;
    case 'seamMagnet':
      turn.setFromAxisAngle(spinAxis, 0.3 * Math.sin(t * 30) * fade * power);
      break;
    case 'splitterPrism':
      size.x = 1 + 0.3 * Math.sin(Math.PI * t) * power;
      break;
    case 'chainBell':
      turn.setFromAxisAngle(spinAxis, 0.6 * Math.sin(t * 16) * fade * power);
      break;
    case 'supernovaPeg':
      turn.setFromAxisAngle(spinAxis, lap / 4);
      size.setScalar(1 + 0.25 * Math.sin(Math.PI * t));
      break;
    case 'blackHole':
    case 'mobiusKnot':
      turn.setFromAxisAngle(spinAxis, -lap);
      break;
    case 'jackpotPeg':
      turn.setFromAxisAngle(spinAxis, 0.3 * Math.sin(t * 20) * fade * power);
      size.y = 1 + 0.2 * Math.sin(Math.PI * t);
      break;
  }
}
