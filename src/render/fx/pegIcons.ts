import * as THREE from 'three';
import type { HazardId, PartId } from '../../core/index.ts';

export type PegIconId = PartId | HazardId;

/**
 * Single-draw-call GPU instanced horological icon medallions mounted atop every upgraded peg and
 * hazard crown. Renders all 44 parts and 3 hazards into an 8×8 procedural CanvasTexture atlas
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
  ): void;
  flush(): void;
}

const GRID = 8;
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

type DrawFn = (c: CanvasRenderingContext2D) => void;

const text = (c: CanvasRenderingContext2D, label: string, size = 46, y = 2): void => {
  c.font = `800 ${size}px "JetBrains Mono", "Archivo", system-ui, sans-serif`;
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

/** Exhaustive vector emblem map for all 44 parts + 3 hazards (coordinate space: -44..+44). */
const DRAWERS: Record<PegIconId, DrawFn> = {
  mint: (c) => text(c, '$', 60, 2),
  furnace: (c) => {
    c.beginPath();
    c.moveTo(0, -34);
    c.bezierCurveTo(22, -14, 28, 8, 16, 26);
    c.quadraticCurveTo(6, 36, 0, 32);
    c.quadraticCurveTo(-6, 36, -16, 26);
    c.bezierCurveTo(-28, 8, -22, -14, 0, -34);
    c.closePath();
    c.fill();
    c.fillStyle = '#1b1410';
    c.beginPath();
    c.moveTo(0, -4);
    c.bezierCurveTo(9, 6, 10, 18, 0, 24);
    c.bezierCurveTo(-10, 18, -9, 6, 0, -4);
    c.closePath();
    c.fill();
  },
  seamMagnet: (c) => {
    // Classic horseshoe U-magnet with pole tips.
    c.lineWidth = 11;
    c.beginPath();
    c.arc(0, -4, 20, Math.PI, 0, false);
    c.lineTo(20, 22);
    c.moveTo(-20, -4);
    c.lineTo(-20, 22);
    c.stroke();
    c.fillRect(-26, 16, 12, 10);
    c.fillRect(14, 16, 12, 10);
  },
  parityAmplifier: (c) => text(c, '×2', 46, 2),
  splitterPrism: (c) => {
    c.beginPath();
    c.moveTo(0, -28);
    c.lineTo(27, 22);
    c.lineTo(-27, 22);
    c.closePath();
    c.stroke();
    dot(c, 0, 4, 6);
  },
  brassBumper: (c) => {
    // Double upward bounce chevrons.
    for (const dy of [-10, 10]) {
      c.beginPath();
      c.moveTo(-22, dy + 10);
      c.lineTo(0, dy - 10);
      c.lineTo(22, dy + 10);
      c.stroke();
    }
  },
  chiralBumper: (c) => {
    line(c, -20, 0, 20, 0);
    arrowHead(c, -28, 0, Math.PI, 14);
    arrowHead(c, 28, 0, 0, 14);
    line(c, 0, -16, 0, 16);
  },
  inverterGate: (c) => {
    c.beginPath();
    c.arc(0, 0, 21, -Math.PI * 0.85, Math.PI * 0.25);
    c.stroke();
    arrowHead(c, 20, 13, 2.2, 13);
    c.beginPath();
    c.arc(0, 0, 21, Math.PI * 0.15, Math.PI * 1.25);
    c.stroke();
    arrowHead(c, -20, -13, -0.95, 13);
  },
  oneSidedPeg: (c) => {
    line(c, 0, -24, 0, 18);
    arrowHead(c, 0, 28, Math.PI / 2, 15);
  },
  chainBell: (c) => {
    c.beginPath();
    c.moveTo(-22, 18);
    c.quadraticCurveTo(-18, -20, 0, -24);
    c.quadraticCurveTo(18, -20, 22, 18);
    c.closePath();
    c.fill();
    dot(c, 0, 24, 7);
    line(c, -26, 18, 26, 18);
  },
  ledgerPeg: (c) => {
    line(c, -24, -18, 24, -18);
    line(c, -24, 0, 24, 0);
    line(c, -24, 18, 12, 18);
    dot(c, 22, 18, 5);
  },
  scalingCore: (c) => {
    c.fillRect(-26, 8, 12, 18);
    c.fillRect(-6, -6, 12, 32);
    c.fillRect(14, -22, 12, 48);
  },
  stitchPair: (c) => {
    // Two interlocking oval chain links.
    c.beginPath();
    c.ellipse(-11, 0, 16, 10, 0, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.ellipse(11, 0, 16, 10, 0, 0, Math.PI * 2);
    c.stroke();
  },
  vaneMagnet: (c) => {
    // Bold directional arrow pointing +X (rotated per instance to match facing).
    line(c, -24, 0, 14, 0);
    arrowHead(c, 30, 0, 0, 20);
  },
  blackHole: (c) => {
    c.beginPath();
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const a = t * Math.PI * 3.4;
      const r = 4 + t * 25;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  },
  turnstile: (c) => {
    // Crossed turnstile paddles.
    line(c, -24, 0, 24, 0);
    line(c, 0, -24, 0, 24);
    arrowHead(c, 28, 0, 0, 11);
    arrowHead(c, -28, 0, Math.PI, 11);
  },
  springCup: (c) => {
    c.beginPath();
    c.moveTo(-18, 22);
    c.lineTo(18, 12);
    c.lineTo(-18, 2);
    c.lineTo(18, -8);
    c.lineTo(0, -18);
    c.stroke();
    arrowHead(c, 0, -30, -Math.PI / 2, 14);
  },
  escrowPeg: (c) => {
    // Padlock vault emblem.
    c.beginPath();
    c.arc(0, -10, 13, Math.PI, 0);
    c.stroke();
    c.fillRect(-19, -4, 38, 28);
    c.fillStyle = '#151820';
    dot(c, 0, 9, 5);
  },
  bankShot: (c) => {
    // Bounce off a rail bar.
    line(c, 22, -24, 22, 24);
    c.beginPath();
    c.moveTo(-16, 18);
    c.lineTo(18, 0);
    c.lineTo(-12, -16);
    c.stroke();
    arrowHead(c, -20, -20, -2.55, 13);
  },
  abacusPeg: (c) => {
    line(c, -26, -12, 26, -12);
    line(c, -26, 12, 26, 12);
    dot(c, -11, -12, 7);
    dot(c, 10, -12, 7);
    dot(c, -2, 12, 7);
    dot(c, 16, 12, 7);
  },
  tallyPeg: (c) => {
    for (const x of [-18, -6, 6, 18]) line(c, x, -20, x, 20);
    line(c, -25, 14, 25, -14);
  },
  plumbBob: (c) => {
    line(c, 0, -28, 0, -6);
    c.beginPath();
    c.moveTo(-16, -6);
    c.lineTo(16, -6);
    c.lineTo(0, 28);
    c.closePath();
    c.fill();
  },
  keystone: (c) => {
    c.beginPath();
    c.moveTo(-24, -22);
    c.lineTo(24, -22);
    c.lineTo(14, 24);
    c.lineTo(-14, 24);
    c.closePath();
    c.fill();
  },
  ballast: (c) => {
    // Heavy weight / anchor bell.
    c.beginPath();
    c.arc(0, -18, 7, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(-14, -10);
    c.lineTo(14, -10);
    c.lineTo(24, 24);
    c.lineTo(-24, 24);
    c.closePath();
    c.fill();
  },
  emberPeg: (c) => {
    // 4-point glowing spark star.
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 28 : 10;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
  },
  climber: (c) => {
    line(c, 0, 24, 0, -14);
    arrowHead(c, 0, -28, -Math.PI / 2, 16);
    line(c, -16, 10, 16, 10);
  },
  lantern: (c) => {
    c.beginPath();
    c.moveTo(0, -26);
    c.lineTo(20, 0);
    c.lineTo(0, 26);
    c.lineTo(-20, 0);
    c.closePath();
    c.stroke();
    dot(c, 0, 0, 8);
  },
  evenPeg: (c) => text(c, '2·4', 36, 2),
  oddPeg: (c) => text(c, '1·3', 36, 2),
  mobiusKnot: (c) => text(c, '∞', 64, 2),
  antipode: (c) => {
    c.beginPath();
    c.arc(0, 0, 23, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 22, -Math.PI / 2, Math.PI / 2);
    c.fill();
  },
  glassPeg: (c) => {
    // Faceted crystal with crack line.
    c.beginPath();
    c.moveTo(0, -26);
    c.lineTo(22, 0);
    c.lineTo(0, 26);
    c.lineTo(-22, 0);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.moveTo(-4, -14);
    c.lineTo(6, -2);
    c.lineTo(-5, 6);
    c.lineTo(4, 16);
    c.stroke();
  },
  duskLamp: (c) => {
    // Crescent moon emblem.
    c.beginPath();
    c.arc(2, 0, 23, 0.55, Math.PI * 2 - 0.55);
    c.arc(13, 0, 18, Math.PI * 2 - 0.72, 0.72, true);
    c.closePath();
    c.fill();
  },
  fusePeg: (c) => {
    dot(c, -6, 8, 16);
    c.beginPath();
    c.moveTo(6, -4);
    c.quadraticCurveTo(16, -20, 24, -18);
    c.stroke();
    dot(c, 25, -18, 5);
  },
  echoChamber: (c) => {
    dot(c, 0, 0, 7);
    for (const r of [16, 26]) {
      c.beginPath();
      c.arc(0, 0, r, -0.9, 0.9);
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r, Math.PI - 0.9, Math.PI + 0.9);
      c.stroke();
    }
  },
  relay: (c) => {
    // Crisp lightning bolt.
    c.beginPath();
    c.moveTo(6, -28);
    c.lineTo(-16, 2);
    c.lineTo(-1, 2);
    c.lineTo(-8, 28);
    c.lineTo(16, -2);
    c.lineTo(1, -2);
    c.closePath();
    c.fill();
  },
  tracingPeg: (c) => {
    // Copy-right arrow (↦).
    line(c, -22, -16, -22, 16);
    line(c, -22, 0, 14, 0);
    arrowHead(c, 28, 0, 0, 16);
  },
  mirrorPeg: (c) => {
    // Vertical mirror line with opposed triangles.
    line(c, 0, -26, 0, 26);
    c.beginPath();
    c.moveTo(-24, 0);
    c.lineTo(-8, -14);
    c.lineTo(-8, 14);
    c.closePath();
    c.fill();
    c.beginPath();
    c.moveTo(24, 0);
    c.lineTo(8, -14);
    c.lineTo(8, 14);
    c.closePath();
    c.fill();
  },
  crucible: (c) => {
    // Smelting crucible bowl.
    c.beginPath();
    c.arc(0, -2, 22, 0.15, Math.PI - 0.15);
    c.closePath();
    c.fill();
    line(c, -14, 24, 14, 24);
    line(c, -22, -12, 22, -12);
  },
  sugarPeg: (c) => {
    // Sugar cube + melting drips.
    c.fillRect(-18, -22, 36, 26);
    line(c, -10, 4, -10, 22);
    line(c, 0, 4, 0, 28);
    line(c, 10, 4, 10, 18);
  },
  tollPeg: (c) => text(c, '+$', 42, 2),
  twoFacedPeg: (c) => {
    // Dot on left, twin bars on right (cobalt + vermilion face emblems).
    dot(c, -14, 0, 9);
    c.fillRect(6, -12, 20, 8);
    c.fillRect(6, 4, 20, 8);
  },
  wormholePair: (c) => {
    c.beginPath();
    c.arc(0, 0, 23, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 11, 0, Math.PI * 2);
    c.stroke();
    dot(c, 0, 0, 4);
  },
  quotientPeg: (c) => {
    // Protective plus cross.
    c.fillRect(-6, -24, 12, 48);
    c.fillRect(-24, -6, 48, 12);
  },
  jackpotPeg: (c) => {
    dot(c, 0, -12, 7);
    line(c, -20, 2, -13, 19);
    line(c, -13, 19, 13, 19);
    line(c, 13, 19, 20, 2);
  },
  shadowPeg: (c) => {
    // Eclipsed ring.
    c.beginPath();
    c.arc(0, 0, 20, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#0c0d14';
    dot(c, 0, 0, 14);
  },
  rift: (c) => {
    // Jagged rift cross-slash.
    line(c, -20, -20, 20, 20);
    line(c, 20, -20, -20, 20);
    c.beginPath();
    c.arc(0, 0, 14, 0, Math.PI * 2);
    c.stroke();
  },
  monolith: (c) => {
    c.strokeRect(-9, -23, 18, 46);
    line(c, -17, 24, 17, 24);
  },
  ouroboros: (c) => {
    c.beginPath();
    c.arc(0, 0, 20, -0.6, 4.9);
    c.stroke();
    arrowHead(c, 7, -19, 0.25, 11);
  },
  bellows: (c) => {
    for (const y of [-14, 0, 14]) {
      line(c, -18, y, 0, y - 7);
      line(c, 0, y - 7, 18, y);
    }
  },
  debtCollector: (c) => text(c, '−$', 42),
  pendulumWeight: (c) => {
    line(c, -8, -22, 9, 14);
    dot(c, 9, 14, 8);
  },
  toll: (c) => {
    line(c, 0, 22, 0, -6);
    for (const x of [-16, 0, 16]) line(c, 0, -6, x, x === 0 ? -23 : 4);
  },
  wetInk: (c) => {
    dot(c, 0, 5, 13);
    dot(c, -17, -14, 5);
    dot(c, 16, -10, 6);
  },
  crowdGate: (c) => {
    for (const x of [-16, 0, 16]) line(c, x, -19, x, 19);
    line(c, -20, -8, 20, -8);
  },
  shutter: (c) => {
    for (const y of [-15, 0, 15]) line(c, -18, y + 3, 18, y - 3);
  },
  counterweight: (c) => {
    line(c, -23, -10, 23, -10);
    line(c, 0, -15, 0, 20);
    dot(c, -18, 0, 7);
    dot(c, 18, 0, 7);
  },
  rustPeg: (c) => {
    // Bold danger X.
    c.lineWidth = 11;
    line(c, -20, -20, 20, 20);
    line(c, 20, -20, -20, 20);
  },
  leechPeg: (c) => {
    // Downward drain fang / drop.
    c.beginPath();
    c.moveTo(-20, -18);
    c.lineTo(20, -18);
    c.lineTo(0, 26);
    c.closePath();
    c.fill();
  },
};

/** One symbol, centred at (`cx`, `cy`), on its dark backing disc, `scale` × the atlas cell size. */
function drawIcon(
  ctx: CanvasRenderingContext2D,
  id: PegIconId,
  cx: number,
  cy: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Subtle dark circular backing disk under the engraving for universal contrast over bright/dark jewels.
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 12, 18, 0.34)';
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8.5;
  ctx.strokeStyle = '#fbfdff';
  ctx.fillStyle = '#fbfdff';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  DRAWERS[id](ctx);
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

  for (let i = 0; i < ICON_ORDER.length; i++) {
    const id = ICON_ORDER[i]!;
    const col = i % GRID;
    const row = Math.floor(i / GRID);
    drawIcon(ctx, id, col * CELL + CELL / 2, row * CELL + CELL / 2, 1.18);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = /* glsl */ `
  attribute vec2 iconCell;
  varying vec2 vUv;
  void main() {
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
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(atlas, vUv);
    if (tex.a < 0.04) discard;
    gl_FragColor = tex;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPegIcons(count: number, capRadius: number): PegIcons {
  const atlas = buildAtlasTexture();
  const cells = new THREE.InstancedBufferAttribute(new Float32Array(count * 2).fill(-1), 2);
  const size = capRadius * 2.85;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.setAttribute('iconCell', cells);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { atlas: { value: atlas } },
    transparent: true,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.renderOrder = 22;
  mesh.frustumCulled = false;

  const matrix = new THREE.Matrix4();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const scaleVec = new THREE.Vector3();
  const rotQuat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, zero);
  mesh.instanceMatrix.needsUpdate = true;

  return {
    mesh,
    set(id, icon, position, tilt, scale, spinRad = 0) {
      if (!icon) {
        mesh.setMatrixAt(id, zero);
        cells.setXY(id, -1, -1);
        return;
      }
      const idx = ICON_INDEX[icon];
      cells.setXY(id, idx % GRID, Math.floor(idx / GRID));
      rotQuat.copy(tilt);
      if (spinRad !== 0) {
        spinQuat.setFromAxisAngle(zAxis, spinRad);
        rotQuat.multiply(spinQuat);
      }
      matrix.compose(position, rotQuat, scaleVec.setScalar(scale));
      mesh.setMatrixAt(id, matrix);
    },
    flush() {
      mesh.instanceMatrix.needsUpdate = true;
      cells.needsUpdate = true;
    },
  };
}
