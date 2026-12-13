import { PegInstances } from '../pegInstances.ts';
import * as THREE from 'three';
import { PEG_FINISH, type PegFinish } from '../pegFinish.ts';
import type { HazardId, PartId } from '../../core/index.ts';

export type PegIconId = PartId | HazardId;

/**
 * Single-draw-call GPU instanced horological icon medallions mounted atop every upgraded peg and
 * hazard crown. Renders all parts and hazards into a 10×10 procedural CanvasTexture atlas
 * (128×128 px per vector emblem) with recessed dark backing + luminous ivory engraving so every
 * peg type reads at a glance over any jewel colour.
 */
export interface PegIcons {
  readonly mesh: THREE.InstancedMesh;
  /** Position and orient a peg's cap emblem, or hide it when `icon` is null. */
  set(
    id: number,
    icon: PegIconId | null,
    position: THREE.Vector3,
    tilt: THREE.Quaternion,
    scale: number,
    spinRad?: number,
    squash?: THREE.Matrix4,
    lustre?: boolean,
    rank?: number,
    stroke?: number,
  ): void;
  flush(): void;
  update(dt: number, still: boolean): void;
}

const GRID = 10;
const CELL = 128;

const ICON_ORDER: readonly PegIconId[] = [
  'mint',
  'furnace',
  'seamMagnet',
  'parityAmplifier',
  'splitterPrism',
  'brassBumper',
  'chiralBumper',
  'inverterGate',
  'oneSidedPeg',
  'chainBell',
  'ledgerPeg',
  'scalingCore',
  'stitchPair',
  'vaneMagnet',
  'blackHole',
  'turnstile',
  'springCup',
  'escrowPeg',
  'bankShot',
  'abacusPeg',
  'tallyPeg',
  'plumbBob',
  'keystone',
  'ballast',
  'emberPeg',
  'climber',
  'lantern',
  'evenPeg',
  'oddPeg',
  'mobiusKnot',
  'antipode',
  'glassPeg',
  'duskLamp',
  'fusePeg',
  'echoChamber',
  'relay',
  'tracingPeg',
  'mirrorPeg',
  'crucible',
  'sugarPeg',
  'tollPeg',
  'twoFacedPeg',
  'wormholePair',
  'quotientPeg',
  'jackpotPeg',
  'shadowPeg',
  'monolith',
  'ouroboros',
  'bellows',
  'debtCollector',
  'pendulumWeight',
  'inheritancePeg',
  'equalizerPeg',
  'vampirePeg',
  'conductorPeg',
  'compoundPeg',

  'rift',
  'toll',
  'wetInk',
  'crowdGate',
  'shutter',
  'counterweight',
  'rustPeg',
  'leechPeg',
];

const ICON_INDEX: Record<PegIconId, number> = Object.fromEntries(
  ICON_ORDER.map((id, index) => [id, index]),
) as Record<PegIconId, number>;

// Bake the moving parts once. A strike changes only an instance's atlas address.
const STROKES = 7;
const MECHANISMS: readonly PegIconId[] = ['springCup', 'furnace', 'abacusPeg'];
const COLLARS = ICON_ORDER.length + STROKES * MECHANISMS.length;
type DrawFn = (c: CanvasRenderingContext2D, travel: number) => void;

/** Ivory engraving, and the accent inks that say what a part does at a glance. */
const IVORY = '#fbfdff';
const INK = {
  cash: '#ffd36b', // money in
  gold: '#f2c14e', // brass, banks, pots
  mult: '#ff6a4d', // mult (red)
  chips: '#5aa9ff', // PLONKS (blue)
  blue: '#3f8cff', // blue face
  red: '#ff5a3c', // red face
  move: '#35d0c0', // kicks, warps, motion
  copy: '#c58bff', // copies and echoes
  night: '#8f9bff', // dark and night
  heat: '#ff9a2e', // fire and heat
  hazard: '#ff3b30', // takes
  shadow: '#151820', // cut-outs
} as const;

