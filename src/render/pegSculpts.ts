import * as THREE from 'three';
import type { PartId } from '../core/index.ts';
import {
  BRASS,
  ENAMEL,
  LAMP,
  METAL,
  STEEL,
  lathe,
  paint,
  slab,
  type Finish,
  type Tone,
} from './pegPaint.ts';

/*
 * The little machine that stands on each part's head, and how it moves when struck. Sizes are
 * free: `buildMachine` fits every sculpt to its head.
 */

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
export interface Sculpt {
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

const FIRST = {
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

const TAU = Math.PI * 2;
const IVORY = '#fff3d8';
const RED = '#f0444a';
const BLUE = '#4aa2ff';
const TEAL = '#2fd0bb';
const VIOLET = '#c08bff';
const INK = '#1b1d26';
const GOLD = '#ffc53d';

type Point = readonly [number, number];
type Spot = readonly [x: number, y: number, z?: number];

/* The kit. Each piece is placed by its middle; `turn` is about the axis that faces the player. */
const put = (g: THREE.BufferGeometry, [x, y, z = 0]: Spot, turn: number, tone: Tone, f: Finish) =>
  paint(g.rotateZ(turn).translate(x, y, z), tone, f);
const box = (tone: Tone, [w, h, d]: readonly [number, number, number], at: Spot, turn = 0) =>
  put(new THREE.BoxGeometry(w, h, d), at, turn, tone, ENAMEL);
/** A round bar, upright until turned. */
const rod = (tone: Tone, r: number, long: number, at: Spot, turn = 0, f = METAL) =>
  put(new THREE.CylinderGeometry(r, r, long, 10), at, turn, tone, f);
const ball = (tone: Tone, r: number, at: Spot, f = ENAMEL) =>
  put(new THREE.SphereGeometry(r, 14, 10), at, 0, tone, f);
/** A ring facing the player, or an arc of one that starts at `turn`. */
const hoop = (tone: Tone, r: number, tube: number, at: Spot, arc = TAU, turn = 0, f = ENAMEL) =>
  put(new THREE.TorusGeometry(r, tube, 8, Math.ceil(8 + arc * 4), arc), at, turn, tone, f);
const disc = (tone: Tone, r: number, thick: number, at: Spot, f = ENAMEL) =>
  put(coin(r, thick), at, 0, tone, f);
/** A flat shape with a bevelled edge, its back on z. */
const plate = (
  tone: Tone,
  points: readonly Point[],
  depth: number,
  at: Spot,
  turn = 0,
  f = ENAMEL,
) => put(slab(points, depth, 0.03), at, turn, tone, f);
const turned = (tone: Tone, points: readonly Point[], at: Spot, turn = 0, f = ENAMEL, sides = 24) =>
  put(lathe(points, sides), at, turn, tone, f);
function cord(tone: Tone, points: readonly Spot[], r: number, closed = false, f = ENAMEL) {
  const path = new THREE.CatmullRomCurve3(
    points.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)),
    closed,
  );
  return paint(new THREE.TubeGeometry(path, points.length * 6, r, 7, closed), tone, f);
}
/** An arrowhead whose tip points along `turn`. */
const tip = (tone: Tone, size: number, at: Spot, turn: number) =>
  plate(
    tone,
    [
      [size, 0],
      [-size * 0.6, size * 0.85],
      [-size * 0.6, -size * 0.85],
    ],
    0.1,
    at,
    turn,
  );
const arc = (r: number, from: number, to: number, steps = 14): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
const star = (points: number, outer: number, inner: number): Point[] =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = Math.PI / 2 + (i * Math.PI) / points;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
const SHIELD: readonly Point[] = [
  [0, -0.72],
  [0.34, -0.46],
  [0.56, -0.08],
  [0.6, 0.48],
  [0, 0.68],
  [-0.6, 0.48],
  [-0.56, -0.08],
  [-0.34, -0.46],
];
const scaled = (points: readonly Point[], by: number): Point[] =>
  points.map(([x, y]) => [x * by, y * by]);
/** Cut facets rather than a smooth turn. */
function faceted(tone: Tone, points: readonly Point[], sides: number, f: Finish) {
  const cut = lathe(points, sides).toNonIndexed();
  cut.computeVertexNormals();
  return paint(cut, tone, f);
}

const PIPS: Record<number, readonly Point[]> = {
  1: [[0, 0]],
  2: [
    [-1, 1],
    [1, -1],
  ],
  3: [
    [-1, 1],
    [0, 0],
    [1, -1],
  ],
  4: [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ],
  5: [
    [-1, 1],
    [1, 1],
    [0, 0],
    [-1, -1],
    [1, -1],
  ],
  6: [
    [-1, 1],
    [1, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
  ],
};
/** A die whose three faces in view all show even counts, or all odd. */
function die(front: number, top: number, side: number): Sculpt {
  const parts = [box(IVORY, [1, 1, 1], [0, 0])];
  const pips = (count: number, onto: (g: THREE.BufferGeometry) => THREE.BufferGeometry) => {
    for (const [x, y] of PIPS[count]!) {
      const pip = new THREE.SphereGeometry(0.125, 10, 6).scale(1, 1, 0.35);
      parts.push(paint(onto(pip.translate(x * 0.27, y * 0.27, 0.5)), INK, ENAMEL));
    }
  };
  pips(front, (g) => g);
  pips(top, (g) => g.rotateX(-Math.PI / 2));
  pips(side, (g) => g.rotateY(Math.PI / 2));
  return { parts, lean: [0.42, -0.42, 0] };
}

const wave = (tone: Tone, r: number, turn: number, x = 0) =>
  hoop(tone, r, 0.07, [x, 0], 1.7, turn - 0.85);

/** Half a disc, its flat side on x = 0. */
const half = (tone: Tone, r: number, left: boolean, depth: number) =>
  plate(tone, arc(r, Math.PI / 2, Math.PI * (left ? 1.5 : -0.5), 18), depth, [0, 0]);

const MORE: Record<Exclude<PartId, keyof typeof FIRST>, () => Sculpt> = {
  // Mult: on a red triangle, so gold, ivory, blue and ink.
  parityAmplifier: () => ({
    parts: [
      box(GOLD, [0.17, 0.66, 0.2], [-0.42, -0.1], 0.785),
      box(GOLD, [0.17, 0.66, 0.2], [-0.42, -0.1], -0.785),
      cord(
        IVORY,
        [
          [0.08, 0.24],
          [0.18, 0.47],
          [0.42, 0.52],
          [0.6, 0.32],
          [0.5, 0.04],
          [0.24, -0.24],
          [0.08, -0.46],
        ],
        0.1,
      ),
      box(IVORY, [0.62, 0.18, 0.2], [0.36, -0.47]),
    ],
  }),
  oneSidedPeg: () => ({
    parts: [
      box(IVORY, [0.2, 1.3, 0.3], [0, 0]),
      box(BLUE, [0.9, 0.17, 0.2], [-0.12, 0, 0.14]),
      tip(BLUE, 0.3, [0.45, 0, 0.09], 0),
    ],
  }),
  emberPeg: () => {
    const coal = new THREE.IcosahedronGeometry(0.56, 0);
    const lump = paint(coal, INK, [0, 0.55, 0.12]);
    const tones = lump.getAttribute('color') as THREE.BufferAttribute;
    const glows = lump.getAttribute('finish') as THREE.BufferAttribute;
    const hot = new THREE.Color('#ffb52e');
    for (let i = 0; i < tones.count; i++)
      if (Math.floor(i / 3) % 3 === 0) {
        tones.setXYZ(i, hot.r, hot.g, hot.b);
        glows.setXYZ(i, ...LAMP);
      }
    return {
      parts: [
        lump,
        ball('#ffe08a', 0.1, [-0.3, 0.72], LAMP),
        ball('#ffe08a', 0.13, [0.08, 0.9], LAMP),
        ball('#ffe08a', 0.09, [0.4, 0.68], LAMP),
      ],
    };
  },
  climber: () => ({
    parts: [
      rod(IVORY, 0.1, 1.6, [-0.32, 0], 0, ENAMEL),
      rod(IVORY, 0.1, 1.6, [0.32, 0], 0, ENAMEL),
      ...[-0.54, -0.18, 0.18, 0.54].map((y) => rod(GOLD, 0.085, 0.64, [0, y], Math.PI / 2)),
    ],
    lean: [0, 0, -0.2],
  }),
  lantern: () => ({
    parts: [
      rod('#ffd24a', 0.3, 0.7, [0, 0], 0, LAMP),
      ball('#fffbe8', 0.17, [0, 0, 0.2], LAMP),
      ...[-0.31, 0.31].map((x) => rod(INK, 0.05, 0.74, [x, 0, 0.12], 0, ENAMEL)),
      turned(
        INK,
        [
          [0, 0.7],
          [0.12, 0.66],
          [0.44, 0.42],
          [0.44, 0.34],
          [0, 0.34],
        ],
        [0, 0],
      ),
      turned(
        INK,
        [
          [0, -0.34],
          [0.44, -0.34],
          [0.44, -0.48],
          [0, -0.48],
        ],
        [0, 0],
      ),
      hoop(BRASS, 0.17, 0.05, [0, 0.8], TAU, 0, METAL),
    ],
    pivot: [0, 0.9, 0],
  }),
  evenPeg: () => die(4, 2, 6),
  oddPeg: () => die(3, 1, 5),
  antipode: () => ({
    parts: [
      ball(BLUE, 0.5, [0, 0]),
      hoop(IVORY, 0.5, 0.05, [0, 0], TAU),
      rod(IVORY, 0.06, 1.5, [0, 0], -0.7, ENAMEL),
      ball(GOLD, 0.19, [0.5, 0.6]),
      ball(GOLD, 0.19, [-0.5, -0.6]),
    ],
  }),
  glassPeg: () => ({
    parts: [
      faceted(
        '#d6f3ff',
        [
          [0, -0.66],
          [0.66, 0.12],
          [0.42, 0.44],
          [0, 0.44],
        ],
        8,
        [0.1, 0.08, 0.3],
      ),
      box(INK, [0.07, 0.3, 0.05], [-0.06, 0.24, 0.62], 0.5),
      box(INK, [0.07, 0.28, 0.05], [-0.03, 0.03, 0.6], -0.6),
      box(INK, [0.06, 0.3, 0.05], [0.0, -0.18, 0.5], 0.5),
    ],
    lean: [0.3, 0.2, 0],
  }),
  duskLamp: () => ({
    parts: [
      plate(
        '#ffe9a0',
        [
          ...arc(0.68, 0.9, TAU - 0.9, 22),
          ...arc(0.56, -1.13, -TAU + 1.13, 20).map(([x, y]): Point => [x + 0.19, y]),
        ],
        0.18,
        [0, 0],
        0.3,
        [0.1, 0.35, 0.4],
      ),
      plate(IVORY, star(5, 0.3, 0.13), 0.12, [0.36, 0.14, 0.04], 0, LAMP),
    ],
  }),
  fusePeg: () => ({
    parts: [
      ball(INK, 0.52, [0, -0.14]),
      rod(BRASS, 0.17, 0.2, [0.3, 0.32], -0.76),
      cord(
        IVORY,
        [
          [0.32, 0.36],
          [0.44, 0.56],
          [0.62, 0.58],
          [0.72, 0.68],
        ],
        0.055,
      ),
      plate('#ffe27a', star(6, 0.26, 0.11), 0.06, [0.74, 0.72, 0.02], 0, LAMP),
      ball('#8f95ab', 0.09, [-0.2, 0.06, 0.4]),
    ],
  }),
  twoFacedPeg: () => ({
    parts: [
      disc(IVORY, 0.72, 0.06, [0, 0]),
      half(BLUE, 0.58, true, 0.14),
      half('#c2202c', 0.58, false, 0.14),
      ball(IVORY, 0.11, [-0.23, 0.16, 0.18]),
      ball(IVORY, 0.11, [0.23, 0.16, 0.18]),
      hoop(IVORY, 0.3, 0.055, [0, -0.06, 0.18], 2.2, Math.PI + 0.47),
    ],
  }),
  aegisPeg: () => ({
    parts: [
      plate(IVORY, SHIELD, 0.12, [0, 0]),
      plate(BLUE, scaled(SHIELD, 0.76), 0.2, [0, 0]),
      box(IVORY, [0.13, 0.32, 0.1], [-0.17, -0.06, 0.26], 0.75),
      box(IVORY, [0.13, 0.6, 0.1], [0.1, 0.04, 0.26], -0.62),
    ],
  }),
  fastPassPeg: () => ({
    parts: [-0.34, 0.24].map((x, i) =>
      plate(
        i ? IVORY : GOLD,
        [
          [x - 0.24, 0.6],
          [x + 0.04, 0.6],
          [x + 0.46, 0],
          [x + 0.04, -0.6],
          [x - 0.24, -0.6],
          [x + 0.18, 0],
        ],
        0.18,
        [0, 0],
      ),
    ),
  }),
  skeletonKeyPeg: () => ({
    parts: [
      hoop(GOLD, 0.29, 0.14, [0, 0.46], TAU, 0, [0.4, 0.28, 0.3]),
      rod(GOLD, 0.13, 0.96, [0, -0.24], 0, [0.4, 0.28, 0.3]),
      box(GOLD, [0.44, 0.2, 0.2], [0.22, -0.64]),
      box(GOLD, [0.34, 0.17, 0.2], [0.18, -0.3]),
    ],
    lean: [0, 0, 0.6],
  }),
  gyroscopePeg: () => ({
    parts: [
      hoop(IVORY, 0.66, 0.07, [0, 0]),
      paint(new THREE.TorusGeometry(0.56, 0.06, 8, 32).rotateX(1.25).rotateZ(0.35), BLUE, ENAMEL),
      paint(coin(0.36, 0.1).rotateX(1.1).rotateZ(0.35), GOLD, [0.5, 0.3, 0.25]),
      rod(IVORY, 0.05, 1.3, [0, 0], 0.35, ENAMEL),
    ],
  }),
  shadowPeg: () => ({
    parts: [
      plate('#ffe9a0', star(12, 0.74, 0.5), 0.04, [0, 0], 0, LAMP),
      disc(VIOLET, 0.52, 0.05, [0, 0, 0.09], LAMP),
      disc('#0b0a12', 0.45, 0.07, [0.05, 0.04, 0.14], [0, 0.8, 0]),
    ],
  }),
  monolith: () => ({
    parts: [
      box(INK, [0.62, 1.3, 0.3], [0, 0.14]),
      box(GOLD, [0.07, 0.8, 0.04], [-0.12, 0.2, 0.16]),
      box(GOLD, [0.07, 0.5, 0.04], [0.12, 0.06, 0.16]),
      box(IVORY, [1.02, 0.2, 0.44], [0, -0.6]),
    ],
  }),
  ouroboros: () => {
    const scale = '#7fe3a6';
    return {
      parts: [
        hoop(scale, 0.52, 0.14, [0, 0], 4.9, 1.95),
        put(new THREE.ConeGeometry(0.14, 0.42, 10), [0.43, 0.38], 0.78, scale, ENAMEL),
        put(
          new THREE.SphereGeometry(0.24, 14, 10).scale(1.25, 0.9, 0.8),
          [0, 0.54, 0.04],
          -0.25,
          scale,
          ENAMEL,
        ),
        ball(INK, 0.06, [-0.02, 0.66, 0.2]),
        ball(INK, 0.06, [0.05, 0.47, 0.22]),
      ],
    };
  },
  debtCollector: () => ({
    parts: [
      cord(
        STEEL,
        [
          [0, 0.8],
          [0, 0.36],
          [0.02, 0.14],
          [0.34, -0.08],
          [0.32, -0.46],
          [0, -0.62],
          [-0.34, -0.46],
          [-0.42, -0.16],
        ],
        0.14,
        false,
        METAL,
      ),
      put(new THREE.ConeGeometry(0.17, 0.32, 10), [-0.42, -0.04], 0.1, STEEL, METAL),
      hoop(STEEL, 0.15, 0.07, [0, 0.86], TAU, 0, METAL),
      disc(GOLD, 0.29, 0.07, [-0.02, -0.24, 0.05]),
    ],
    pivot: [0, 0.9, 0],
  }),
  conductorPeg: () => ({
    parts: [
      ball(IVORY, 0.2, [0, 0]),
      wave(GOLD, 0.42, 0),
      wave(GOLD, 0.42, Math.PI),
      wave(IVORY, 0.7, 0),
      wave(IVORY, 0.7, Math.PI),
    ],
  }),

  // Score: on a blue circle, so gold, ivory, red and ink.
  scalingCore: () => ({
    parts: [
      box(IVORY, [0.3, 0.44, 0.3], [-0.4, -0.32]),
      box(GOLD, [0.3, 0.8, 0.3], [0, -0.14]),
      box(RED, [0.3, 1.16, 0.3], [0.4, 0.04]),
    ],
    pivot: [0, -0.54, 0],
  }),
  stitchPair: () => ({
    parts: [
      put(new THREE.ConeGeometry(0.08, 1.5, 10), [0, 0], 2.36, STEEL, METAL),
      hoop(STEEL, 0.13, 0.05, [-0.56, 0.56], TAU, 0, METAL),
      cord(
        RED,
        [
          [-0.56, 0.56, 0.1],
          [-0.2, 0.62, 0.1],
          [0.12, 0.36, 0.1],
          [0.5, 0.56, 0.1],
          [0.62, 0.2, 0.1],
          [0.36, 0.02, 0.1],
        ],
        0.07,
      ),
      cord(
        RED,
        [
          [-0.56, 0.56, 0.1],
          [-0.7, 0.2, 0.1],
          [-0.42, -0.1, 0.1],
          [-0.6, -0.44, 0.1],
        ],
        0.07,
      ),
    ],
  }),
  escrowPeg: () => ({
    parts: [
      box(GOLD, [1, 0.78, 0.34], [0, -0.26]),
      hoop(STEEL, 0.31, 0.09, [0, 0.26], Math.PI, 0, METAL),
      rod(STEEL, 0.09, 0.2, [-0.31, 0.18]),
      rod(STEEL, 0.09, 0.2, [0.31, 0.18]),
      disc(INK, 0.14, 0.03, [0, -0.18, 0.18]),
      box(INK, [0.11, 0.3, 0.06], [0, -0.36, 0.17]),
    ],
  }),
  bankShot: () => ({
    parts: [
      box('#35b56a', [0.22, 1.36, 0.34], [0.56, 0]),
      box(IVORY, [0.1, 1.36, 0.4], [0.7, 0]),
      box(GOLD, [0.9, 0.09, 0.08], [0.06, 0.28], -0.62),
      box(GOLD, [0.5, 0.09, 0.08], [0.24, -0.16], 0.62),
      ball(RED, 0.24, [-0.18, -0.42]),
    ],
  }),
  abacusPeg: () => ({
    parts: [
      box(BRASS, [1.4, 0.13, 0.24], [0, 0.58]),
      box(BRASS, [1.4, 0.13, 0.24], [0, -0.58]),
      box(BRASS, [0.13, 1.28, 0.24], [-0.66, 0]),
      box(BRASS, [0.13, 1.28, 0.24], [0.66, 0]),
      ...[0.32, 0, -0.32].flatMap((y, row) => [
        rod(STEEL, 0.03, 1.2, [0, y], Math.PI / 2),
        ...[-0.42, -0.16, 0.42].map((x) =>
          put(
            new THREE.SphereGeometry(0.15, 10, 8).scale(0.85, 1, 1),
            [row === 1 ? -x : x, y],
            0,
            [RED, IVORY, RED][row]!,
            ENAMEL,
          ),
        ),
      ]),
    ],
  }),
  tallyPeg: () => ({
    parts: [
      ...[-0.48, -0.16, 0.16, 0.48].map((x) => rod(IVORY, 0.085, 1.2, [x, 0], 0, ENAMEL)),
      rod(RED, 0.095, 1.6, [0, 0, 0.14], -1.05, ENAMEL),
    ],
  }),
  plumbBob: () => ({
    parts: [
      rod(IVORY, 0.045, 0.66, [0, 0.5], 0, ENAMEL),
      box(IVORY, [0.7, 0.13, 0.2], [0, 0.84]),
      turned(
        GOLD,
        [
          [0, 0.24],
          [0.13, 0.22],
          [0.15, 0.1],
          [0.38, 0],
          [0.38, -0.2],
          [0.05, -0.84],
          [0, -0.86],
        ],
        [0, 0],
        0,
        METAL,
      ),
    ],
    pivot: [0, 0.84, 0],
  }),
  keystone: () => {
    const stone = (tone: Tone, from: number, to: number, out: number) =>
      plate(tone, [...arc(out, from, to, 4), ...arc(0.4, to, from, 4)], 0.24, [0, -0.3]);
    return {
      parts: [
        stone(IVORY, 0.02, 0.6, 0.82),
        stone(IVORY, 0.7, 1.24, 0.82),
        stone(GOLD, 1.32, 1.82, 1),
        stone(IVORY, 1.9, 2.44, 0.82),
        stone(IVORY, 2.54, 3.12, 0.82),
      ],
    };
  },
  ballast: () => ({
    parts: [
      turned(
        INK,
        [
          [0, -0.6],
          [0.64, -0.6],
          [0.7, -0.5],
          [0.5, 0.24],
          [0.4, 0.32],
          [0, 0.32],
        ],
        [0, 0],
      ),
      hoop(BRASS, 0.24, 0.085, [0, 0.42], TAU, 0, METAL),
      tip(IVORY, 0.27, [0, -0.2, 0.62], -Math.PI / 2),
    ],
  }),
  echoChamber: () => ({
    parts: [
      turned(
        GOLD,
        [
          [0.1, 0.62],
          [0.13, 0.2],
          [0.26, -0.08],
          [0.56, -0.26],
          [0.52, -0.28],
          [0.2, -0.12],
          [0.05, 0.2],
        ],
        [-0.12, 0],
        Math.PI / 2,
        METAL,
      ),
      wave(IVORY, 0.4, 0, 0.06),
      wave(VIOLET, 0.66, 0, 0.06),
    ],
  }),
  relay: () => ({
    parts: [
      plate(
        GOLD,
        [
          [0.16, 0.74],
          [-0.36, -0.06],
          [-0.04, -0.06],
          [-0.18, -0.74],
          [0.36, 0.14],
          [0.04, 0.14],
        ],
        0.18,
        [0, 0],
        0,
        [0.2, 0.3, 0.4],
      ),
      ball(IVORY, 0.17, [-0.62, 0, 0.1]),
      ball(IVORY, 0.17, [0.62, 0, 0.1]),
    ],
  }),
  tracingPeg: () => ({
    parts: [
      box(GOLD, [0.8, 0.96, 0.06], [0.18, 0.16, -0.08]),
      box(IVORY, [0.8, 0.96, 0.06], [-0.18, -0.16, 0.08]),
      hoop(RED, 0.2, 0.05, [-0.18, 0, 0.13]),
      box(INK, [0.5, 0.08, 0.04], [-0.18, -0.38, 0.12]),
    ],
  }),
  mirrorPeg: () => ({
    parts: [
      paint(
        new THREE.TorusGeometry(0.44, 0.12, 8, 30).scale(0.86, 1.15, 1).translate(0, 0.26, 0),
        GOLD,
        METAL,
      ),
      paint(
        coin(0.42, 0.05).scale(0.86, 1.15, 1).translate(0, 0.26, 0),
        '#c9b0ff',
        [0.2, 0.08, 0.3],
      ),
      box('#ffffff', [0.1, 0.5, 0.03], [-0.1, 0.36, 0.06], -0.7),
      box('#ffffff', [0.06, 0.34, 0.03], [0.1, 0.22, 0.06], -0.7),
      turned(
        GOLD,
        [
          [0, 0],
          [0.1, 0],
          [0.16, -0.16],
          [0.09, -0.3],
          [0.2, -0.46],
          [0, -0.5],
        ],
        [0, -0.32],
        0,
        METAL,
      ),
    ],
    lean: [0, 0, -0.25],
  }),
  crucible: () => ({
    parts: [
      turned(
        '#3a3036',
        [
          [0, -0.5],
          [0.34, -0.48],
          [0.56, 0.3],
          [0.62, 0.34],
          [0.56, 0.4],
          [0.48, 0.3],
          [0, 0.16],
        ],
        [0.08, 0.06],
        0.62,
      ),
      put(new THREE.CylinderGeometry(0.5, 0.48, 0.06, 20), [-0.11, 0.33], 0.62, '#ffa726', LAMP),
      cord(
        '#ffa726',
        [
          [-0.5, 0.12, 0.05],
          [-0.62, 0.02, 0.05],
          [-0.66, -0.24, 0.05],
          [-0.66, -0.56, 0.05],
        ],
        0.1,
        false,
        LAMP,
      ),
    ],
    lean: [0.45, 0, 0],
  }),
  sugarPeg: () => ({
    parts: [
      box('#ffffff', [0.8, 0.8, 0.8], [0, 0.12]),
      box('#ffe3ea', [0.26, 0.26, 0.26], [-0.6, -0.42, 0.3], 0.3),
      box('#ffe3ea', [0.2, 0.2, 0.2], [0.42, -0.56, 0.4], 0.6),
    ],
    lean: [0.5, -0.6, 0],
  }),
  quotientPeg: () => ({
    parts: [
      box(IVORY, [1.3, 0.25, 0.24], [0, 0]),
      ball(GOLD, 0.21, [0, 0.46]),
      ball(GOLD, 0.21, [0, -0.46]),
    ],
  }),
  bellows: () => ({
    parts: [
      ...[-0.16, 0.12, 0.4].map((x, i) =>
        box(i % 2 ? '#b32a34' : RED, [0.3, 0.44 + i * 0.26, 0.36], [x, 0]),
      ),
      box('#c98a4b', [1.24, 0.13, 0.46], [0.2, 0.36], 0.32),
      box('#c98a4b', [1.24, 0.13, 0.46], [0.2, -0.36], -0.32),
      put(new THREE.CylinderGeometry(0.07, 0.17, 0.5, 12), [-0.6, 0], Math.PI / 2, BRASS, METAL),
    ],
  }),
  pendulumWeight: () => ({
    parts: [
      box(IVORY, [0.9, 0.13, 0.2], [0, 0.84]),
      rod(STEEL, 0.05, 1, [0, 0.34]),
      disc(GOLD, 0.42, 0.12, [0, -0.36], METAL),
      disc(RED, 0.2, 0.06, [0, -0.36, 0.1]),
    ],
    pivot: [0, 0.84, 0],
  }),
  inheritancePeg: () => ({
    parts: [
      rod(IVORY, 0.07, 0.6, [0, 0.3], 0, ENAMEL),
      rod(IVORY, 0.07, 0.74, [-0.26, -0.2], -0.8, ENAMEL),
      rod(IVORY, 0.07, 0.74, [0.26, -0.2], 0.8, ENAMEL),
      ball(GOLD, 0.29, [0, 0.52]),
      ball(RED, 0.23, [-0.54, -0.46]),
      ball(RED, 0.23, [0.54, -0.46]),
    ],
  }),
  equalizerPeg: () => ({
    parts: [box(IVORY, [1.2, 0.3, 0.26], [0, 0.28]), box(GOLD, [1.2, 0.3, 0.26], [0, -0.28])],
  }),
  vampirePeg: () => ({
    parts: [
      plate(
        '#b81f2e',
        [
          [-0.72, 0.3],
          [-0.36, 0.56],
          [0, 0.44],
          [0.36, 0.56],
          [0.72, 0.3],
          [0.4, 0.12],
          [-0.4, 0.12],
        ],
        0.14,
        [0, 0],
      ),
      ...[-0.34, 0.34].map((x) =>
        put(new THREE.ConeGeometry(0.2, 0.74, 14), [x, -0.12, 0.1], Math.PI, '#ffffff', ENAMEL),
      ),
      ball(RED, 0.13, [0.34, -0.62, 0.1]),
    ],
  }),
  stencilPeg: () => {
    const sheet = new THREE.Shape(
      [
        [-0.62, -0.62],
        [0.62, -0.62],
        [0.62, 0.62],
        [-0.62, 0.62],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
    sheet.holes.push(new THREE.Path(star(5, 0.46, 0.2).map(([x, y]) => new THREE.Vector2(x, y))));
    return {
      parts: [
        paint(new THREE.ExtrudeGeometry(sheet, { depth: 0.12, bevelEnabled: false }), GOLD, ENAMEL),
        box(INK, [1.16, 1.16, 0.03], [0, 0]),
      ],
      lean: [0, 0, 0.16],
    };
  },
  badPressPeg: () => ({
    parts: [
      box(INK, [1.3, 0.2, 0.4], [0, -0.62]),
      box(INK, [0.14, 1.2, 0.2], [-0.56, 0]),
      box(INK, [0.14, 1.2, 0.2], [0.56, 0]),
      box(BRASS, [1.3, 0.18, 0.3], [0, 0.6]),
      rod(STEEL, 0.1, 0.7, [0, 0.4]),
      box(STEEL, [0.86, 0.16, 0.36], [0, 0.02]),
      box(IVORY, [0.8, 0.18, 0.42], [0, -0.4]),
      rod(RED, 0.07, 0.8, [0, 0.84], Math.PI / 2, ENAMEL),
    ],
  }),
  wetPaintPeg: () => ({
    parts: [
      rod('#c98a4b', 0.11, 0.7, [0, 0.56], 0, ENAMEL),
      box(STEEL, [0.56, 0.26, 0.24], [0, 0.12]),
      box(RED, [0.54, 0.42, 0.22], [0, -0.2]),
      ball(RED, 0.15, [-0.14, -0.44]),
      ball(RED, 0.11, [0.12, -0.72]),
    ],
    lean: [0, 0, -0.35],
  }),
  compoundPeg: () => ({
    parts: [
      hoop(GOLD, 0.6, 0.095, [0, 0], 4.9, 1.1),
      tip(GOLD, 0.27, [0.56, -0.1, -0.05], 1.5),
      box(IVORY, [0.62, 0.17, 0.2], [0, 0]),
      box(IVORY, [0.17, 0.62, 0.2], [0, 0]),
    ],
  }),

  // Cash: on a yellow square, so ink, ivory, red and green.
  ledgerPeg: () => ({
    parts: [
      box('#8c2b20', [1.44, 1.08, 0.08], [0, 0, -0.06]),
      ...[-1, 1].flatMap((side) => {
        const page = (g: THREE.BufferGeometry, tone: Tone) =>
          paint(g.rotateY(-side * 0.22).translate(side * 0.33, 0, 0.1), tone, ENAMEL);
        return [
          page(new THREE.BoxGeometry(0.64, 0.94, 0.08), IVORY),
          ...[0.26, 0.04, -0.18].map((y) =>
            page(
              new THREE.BoxGeometry(0.42, 0.07, 0.03).translate(0, y, 0.05),
              side > 0 ? '#1e8a4c' : INK,
            ),
          ),
        ];
      }),
    ],
  }),
  tollPeg: () => ({
    parts: [
      box(INK, [1.2, 0.56, 0.5], [0, -0.42]),
      box(IVORY, [1.3, 0.12, 0.56], [0, -0.12]),
      box(RED, [0.7, 0.14, 0.04], [0, -0.44, 0.26]),
      disc('#fff0c4', 0.42, 0.08, [0, 0.36]),
      hoop('#8a5a10', 0.38, 0.05, [0, 0.36, 0.05]),
    ],
  }),

  // Move: on a black diamond, so anything bright.
  brassBumper: () => ({
    parts: [
      turned(
        GOLD,
        [
          [0, 0.08],
          [0.26, 0.02],
          [0.52, -0.2],
          [0.62, -0.46],
          [0, -0.46],
        ],
        [0, 0],
        0,
        METAL,
      ),
      box(STEEL, [1.44, 0.14, 0.5], [0, -0.52]),
      ball(IVORY, 0.21, [0, 0.32]),
      tip(TEAL, 0.22, [0, 0.72, -0.05], Math.PI / 2),
    ],
    pivot: [0, -0.58, 0],
  }),
  chiralBumper: () => ({
    parts: [
      ball(IVORY, 0.32, [0, 0]),
      box(IVORY, [1, 0.15, 0.14], [0, 0]),
      tip(IVORY, 0.32, [0.58, 0, -0.05], 0),
      tip(IVORY, 0.32, [-0.58, 0, -0.05], Math.PI),
    ],
  }),
  inverterGate: () => ({
    parts: [
      disc(IVORY, 0.7, 0.06, [0, 0]),
      ...[0, Math.PI].flatMap((back) =>
        [half(BLUE, 0.56, true, 0.08), half(RED, 0.56, false, 0.08)].map((g) =>
          g.translate(0, 0, 0.02).rotateY(back),
        ),
      ),
    ],
  }),
  vaneMagnet: () => ({
    parts: [
      box(IVORY, [1.1, 0.17, 0.16], [-0.06, 0]),
      tip(IVORY, 0.4, [0.52, 0, -0.05], 0),
      ...[-0.6, -0.34].map((x) =>
        plate(
          TEAL,
          [
            [x + 0.16, 0],
            [x - 0.1, 0.34],
            [x - 0.32, 0.34],
            [x - 0.08, 0],
            [x - 0.32, -0.34],
            [x - 0.1, -0.34],
          ],
          0.1,
          [0, 0, 0.04],
        ),
      ),
      ball(GOLD, 0.16, [0.04, 0, 0.1]),
    ],
  }),
  turnstile: () => ({
    parts: [
      ...[0, 1, 2].flatMap((i) => {
        const a = Math.PI / 2 + (i * TAU) / 3;
        return [
          rod(IVORY, 0.09, 0.62, [Math.cos(a) * 0.36, Math.sin(a) * 0.36], a - Math.PI / 2, ENAMEL),
          ball(TEAL, 0.18, [Math.cos(a) * 0.68, Math.sin(a) * 0.68]),
        ];
      }),
      disc(GOLD, 0.24, 0.14, [0, 0, 0.04], METAL),
    ],
  }),
  wormholePair: () => ({
    parts: [
      ...(
        [
          [-0.44, TEAL],
          [0.44, VIOLET],
        ] as const
      ).flatMap(([x, tone]) => [
        paint(
          new THREE.TorusGeometry(0.4, 0.1, 8, 26).scale(0.62, 1, 1).translate(x, -0.16, 0),
          tone,
          LAMP,
        ),
      ]),
      cord(
        IVORY,
        [
          [-0.44, -0.1, 0.1],
          [-0.34, 0.5, 0.1],
          [0, 0.72, 0.1],
          [0.34, 0.5, 0.1],
          [0.44, -0.1, 0.1],
        ],
        0.065,
      ),
    ],
  }),
  rubberBandPeg: () => ({
    parts: [
      cord(
        RED,
        [
          [-0.6, 0.3],
          [0, 0.17],
          [0.6, 0.3],
          [0.84, 0],
          [0.6, -0.3],
          [0, -0.17],
          [-0.6, -0.3],
          [-0.84, 0],
        ],
        0.09,
        true,
      ),
      ball(IVORY, 0.21, [-0.58, 0]),
      ball(IVORY, 0.21, [0.58, 0]),
    ],
  }),
  vanishingPointPeg: () => ({
    parts: [
      rod(IVORY, 0.075, 1.3, [-0.3, 0], -0.4, ENAMEL),
      rod(IVORY, 0.075, 1.3, [0.3, 0], 0.4, ENAMEL),
      box(TEAL, [1.06, 0.13, 0.12], [0, -0.42]),
      box(TEAL, [0.72, 0.11, 0.12], [0, -0.06]),
      box(TEAL, [0.42, 0.09, 0.12], [0, 0.24]),
      ball(GOLD, 0.14, [0, 0.62], LAMP),
    ],
  }),
};

export const SCULPTS: Record<PartId, () => Sculpt> = { ...FIRST, ...MORE };

/** What a machine does when struck (`machinePose`). */
export type Move =
  | 'flip'
  | 'roll'
  | 'spin'
  | 'third'
  | 'burst'
  | 'wiggle'
  | 'swing'
  | 'rock'
  | 'flare'
  | 'grow'
  | 'dash'
  | 'pulse'
  | 'press'
  | 'spring';

export const MOVES: Record<PartId, Move> = {
  mint: 'flip',
  furnace: 'flare',
  seamMagnet: 'wiggle',
  parityAmplifier: 'pulse',
  splitterPrism: 'dash',
  brassBumper: 'press',
  chiralBumper: 'dash',
  inverterGate: 'flip',
  oneSidedPeg: 'dash',
  chainBell: 'swing',
  ledgerPeg: 'pulse',
  scalingCore: 'grow',
  stitchPair: 'wiggle',
  vaneMagnet: 'swing',
  blackHole: 'spin',
  turnstile: 'third',
  springCup: 'spring',
  escrowPeg: 'wiggle',
  bankShot: 'dash',
  abacusPeg: 'wiggle',
  tallyPeg: 'grow',
  plumbBob: 'swing',
  keystone: 'press',
  ballast: 'press',
  emberPeg: 'pulse',
  climber: 'grow',
  lantern: 'swing',
  evenPeg: 'roll',
  oddPeg: 'roll',
  mobiusKnot: 'spin',
  antipode: 'spin',
  glassPeg: 'wiggle',
  duskLamp: 'wiggle',
  fusePeg: 'pulse',
  echoChamber: 'dash',
  relay: 'flare',
  tracingPeg: 'pulse',
  mirrorPeg: 'wiggle',
  crucible: 'rock',
  sugarPeg: 'press',
  tollPeg: 'press',
  twoFacedPeg: 'flip',
  wormholePair: 'pulse',
  aegisPeg: 'pulse',
  fastPassPeg: 'dash',
  skeletonKeyPeg: 'swing',
  gyroscopePeg: 'spin',
  quotientPeg: 'spin',
  jackpotPeg: 'rock',
  shadowPeg: 'spin',
  monolith: 'grow',
  ouroboros: 'spin',
  bellows: 'press',
  debtCollector: 'swing',
  pendulumWeight: 'swing',
  inheritancePeg: 'pulse',
  equalizerPeg: 'dash',
  vampirePeg: 'press',
  conductorPeg: 'pulse',
  rubberBandPeg: 'dash',
  stencilPeg: 'wiggle',
  badPressPeg: 'press',
  supernovaPeg: 'burst',
  wetPaintPeg: 'swing',
  vanishingPointPeg: 'grow',
  compoundPeg: 'spin',
};