const text = (c: CanvasRenderingContext2D, label: string, size = 46, y = 2): void => {
  c.font = `800 ${size}px "EB Garamond Variable", Georgia, serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeText(label, 0, y);
  c.fillText(label, 0, y);
};

const line = (
  c: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void => {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
};

const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

const ring = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.stroke();
};

const poly = (c: CanvasRenderingContext2D, points: readonly number[], fill = true): void => {
  c.beginPath();
  c.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  if (fill) c.fill();
  else c.stroke();
};

const arrowHead = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size = 13,
): void => {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-size, -size * 0.65);
  c.lineTo(-size, size * 0.65);
  c.closePath();
  c.fill();
  c.restore();
};

/** Paint in an accent ink (fill and stroke), run `draw`, then return to ivory. */
const tint = (c: CanvasRenderingContext2D, colour: string, draw: () => void): void => {
  c.save();
  c.fillStyle = colour;
  c.strokeStyle = colour;
  draw();
  c.restore();
};

/** A curved arrow along a circle of radius `r` from `a0` to `a1` (radians), head at `a1`. */
const arcArrow = (
  c: CanvasRenderingContext2D,
  r: number,
  a0: number,
  a1: number,
  head = 12,
): void => {
  c.beginPath();
  c.arc(0, 0, r, a0, a1, a1 < a0);
  c.stroke();
  const dir = a1 < a0 ? -1 : 1;
  arrowHead(c, Math.cos(a1) * r, Math.sin(a1) * r, a1 + (dir * Math.PI) / 2, head);
};

/** A die face with the given pips (−1..1 grid). */
const die = (c: CanvasRenderingContext2D, pips: readonly (readonly [number, number])[]): void => {
  c.beginPath();
  c.roundRect(-24, -24, 48, 48, 9);
  c.fill();
  c.fillStyle = INK.shadow;
  for (const [x, y] of pips) dot(c, x * 13, y * 13, 5.5);
};

/**
 * Every part and hazard as a distinct pictogram (coordinate space −44..+44): a real object where
 * one fits, with an accent ink for what it does (gold cash, banks, red mult, blue PLONKS,
 * teal motion, violet copies, orange heat, red-black hazards). No two share a silhouette.
 */
const DRAWERS: Record<PegIconId, DrawFn> = {
  mint: (c) => {
    // A struck coin: gold rim, $ in the middle.
    tint(c, INK.cash, () => dot(c, 0, 0, 30));
    c.fillStyle = INK.shadow;
    dot(c, 0, 0, 23);
    c.fillStyle = IVORY;
    c.lineWidth = 3;
    text(c, '$', 46, 3);
  },
  furnace: (c, travel) => {
    c.shadowColor = '#ff7022';
    c.shadowBlur = travel * 18;
    // A tall flame with a hot core.
    tint(c, travel > 0.55 ? '#ffda49' : INK.heat, () => {
      c.beginPath();
      c.moveTo(-travel * 9, -36 - 7 * travel);
      c.bezierCurveTo(24, -12, 30, 10, 17, 27);
      c.quadraticCurveTo(6, 37, 0, 33);
      c.quadraticCurveTo(-6, 37, -17, 27);
      c.bezierCurveTo(-30 - 10 * travel, 10, -24, -12, -travel * 9, -36 - 7 * travel);
      c.fill();
    });
    c.beginPath();
    c.moveTo(travel * 6, -6 - travel * 20);
    c.bezierCurveTo(11 + 9 * travel, 6, 12, 19, 0, 26);
    c.bezierCurveTo(-12, 19, -11, 6, travel * 6, -6 - travel * 20);
    c.fill();
  },
  seamMagnet: (c) => {
    // Horseshoe magnet: red body, ivory pole tips, field lines between them.
    tint(c, INK.mult, () => {
      c.lineWidth = 12;
      c.beginPath();
      c.arc(0, -6, 20, Math.PI, 0, false);
      c.lineTo(20, 14);
      c.moveTo(-20, -6);
      c.lineTo(-20, 14);
      c.stroke();
    });
    c.fillRect(-26.5, 14, 13, 12);
    c.fillRect(13.5, 14, 13, 12);
    c.lineWidth = 3;
    c.setLineDash([4, 5]);
    c.beginPath();
    c.arc(0, 24, 9, Math.PI, 0, true);
    c.stroke();
    c.setLineDash([]);
  },
  parityAmplifier: (c) => {
    // A coin turning over (blue then red) with ×2 under it.
    tint(c, INK.blue, () => {
      c.beginPath();
      c.ellipse(-9, -12, 10, 15, 0, Math.PI / 2, (Math.PI * 3) / 2);
      c.fill();
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.ellipse(9, -12, 10, 15, 0, -Math.PI / 2, Math.PI / 2);
      c.fill();
    });
    c.lineWidth = 3;
    text(c, '×2', 30, 22);
  },
  splitterPrism: (c) => {
    // A prism splitting one ray into a blue and a red one.
    c.lineWidth = 5;
    line(c, -38, 2, -12, 2);
    poly(c, [0, -26, 22, 18, -22, 18]);
    c.lineWidth = 6;
    tint(c, INK.blue, () => line(c, 14, -2, 38, -18));
    tint(c, INK.red, () => line(c, 16, 6, 38, 20));
  },
  brassBumper: (c) => {
    // A brass dome with a ball bouncing straight up off it.
    tint(c, INK.gold, () => {
      c.beginPath();
      c.arc(0, 28, 26, Math.PI, 0);
      c.fill();
    });
    dot(c, 0, -2, 7);
    c.lineWidth = 5;
    line(c, 0, -12, 0, -24);
    arrowHead(c, 0, -34, -Math.PI / 2, 11);
  },
  chiralBumper: (c) => {
    // A split bumper: blue kicks left, red kicks right.
    tint(c, INK.blue, () => {
      c.beginPath();
      c.arc(0, 0, 18, Math.PI / 2, (Math.PI * 3) / 2);
      c.fill();
      arrowHead(c, -40, 0, Math.PI, 14);
      c.lineWidth = 6;
      line(c, -20, 0, -28, 0);
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.arc(0, 0, 18, -Math.PI / 2, Math.PI / 2);
      c.fill();
      arrowHead(c, 40, 0, 0, 14);
      c.lineWidth = 6;
      line(c, 20, 0, 28, 0);
    });
  },
  inverterGate: (c) => {
    // A coin, half blue half red, with a half-turn arrow over it.
    tint(c, INK.blue, () => {
      c.beginPath();
      c.arc(0, 6, 16, Math.PI / 2, (Math.PI * 3) / 2);
      c.fill();
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.arc(0, 6, 16, -Math.PI / 2, Math.PI / 2);
      c.fill();
    });
    c.lineWidth = 5;
    arcArrow(c, 30, Math.PI * 1.15, Math.PI * 1.85, 11);
  },
  oneSidedPeg: (c) => {
    // A wall: the blue PLONK passes through, the red one bounces off.
    c.fillRect(-4, -30, 8, 60);
    tint(c, INK.blue, () => {
      dot(c, -24, -14, 8);
      c.lineWidth = 4;
      c.setLineDash([5, 4]);
      line(c, -14, -14, 26, -14);
      c.setLineDash([]);
      arrowHead(c, 36, -14, 0, 10);
    });
    tint(c, INK.red, () => {
      dot(c, -24, 16, 8);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-14, 16);
      c.lineTo(-8, 16);
      c.lineTo(-20, 30);
      c.stroke();
    });
  },
  chainBell: (c) => {
    // A gold bell with sound lines either side.
    tint(c, INK.gold, () => {
      c.beginPath();
      c.moveTo(-22, 16);
      c.quadraticCurveTo(-20, -22, 0, -24);
      c.quadraticCurveTo(20, -22, 22, 16);
      c.closePath();
      c.fill();
      c.fillRect(-27, 14, 54, 6);
    });
    dot(c, 0, 25, 6);
    c.lineWidth = 4;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(0, -2, 34, s > 0 ? -0.5 : Math.PI - 0.3, s > 0 ? 0.3 : Math.PI + 0.5);
      c.stroke();
    }
  },
  ledgerPeg: (c) => {
    // An open ledger with a green $ on its right page.
    c.beginPath();
    c.moveTo(0, -18);
    c.quadraticCurveTo(-18, -26, -34, -18);
    c.lineTo(-34, 22);
    c.quadraticCurveTo(-18, 14, 0, 22);
    c.quadraticCurveTo(18, 14, 34, 22);
    c.lineTo(34, -18);
    c.quadraticCurveTo(18, -26, 0, -18);
    c.fill();
    c.strokeStyle = INK.shadow;
    c.lineWidth = 2.5;
    line(c, 0, -18, 0, 22);
    for (const y of [-8, 0, 8]) line(c, -27, y, -7, y);
    c.fillStyle = INK.cash;
    c.strokeStyle = INK.cash;
    c.lineWidth = 1;
    text(c, '$', 30, 2);
  },
  scalingCore: (c) => {
    // Rising bars with a red growth arrow over them.
    c.fillRect(-28, 12, 12, 16);
    c.fillRect(-8, 0, 12, 28);
    c.fillRect(12, -12, 12, 40);
    tint(c, INK.mult, () => {
      c.lineWidth = 5;
      line(c, -30, -4, 22, -30);
      arrowHead(c, 32, -35, -0.46, 12);
    });
  },
  stitchPair: (c) => {
    // A needle trailing a blue-to-red stitch.
    c.save();
    c.rotate(-0.7);
    c.beginPath();
    c.ellipse(0, 0, 36, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = INK.shadow;
    c.beginPath();
    c.ellipse(-26, 0, 5, 2, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.lineWidth = 4;
    tint(c, INK.blue, () => {
      c.beginPath();
      c.moveTo(-18, 20);
      c.quadraticCurveTo(-30, 2, -16, -6);
      c.stroke();
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.moveTo(-18, 20);
      c.quadraticCurveTo(0, 34, 14, 24);
      c.stroke();
    });
  },
  vaneMagnet: (c) => {
    // A weathervane arrow with teal fletching (rotated per peg to its facing).
    c.lineWidth = 6;
    line(c, -28, 0, 20, 0);
    arrowHead(c, 36, 0, 0, 18);
    tint(c, INK.move, () => {
      poly(c, [-36, -14, -20, 0, -36, 14, -28, 0]);
      poly(c, [-24, -14, -8, 0, -24, 14, -16, 0]);
    });
  },
  blackHole: (c) => {
    // An accretion disc round a black core, a violet swirl falling in.
    c.save();
    c.scale(1, 0.42);
    c.lineWidth = 9;
    ring(c, 0, 0, 34);
    c.restore();
    tint(c, INK.night, () => {
      c.lineWidth = 4;
      c.beginPath();
      for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        const a = t * Math.PI * 2.2;
        const r = 26 - t * 18;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.stroke();
    });
    c.fillStyle = INK.shadow;
    dot(c, 0, 0, 11);
    c.strokeStyle = IVORY;
    c.lineWidth = 2;
    ring(c, 0, 0, 12);
  },
  turnstile: (c) => {
    // A three-armed rotor with teal swing arrows.
    c.lineWidth = 7;
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
      line(c, 0, 0, Math.cos(a) * 26, Math.sin(a) * 26);
      dot(c, Math.cos(a) * 26, Math.sin(a) * 26, 5);
    }
    dot(c, 0, 0, 8);
    tint(c, INK.move, () => {
      c.lineWidth = 4;
      arcArrow(c, 37, Math.PI * 0.15, Math.PI * 0.6, 10);
      arcArrow(c, 37, Math.PI * 0.85, Math.PI * 0.4, 10);
    });
  },
  springCup: (c, travel) => {
    // A cup on a coiled spring, with a teal launch arrow.
    c.lineWidth = 5;
    c.beginPath();
    const pitch = 8 - travel * 4.5;
    c.moveTo(-14, 30);
    for (let i = 0; i < 4; i++) {
      c.lineTo(14, 30 - (i + 0.5) * pitch);
      c.lineTo(-14, 30 - (i + 1) * pitch);
    }
    c.stroke();
    c.translate(0, 18 * travel);
    c.beginPath();
    c.moveTo(-22, -4);
    c.quadraticCurveTo(0, 12, 22, -4);
    c.lineTo(16, -6);
    c.quadraticCurveTo(0, 6, -16, -6);
    c.fill();
    tint(c, INK.move, () => {
      c.lineWidth = 5;
      line(c, 0, -12, 0, -26);
      arrowHead(c, 0, -38, -Math.PI / 2, 12);
    });
  },
  escrowPeg: (c) => {
    // A gold padlock with a keyhole.
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, -10, 14, Math.PI, 0);
    c.lineTo(14, 0);
    c.moveTo(-14, -10);
    c.lineTo(-14, 0);
    c.stroke();
    tint(c, INK.gold, () => {
      c.beginPath();
      c.roundRect(-22, -2, 44, 32, 5);
      c.fill();
    });
    c.fillStyle = INK.shadow;
    dot(c, 0, 10, 5);
    c.fillRect(-2.5, 10, 5, 12);
  },
  bankShot: (c) => {
    // A cushion on the right; a ball banks off it (teal path).
    c.fillRect(24, -32, 9, 64);
    tint(c, INK.move, () => {
      c.lineWidth = 5;
      c.setLineDash([6, 5]);
      c.beginPath();
      c.moveTo(-26, 26);
      c.lineTo(20, 0);
      c.lineTo(-18, -22);
      c.stroke();
      c.setLineDash([]);
      arrowHead(c, -26, -27, -2.6, 12);
    });
    dot(c, -26, 26, 8);
  },
  abacusPeg: (c, travel) => {
    // An abacus: frame, three rods, beads pushed to one side.
    c.lineWidth = 5;
    c.strokeRect(-32, -26, 64, 52);
    c.lineWidth = 3;
    for (const y of [-12, 0, 12]) line(c, -32, y, 32, y);
    tint(c, INK.chips, () => {
      for (const [y, n] of [
        [-12, 3],
        [0, 1],
        [12, 2],
      ] as const) {
        const slide = Math.max(0, Math.min(1, travel * 1.5 - (y + 12) / 48));
        for (let i = 0; i < n; i++)
          dot(c, -22 + i * 11 + slide * (y === 12 ? 32 : y === 0 ? 22 : 11), y, 5);
      }
    });
    c.fillStyle = IVORY;
    dot(c, 22, -12, 5);
    dot(c, 22, 0, 5);
    dot(c, 12, 0, 5);
  },
  tallyPeg: (c) => {
    // Four tally strokes and a blue gate stroke.
    c.lineWidth = 6;
    for (const x of [-18, -6, 6, 18]) line(c, x, -24, x, 24);
    tint(c, INK.chips, () => {
      c.lineWidth = 7;
      line(c, -30, 18, 30, -18);
    });
  },
  plumbBob: (c) => {
    // A plumb bob on its line, hung from a bar.
    c.lineWidth = 5;
    line(c, -16, -34, 16, -34);
    c.lineWidth = 3;
    line(c, 0, -34, 0, -10);
    tint(c, INK.chips, () => {
      c.beginPath();
      c.moveTo(0, 34);
      c.lineTo(-15, -2);
      c.quadraticCurveTo(0, -18, 15, -2);
      c.closePath();
      c.fill();
    });
  },
  keystone: (c) => {
    // An arch with its gold keystone at the crown.
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 18, 28, Math.PI, 0);
    c.stroke();
    c.fillRect(-36, 16, 12, 16);
    c.fillRect(24, 16, 12, 16);
    tint(c, INK.gold, () => poly(c, [-11, -18, 11, -18, 7, -4, -7, -4]));
  },
  ballast: (c) => {
    // A heavy weight with a handle, and a blue down arrow (+gravity).
    c.lineWidth = 6;
    ring(c, 0, -20, 8);
    c.beginPath();
    c.moveTo(-14, -10);
    c.lineTo(14, -10);
    c.lineTo(24, 22);
    c.lineTo(-24, 22);
    c.closePath();
    c.fill();
    c.fillStyle = INK.shadow;
    c.lineWidth = 1;
    c.font = '800 18px "EB Garamond Variable", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('T', 0, 8);
    tint(c, INK.chips, () => {
      c.lineWidth = 4;
      line(c, 34, -20, 34, 18);
      arrowHead(c, 34, 30, Math.PI / 2, 10);
    });
  },
  emberPeg: (c) => {
    // A glowing coal with sparks rising off it.
    tint(c, INK.heat, () => {
      c.beginPath();
      c.ellipse(0, 18, 26, 13, 0, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = INK.mult;
    c.beginPath();
    c.ellipse(-4, 16, 12, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = IVORY;
    dot(c, -14, -6, 4);
    dot(c, 4, -18, 5);
    dot(c, 16, -4, 3.5);
    dot(c, -2, -32, 3);
  },
  climber: (c) => {
    // A ladder with a red up arrow beside it.
    c.lineWidth = 5;
    line(c, -22, -30, -22, 30);
    line(c, 0, -30, 0, 30);
    c.lineWidth = 4;
    for (const y of [-20, -6, 8, 22]) line(c, -22, y, 0, y);
    tint(c, INK.mult, () => {
      c.lineWidth = 6;
      line(c, 22, 30, 22, -14);
      arrowHead(c, 22, -30, -Math.PI / 2, 15);
    });
  },
  lantern: (c) => {
    // A hanging lantern with a gold flame behind its glass.
    c.lineWidth = 4;
    ring(c, 0, -30, 5);
    c.fillRect(-16, -24, 32, 7);
    c.fillRect(-18, 22, 36, 8);
    line(c, -14, -17, -14, 22);
    line(c, 14, -17, 14, 22);
    tint(c, INK.gold, () => {
      c.beginPath();
      c.moveTo(0, -10);
      c.quadraticCurveTo(10, 4, 0, 16);
      c.quadraticCurveTo(-10, 4, 0, -10);
      c.fill();
    });
  },
  evenPeg: (c) =>
    // A die showing four: even.
    die(c, [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]),
  oddPeg: (c) =>
    // A die showing three: odd.
    die(c, [
      [-1, -1],
      [0, 0],
      [1, 1],
    ]),
  mobiusKnot: (c) => {
    // A Möbius band: a ribbon with one half-twist, half blue and half red.
    c.lineWidth = 10;
    tint(c, INK.blue, () => {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-14, -22, -38, -18, -36, 0);
      c.bezierCurveTo(-34, 18, -14, 22, 0, 0);
      c.stroke();
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(14, 22, 38, 18, 36, 0);
      c.bezierCurveTo(34, -18, 14, -22, 0, 0);
      c.stroke();
    });
    c.lineWidth = 3;
    line(c, -6, -9, 6, 9);
  },
  antipode: (c) => {
    // A globe with two opposite points joined through its centre.
    c.lineWidth = 5;
    ring(c, 0, 0, 28);
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(0, 0, 12, 28, 0, 0, Math.PI * 2);
    c.stroke();
    line(c, -28, 0, 28, 0);
    c.lineWidth = 3;
    c.setLineDash([4, 4]);
    line(c, -16, -18, 16, 18);
    c.setLineDash([]);
    tint(c, INK.blue, () => dot(c, -17, -19, 7));
    tint(c, INK.red, () => dot(c, 17, 19, 7));
  },
  glassPeg: (c) => {
    // A cut gem with a crack across it.
    tint(c, INK.copy, () => poly(c, [-28, -8, -16, -24, 16, -24, 28, -8, 0, 30]));
    c.lineWidth = 2.5;
    line(c, -28, -8, 28, -8);
    line(c, -8, -24, -12, -8);
    line(c, 8, -24, 12, -8);
    line(c, -12, -8, 0, 30);
    line(c, 12, -8, 0, 30);
    c.strokeStyle = INK.shadow;
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(-20, -16);
    c.lineTo(-6, -2);
    c.lineTo(-12, 8);
    c.lineTo(2, 18);
    c.stroke();
  },
  duskLamp: (c) => {
    // A crescent moon and a star: the last drop of the night.
    tint(c, INK.night, () => {
      c.beginPath();
      c.arc(-4, 2, 26, 0.6, Math.PI * 2 - 0.6);
      c.arc(9, -4, 21, Math.PI * 2 - 0.75, 0.9, true);
      c.closePath();
      c.fill();
    });
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 11 : 4.5;
      const x = 24 + Math.cos(a) * r;
      const y = -18 + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
  },
  fusePeg: (c) => {
    // A round bomb with a lit fuse.
    dot(c, -6, 8, 22);
    c.fillStyle = INK.shadow;
    dot(c, -13, 1, 5);
    c.fillStyle = IVORY;
    c.fillRect(-2, -20, 12, 8);
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(4, -20);
    c.quadraticCurveTo(10, -34, 24, -28);
    c.stroke();
    tint(c, INK.heat, () => {
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r = i % 2 === 0 ? 12 : 5;
        const x = 28 + Math.cos(a) * r;
        const y = -30 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
    });
  },
  echoChamber: (c) => {
    // A horn with violet echoes leaving it.
    poly(c, [-34, -8, -20, -8, 0, -24, 0, 24, -20, 8, -34, 8]);
    tint(c, INK.copy, () => {
      c.lineWidth = 5;
      for (const r of [12, 23, 34]) {
        c.beginPath();
        c.arc(2, 0, r, -0.8, 0.8);
        c.stroke();
      }
    });
  },
  relay: (c) => {
    // A lightning bolt between two contacts.
    tint(c, INK.gold, () => {
      c.beginPath();
      c.moveTo(8, -32);
      c.lineTo(-16, 4);
      c.lineTo(-1, 4);
      c.lineTo(-10, 32);
      c.lineTo(18, -6);
      c.lineTo(2, -6);
      c.closePath();
      c.fill();
    });
    dot(c, -26, -24, 6);
    dot(c, 26, 24, 6);
  },
  tracingPeg: (c) => {
    // Two sheets, the second traced from the first, with an arrow to the right.
    c.lineWidth = 4;
    c.setLineDash([5, 4]);
    c.strokeRect(-6, -20, 30, 38);
    c.setLineDash([]);
    tint(c, INK.copy, () => {
      c.fillRect(-30, -24, 30, 38);
    });
    c.fillStyle = INK.shadow;
    c.fillRect(-25, -16, 20, 3);
    c.fillRect(-25, -8, 20, 3);
    c.fillRect(-25, 0, 14, 3);
    c.fillStyle = IVORY;
    c.lineWidth = 5;
    line(c, -4, 28, 26, 28);
    arrowHead(c, 38, 28, 0, 12);
  },
  mirrorPeg: (c) => {
    // A hand mirror with a violet glass and a glint.
    c.lineWidth = 7;
    line(c, 10, 14, 26, 34);
    c.lineWidth = 6;
    ring(c, -6, -6, 22);
    tint(c, INK.copy, () => dot(c, -6, -6, 18));
    c.lineWidth = 3.5;
    line(c, -16, -12, -6, -22);
    line(c, -14, -2, 2, -18);
  },
  crucible: (c) => {
    // A crucible pouring molten metal.
    c.save();
    c.rotate(-0.35);
    c.beginPath();
    c.moveTo(-24, -20);
    c.lineTo(24, -20);
    c.lineTo(18, 16);
    c.quadraticCurveTo(0, 24, -18, 16);
    c.closePath();
    c.fill();
    c.fillStyle = INK.heat;
    c.fillRect(-20, -20, 40, 7);
    c.restore();
    tint(c, INK.heat, () => {
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(26, -10);
      c.quadraticCurveTo(34, 8, 30, 30);
      c.stroke();
      dot(c, 30, 34, 5);
    });
  },
  sugarPeg: (c) => {
    // A sugar cube in perspective, dissolving into drops.
    poly(c, [-18, -12, 4, -24, 26, -12, 4, 0]);
    tint(c, INK.chips, () => {
      poly(c, [-18, -12, 4, 0, 4, 22, -18, 10]);
    });
    c.fillStyle = '#c7d6ea';
    poly(c, [4, 0, 26, -12, 26, 10, 4, 22]);
    c.fillStyle = INK.chips;
    dot(c, -10, 28, 4);
    dot(c, 14, 30, 3);
  },
  tollPeg: (c) => {
    // A gold coin dropping into a slot: pays cash, costs PLONKS.
    c.fillRect(-28, 14, 56, 8);
    c.fillStyle = INK.shadow;
    c.fillRect(-14, 16, 28, 4);
    tint(c, INK.cash, () => dot(c, 0, -10, 18));
    c.fillStyle = INK.shadow;
    c.lineWidth = 1;
    c.font = '800 24px "EB Garamond Variable", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('$', 0, -9);
  },
  twoFacedPeg: (c) => {
    // A face split down the middle, blue and red.
    tint(c, INK.blue, () => {
      c.beginPath();
      c.arc(0, 0, 28, Math.PI / 2, (Math.PI * 3) / 2);
      c.fill();
    });
    tint(c, INK.red, () => {
      c.beginPath();
      c.arc(0, 0, 28, -Math.PI / 2, Math.PI / 2);
      c.fill();
    });
    c.fillStyle = IVORY;
    dot(c, -11, -7, 5);
    dot(c, 11, -7, 5);
    c.lineWidth = 4;
    c.beginPath();
    c.arc(-10, 10, 8, Math.PI * 0.15, Math.PI * 0.85);
    c.stroke();
    c.beginPath();
    c.arc(10, 16, 8, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  },
  wormholePair: (c) => {
    // Two portals with a teal arc jumping between them.
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(-22, 18, 13, 6, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(22, 18, 13, 6, 0, 0, Math.PI * 2);
    c.stroke();
    tint(c, INK.move, () => {
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-22, 12);
      c.bezierCurveTo(-22, -34, 22, -34, 22, 4);
      c.stroke();
      arrowHead(c, 22, 12, Math.PI / 2, 11);
    });
  },
  quotientPeg: (c) => {
    // A shield bearing a ÷.
    tint(c, INK.move, () => {
      c.beginPath();
      c.moveTo(0, -32);
      c.lineTo(26, -22);
      c.quadraticCurveTo(26, 14, 0, 32);
      c.quadraticCurveTo(-26, 14, -26, -22);
      c.closePath();
      c.fill();
    });
    c.fillRect(-14, -2, 28, 6);
    dot(c, 0, -12, 4.5);
    dot(c, 0, 13, 4.5);
  },
  jackpotPeg: (c) => {
    // A pot heaped with gold coins.
    tint(c, INK.gold, () => {
      dot(c, -10, -12, 9);
      dot(c, 8, -14, 9);
      dot(c, 0, -24, 8);
    });
    c.beginPath();
    c.moveTo(-28, -4);
    c.lineTo(28, -4);
    c.quadraticCurveTo(28, 30, 0, 30);
    c.quadraticCurveTo(-28, 30, -28, -4);
    c.fill();
    c.fillStyle = INK.shadow;
    c.fillRect(-24, 2, 48, 4);
  },
  shadowPeg: (c) => {
    // An eclipse: a dark disc over a violet sun's corona.
    tint(c, INK.night, () => {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        c.lineWidth = 5;
        line(c, Math.cos(a) * 26, Math.sin(a) * 26, Math.cos(a) * 36, Math.sin(a) * 36);
      }
      dot(c, 0, 0, 23);
    });
    c.fillStyle = INK.shadow;
    dot(c, 5, -3, 19);
  },
  monolith: (c) => {
    // A tall standing stone on a plinth, gold seams.
    c.fillRect(-12, -32, 24, 54);
    c.fillRect(-26, 22, 52, 9);
    tint(c, INK.gold, () => {
      c.fillRect(-12, -14, 24, 4);
      c.fillRect(-12, 2, 24, 4);
    });
  },
  ouroboros: (c) => {
    // A snake ring eating its tail.
    tint(c, INK.cash, () => {
      c.lineWidth = 9;
      c.beginPath();
      c.arc(0, 2, 24, -1.1, 4.2);
      c.stroke();
    });
    c.save();
    c.translate(12, -19);
    c.rotate(0.5);
    c.beginPath();
    c.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = INK.shadow;
    dot(c, 3, -2, 2.5);
    c.restore();
  },
  bellows: (c) => {
    // A bellows: two boards, a pleated leather body, a nozzle and a puff.
    c.save();
    c.translate(-6, 0);
    poly(c, [-22, -24, 14, -6, 14, 6, -22, 24]);
    c.fillStyle = INK.shadow;
    for (const t of [0.25, 0.5, 0.75]) {
      const x = -22 + t * 36;
      const h = 24 - t * 18;
      c.fillRect(x - 1.5, -h, 3, h * 2);
    }
    c.fillStyle = IVORY;
    c.fillRect(14, -4, 14, 8);
    c.restore();
    tint(c, INK.move, () => {
      dot(c, 30, -8, 4);
      dot(c, 36, 2, 5);
      dot(c, 30, 12, 3.5);
    });
  },
  debtCollector: (c) => {
    // A hooked claw taking a red coin.
    tint(c, INK.hazard, () => dot(c, -8, 10, 18));
    c.fillStyle = INK.shadow;
    c.lineWidth = 1;
    c.font = '800 22px "EB Garamond Variable", Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('−$', -8, 11);
    c.strokeStyle = IVORY;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(30, -32);
    c.lineTo(30, -10);
    c.quadraticCurveTo(30, 6, 16, 6);
    c.stroke();
    arrowHead(c, 10, 6, Math.PI, 9);
  },
  inheritancePeg: (c) => {
    line(c, 0, -24, 0, 0);
    dot(c, 0, -24, 9);
    for (const x of [-22, 22]) {
      line(c, 0, 0, x, 20);
      dot(c, x, 20, 7);
    }
  },
  equalizerPeg: (c) => {
    for (const y of [-12, 12]) c.fillRect(-28, y - 5, 56, 10);
  },
  vampirePeg: (c) => {
    for (const x of [-19, 19]) {
      c.beginPath();
      c.moveTo(x - 12, -22);
      c.lineTo(x + 12, -22);
      c.lineTo(x, 30);
      c.fill();
    }
  },
  conductorPeg: (c) => {
    dot(c, 0, 0, 7);
    for (const a of [0, Math.PI])
      for (const r of [17, 30]) {
        c.beginPath();
        c.arc(0, 0, r, a - 0.9, a + 0.9);
        c.stroke();
      }
  },
  compoundPeg: (c) => {
    c.beginPath();
    c.arc(0, 0, 26, 0.35, 5.9);
    c.stroke();
    arrowHead(c, 24, -10, 1.3, 12);
    line(c, -10, 0, 10, 0);
    line(c, 0, -10, 0, 10);
  },
  pendulumWeight: (c) => {
    // A pendulum on its pivot, with teal ticks for its swing.
    c.fillRect(-18, -36, 36, 6);
    dot(c, 0, -30, 5);
    c.lineWidth = 4;
    line(c, 0, -30, 12, 12);
    dot(c, 13, 16, 11);
    tint(c, INK.move, () => {
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, -30, 52, Math.PI * 0.3, Math.PI * 0.7);
      c.stroke();
      arrowHead(c, -17.8, 19, Math.PI * 0.8 + Math.PI / 2, 9);
    });
  },
  toll: (c) => {
    // Hazard: a barrier arm across the lane, striped red.
    c.fillRect(-32, -6, 10, 38);
    c.save();
    c.translate(-27, -2);
    c.rotate(-0.18);
    c.fillRect(0, -6, 60, 12);
    c.fillStyle = INK.hazard;
    for (let x = 6; x < 60; x += 16) c.fillRect(x, -6, 8, 12);
    c.restore();
    tint(c, INK.hazard, () => dot(c, -27, -2, 6));
  },
  wetInk: (c) => {
    // Hazard: a wet ink blot, lobed and uneven, with flung drops.
    tint(c, INK.night, () => {
      c.beginPath();
      c.moveTo(0, -26);
      c.bezierCurveTo(14, -30, 18, -14, 26, -10);
      c.bezierCurveTo(36, -4, 26, 12, 20, 16);
      c.bezierCurveTo(16, 30, -2, 30, -8, 22);
      c.bezierCurveTo(-22, 28, -32, 12, -24, 2);
      c.bezierCurveTo(-34, -10, -18, -24, -8, -18);
      c.bezierCurveTo(-6, -24, -4, -26, 0, -26);
      c.fill();
      dot(c, 32, -24, 5);
      dot(c, -30, 26, 4);
    });
    c.fillStyle = IVORY;
    c.beginPath();
    c.ellipse(-6, -8, 7, 4, -0.5, 0, Math.PI * 2);
    c.fill();
  },
  crowdGate: (c) => {
    // Hazard: a crowd of three heads behind a rail.
    for (const [x, y, r] of [
      [-18, -6, 8],
      [18, -6, 8],
      [0, -14, 10],
    ] as const) {
      dot(c, x, y, r);
      c.beginPath();
      c.arc(x, y + r * 2.4, r * 1.4, Math.PI, 0);
      c.fill();
    }
    tint(c, INK.hazard, () => c.fillRect(-32, 20, 64, 7));
  },
  shutter: (c) => {
    // Hazard: a camera aperture closing.
    c.lineWidth = 5;
    ring(c, 0, 0, 30);
    tint(c, INK.hazard, () => {
      for (let k = 0; k < 6; k++) {
        c.save();
        c.rotate((k * Math.PI) / 3);
        poly(c, [0, -28, 24, -14, 8, -6]);
        c.restore();
      }
    });
    c.fillStyle = INK.shadow;
    dot(c, 0, 0, 7);
  },
  counterweight: (c) => {
    // Hazard: a balance tipped by a heavy red weight.
    c.lineWidth = 5;
    line(c, 0, -26, 0, 28);
    line(c, -16, 28, 16, 28);
    c.save();
    c.translate(0, -18);
    c.rotate(0.28);
    line(c, -30, 0, 30, 0);
    c.lineWidth = 3;
    line(c, -26, 0, -26, 14);
    line(c, 26, 0, 26, 14);
    dot(c, -26, 18, 6);
    c.fillStyle = INK.hazard;
    c.fillRect(17, 12, 18, 14);
    c.restore();
  },
  rift: (c) => {
    // Hazard: a jagged tear with violet light leaking out.
    tint(c, INK.night, () => {
      poly(c, [-6, -34, 6, -14, -4, -6, 10, 10, 0, 16, 6, 34, -10, 14, 0, 6, -12, -10, -2, -18]);
    });
    c.lineWidth = 3;
    c.strokeStyle = IVORY;
    poly(
      c,
      [-6, -34, 6, -14, -4, -6, 10, 10, 0, 16, 6, 34, -10, 14, 0, 6, -12, -10, -2, -18],
      false,
    );
  },
  rustPeg: (c) => {
    // Hazard: a corroded hex nut, rust patches running off it.
    poly(c, [26, 0, 13, 22.5, -13, 22.5, -26, 0, -13, -22.5, 13, -22.5]);
    c.fillStyle = INK.shadow;
    dot(c, 0, 0, 10);
    tint(c, INK.heat, () => {
      c.beginPath();
      c.ellipse(-14, -10, 9, 6, 0.4, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(14, 10, 8, 5, -0.3, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 5;
      line(c, 14, 14, 14, 36);
      line(c, -6, 22, -6, 32);
      dot(c, 14, 37, 3.5);
    });
  },
  leechPeg: (c) => {
    // Hazard: a red drop with two fangs biting into it.
    tint(c, INK.hazard, () => {
      c.beginPath();
      c.moveTo(0, -30);
      c.quadraticCurveTo(26, 4, 18, 18);
      c.quadraticCurveTo(0, 38, -18, 18);
      c.quadraticCurveTo(-26, 4, 0, -30);
      c.fill();
    });
    c.fillStyle = IVORY;
    poly(c, [-14, -6, -6, -6, -10, 10]);
    poly(c, [6, -6, 14, -6, 10, 10]);
  },
};

// Paint the recess and the material into the same atlas as the engraving. Even a
// cabinet of 72 different settings costs one draw and no per-peg texture uploads.
const DIES: Record<PegFinish | 'obsidian', [string, string, string]> = {
  enamel: ['#549ada', '#164d89', '#081934'],
  ruby: ['#ff825e', '#aa321f', '#420e21'],
  gold: ['#ffe796', '#c18323', '#472309'],
  steel: ['#a2b8c7', '#405163', '#0b1520'],
  crystal: ['#8ceecf', '#086760', '#052831'],
  obsidian: ['#57465d', '#231b29', '#090811'],
};

function drawSetting(c: CanvasRenderingContext2D, id: PegIconId) {
  const finish = id in PEG_FINISH ? PEG_FINISH[id as PartId] : 'obsidian';
  const [light, body, shade] = DIES[finish];
  const surface = c.createRadialGradient(-18, -25, 2, 0, 0, 47);
  surface.addColorStop(0, light);
  surface.addColorStop(0.54, body);
  surface.addColorStop(0.94, shade);
  surface.addColorStop(1, light);
  c.save();
  c.fillStyle = surface;
  dot(c, 0, 0, 46);
  c.clip();
  if (finish === 'ruby' || finish === 'crystal') {
    for (let i = 0; i < 10; i++) {
      c.rotate(Math.PI / 5);
      c.fillStyle = i % 2 ? '#ffffff2e' : '#0a102442';
      c.beginPath();
      c.moveTo(0, -48);
      c.lineTo(28, -39);
      c.lineTo(2, -13);
      c.fill();
    }
  } else if (finish === 'gold' || finish === 'steel') {
    const gear = finish === 'steel';
    c.fillStyle = gear ? '#0b182b' : '#ffe593';
    for (let i = 0; i < 16; i++) {
      c.rotate(Math.PI / 8);
      c.fillRect(gear ? -4 : -1, -47, gear ? 8 : 2, gear ? 10 : 7);
    }
    c.strokeStyle = '#fff9d9a0';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 36, 0, 2 * Math.PI);
    c.stroke();
    if (!gear) {
      c.fillStyle = '#ffefaf26';
      for (let y = -39; y <= 39; y += 4) c.fillRect(-47, y, 94, 1);
    }
  } else if (finish === 'obsidian') {
    c.strokeStyle = '#ff6950';
    c.lineWidth = 3;
    for (const a of [0.28, 2.7, 1.63]) {
      c.rotate(a);
      c.beginPath();
      c.moveTo(-6, -48);
      c.lineTo(4, -33);
      c.lineTo(-3, -28);
      c.lineTo(4, -17);
      c.stroke();
    }
  }
  c.beginPath();
  c.arc(0, 0, 42, -2.8, -1.26);
  c.lineWidth = 3;
  c.strokeStyle = '#fffcdfc4';
  c.stroke();
  c.restore();
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  id: PegIconId,
  cx: number,
  cy: number,
  scale: number,
  travel = 0,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.rect(-CELL / 2, -CELL / 2, CELL, CELL);
  ctx.clip();
  ctx.scale(scale, scale);
  drawSetting(ctx, id);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8.5;
  ctx.strokeStyle = IVORY;
  ctx.fillStyle = IVORY;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  DRAWERS[id](ctx, travel);
  ctx.restore();
}

const marks = new Map<PegIconId, HTMLCanvasElement>();

/** Copy the engraved mark into a DOM canvas without synchronously reading pixels back from the GPU. */
export function pegIconCanvas(id: PegIconId): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL / 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let master = marks.get(id);
  if (!master) {
    master = document.createElement('canvas');
    master.width = master.height = CELL / 2;
    const ink = master.getContext('2d');
    if (!ink) return null;
    drawIcon(ink, id, CELL / 4, CELL / 4, 0.5);
    marks.set(id, master);
  }
  ctx.drawImage(master, 0, 0);
  return canvas;
}

/** Whether a part or hazard id has a symbol (every one does; plain pegs have none). */
export function hasPegIcon(id: string): id is PegIconId {
  return id in ICON_INDEX;
}

function buildAtlasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = GRID * CELL;
  canvas.height = GRID * CELL;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tile = (index: number, id: PegIconId, travel = 0) => {
    drawIcon(
      ctx,
      id,
      ((index % GRID) + 0.5) * CELL,
      (Math.floor(index / GRID) + 0.5) * CELL,
      1.18,
      travel,
    );
  };
  ICON_ORDER.forEach((id, i) => tile(i, id));
  MECHANISMS.forEach((id, i) => {
    for (let frame = 1; frame <= STROKES; frame++)
      tile(ICON_ORDER.length + i * STROKES + frame - 1, id, frame / STROKES);
  });
  // Separate collars keep the action and silhouette legible at every rank.
  for (let rank = 1; rank <= 3; rank++) {
    const index = COLLARS + rank - 1;
    ctx.save();
    ctx.translate(((index % GRID) + 0.5) * CELL, (Math.floor(index / GRID) + 0.5) * CELL);
    const metal = ctx.createLinearGradient(-24, -54, 24, 54);
    metal.addColorStop(0, '#fff5ce');
    metal.addColorStop(0.3, rank === 1 ? '#dc8863' : rank === 2 ? '#c2edff' : '#ffdc60');
    metal.addColorStop(0.72, rank === 1 ? '#783617' : rank === 2 ? '#416078' : '#ad5812');
    metal.addColorStop(1, '#fff8d2');
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#221927';
    ring(ctx, 0, 0, 53);
    ctx.strokeStyle = metal;
    ctx.lineWidth = 5;
    ring(ctx, 0, 0, 53);
    const teeth = rank === 1 ? 4 : rank === 2 ? 8 : 12;
    for (let tooth = 0; tooth < teeth; tooth++) {
      ctx.rotate((2 * Math.PI) / teeth);
      ctx.fillStyle = '#261f26';
      ctx.fillRect(-7, -62, 14, 15);
      ctx.fillStyle = metal;
      ctx.fillRect(-5, -61, 10, 13);
      ctx.fillStyle = rank === 3 ? '#0cdaf2' : '#342a2b';
      dot(ctx, 0, -55, rank === 3 ? 3.6 : 2.4);
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = /* glsl */ `
  attribute vec4 iconCell;
  varying vec3 collar;
  varying vec3 surface;
  varying vec2 vUv;
  void main() {
    surface = vec3(uv,iconCell.z);
    float idx = ${COLLARS}.0 + iconCell.w - 1.;
    vec2 cell = vec2(mod(idx,${GRID}.0),${GRID - 1}.0-floor(idx/${GRID}.0));
    collar = vec3((cell+uv)/${GRID}.0,iconCell.w);
    if (iconCell.x < -0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vUv = vec2(0.0);
      return;
    }
    float stepUv = 1.0 / ${GRID}.0;
    // Canvas row 0 is at texture V = 1.0 - stepUv.
    vec2 cellOrigin = vec2(iconCell.x * stepUv, 1.0 - (iconCell.y + 1.0) * stepUv);
    vUv = cellOrigin + uv * stepUv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D atlas;
  uniform float clock;
  varying vec3 collar;
  varying vec3 surface;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(atlas, vUv);
    if(collar.z>0.5){
      vec4 metal=texture2D(atlas,collar.xy);
      tex.rgb=mix(tex.rgb,metal.rgb,metal.a);
      tex.a=max(tex.a,metal.a);
    }
    if (tex.a < 0.04) discard;
    if (surface.z > 0.5) {
      vec2 p = surface.xy - 0.5;
      float phase = clock + 7.0*p.x - 4.0*p.y;
      vec3 foil = 0.5 + 0.5*cos(phase + vec3(0.,2.1,4.2));
      float edge = smoothstep(0.21,0.39,length(p));
      tex.rgb = mix(tex.rgb, foil, edge*0.48);
    }
    gl_FragColor = tex;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPegIcons(count: number, capRadius: number): PegIcons {
  const atlas = buildAtlasTexture();
  const cells = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(-1), 4);
  const clock = { value: 0 };
  const size = capRadius * 2.85;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.setAttribute('iconCell', cells);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { atlas: { value: atlas }, clock },
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.renderOrder = 22;
  mesh.frustumCulled = false;

  const matrix = new THREE.Matrix4();
  const icons = new PegInstances(mesh, [cells]);
  const scaleVec = new THREE.Vector3();
  const rotQuat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);

  return {
    mesh,
    set(
      id,
      icon,
      position,
      tilt,
      scale,
      spinRad = 0,
      squash,
      lustre = false,
      rank = 0,
      stroke = 0,
    ) {
      if (!icon) {
        icons.set(id, null);
        return;
      }
      const frame = Math.round(stroke * STROKES);
      const channel = frame ? MECHANISMS.indexOf(icon) : -1;
      const idx =
        channel < 0 ? ICON_INDEX[icon] : ICON_ORDER.length + channel * STROKES + frame - 1;
      rotQuat.copy(tilt);
      if (spinRad !== 0) {
        spinQuat.setFromAxisAngle(zAxis, spinRad);
        rotQuat.multiply(spinQuat);
      }
      matrix.compose(position, rotQuat, scaleVec.setScalar(scale));
      if (squash) matrix.premultiply(squash);
      const slot = icons.set(id, matrix);
      cells.setXYZW(slot, idx % GRID, Math.floor(idx / GRID), lustre ? 1 : 0, rank);
    },
    update(dt, still) {
      if (!still) clock.value += dt * 1.6;
    },
    flush() {
      mesh.instanceMatrix.needsUpdate = true;
      cells.needsUpdate = true;
    },
  };
}
