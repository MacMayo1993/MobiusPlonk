import { createEvolution, EVOLUTION_SECONDS } from './fx/evolution.ts';
import * as THREE from 'three';
import { ScoreLabel } from './scoreLabel.ts';
import { DISC_START, settle, formatMilli, type LedgerEvent, type Tally } from '../core/index.ts';
import { formatBoardTotal } from './fx/popups.ts';
import { type DiscId, type RelicId, type Cabinet, type Face } from '../core/index.ts';
import { createRelicTrim } from './relicTrim.ts';
import { mintFaceCanvas } from './mintCoinArt.ts';
import { scoreRims, mountScoreRim, setScoreRim } from './fx/scoreRim.ts';
import { createPlonkLight, lightTier, POWER_STEPS, rimHeat } from './fx/plonkLight.ts';
import type { createSeamLens } from './fx/seamLens.ts';
import type { Particles } from './fx/particles.ts';
import { createFlyingChips, createLandedChips, FLIGHT_ORDER } from './landedChips.ts';
import type { ChipFinish } from './finishes.ts';
import { drawnDiscRadius, SLAB_Z, type CabinetFrame } from './coords.ts';
import { brassMaterial } from './materials.ts';
import type { Prefs } from './prefs.ts';
import {
  chipTrailColour,
  FUSION_LIGHT,
  NEGA_FINISH,
  NEGADISC_FINISH,
  PURPLE_FINISH,
  TIER_FINISHES,
} from './palette.ts';
import { chipFaceTexture, chipRimTexture, fusionFaceTexture, glowTexture } from './textures.ts';
import { createTrailMaterial } from './trailMaterial.ts';
import {
  bendPose,
  createChipMotion,
  cutPath,
  faceAt,
  motionTime,
  ringing,
  stepMotion,
  type ChipMotion,
} from './chipMotion.ts';

const STEEL_RADIUS = 1.135;
const STEEL_TUBE = 0.05;
const FACE_RISE = 0.027;
const HALF_DEPTH = 0.042;
/** Leave a narrow gap between the lower enamel face and the glass. */
export const DISC_Z = HALF_DEPTH + 0.006;

/** Keep the printed die's planar UVs while curving the enamel into the bezel.
 * The analytic normals meet smoothly at the centre and catch the studio lights at the lip. */
function enamelGeometry(radius: number, compact: boolean): THREE.RingGeometry {
  const face = new THREE.RingGeometry(0, radius, compact ? 32 : 48, compact ? 5 : 8);
  const position = face.getAttribute('position');
  const normal = face.getAttribute('normal');
  // Exaggerate the lacquer curve in the normals so the key light catches it even head-on.
  const opticalRise = 2.25 * FACE_RISE;
  const n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const t = (x * x + y * y) / (radius * radius);
    position.setZ(i, FACE_RISE * (1 - t) * (1 + 0.5 * t));
    const slope = (opticalRise * (1 + 2 * t)) / (radius * radius);
    n.set(slope * x, slope * y, 1).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return face;
}

/**
 * Makes a chip: the Contract's brass-bezelled chip, a Mint tier's finish (an index), or a
 * negadisc (`NEGA_FINISH`).
 */
export type DiscFactory = (finish?: ChipFinish, airborne?: boolean) => THREE.Group;

export type ChipSurface = 'face' | 'edge' | 'bezel';
/** Told of every chip material, as it is made. */
export type ChipDresser = (material: THREE.MeshPhysicalMaterial, surface: ChipSurface) => void;

/**
 * A two-faced chip: printed enamel faces (cobalt with one dot on the front, +z; vermilion with
 * two bars on the back) behind brass bezels, on an edge that is cobalt on its front half and
 * vermilion on its back half, so a chip seen edge-on shows both faces. Showing the other face
 * is a real half-turn about the vertical axis. A Mint tier changes the bezel metal and the ring
 * inlaid in each face. Mint coins carry the same tier die on both sides.
 */
export function createDiscFactory(cabinet: Cabinet, frame: CabinetFrame, compact = false) {
  const tube = compact ? 6 : 8;
  const segments = compact ? 32 : 48;
  const r = frame.len(drawnDiscRadius(cabinet));
  const half = 0.03;
  const lip = HALF_DEPTH - FACE_RISE;
  const inner = r * 0.88;
  // Edge profile (radius, height) from the back face round to the front; v runs back to front.
  const rimGeometry = new THREE.LatheGeometry(
    [
      new THREE.Vector2(inner, -lip),
      new THREE.Vector2(r * 0.95, -half),
      new THREE.Vector2(r * 0.99, -half * 0.8),
      new THREE.Vector2(r, -half * 0.45),
      new THREE.Vector2(r, half * 0.45),
      new THREE.Vector2(r * 0.99, half * 0.8),
      new THREE.Vector2(r * 0.95, half),
      new THREE.Vector2(inner, lip),
    ],
    compact ? 40 : 64,
  );
  rimGeometry.rotateX(Math.PI / 2);
  const faceGeometry = enamelGeometry(inner * 1.005, compact);
  const bezelGeometry = new THREE.TorusGeometry(inner, half * 0.36, tube, segments);
  // Mint tiers wear a heavier bezel, so the metal reads at a glance.
  const tierBezelGeometry = new THREE.TorusGeometry(inner * 0.985, half * 0.4, tube, segments);

  const rimTexture = chipRimTexture();
  rimTexture.repeat.set(1, 1);
  // Chips are moulded clay-composite under a thin lacquer: a satin body with a sharper coat over
  // it. They used to light themselves (an emissive copy of their own print), which flattened
  // them into stickers that looked the same in light and shade. Now only the scene lights them,
  // and the print is embossed (its own luminance as a bump map), so inserts and marks stand
  // proud of the face and catch light at their edges.
  const rim = new THREE.MeshPhysicalMaterial({
    map: rimTexture,
    bumpMap: rimTexture,
    bumpScale: 0.6,
    roughness: 0.48,
    clearcoat: 0.6,
    clearcoatRoughness: 0.14,
  });
  const surfaces = new Map<THREE.MeshPhysicalMaterial, ChipSurface>();
  let dresser: ChipDresser | null = null;
  /** List a chip material, so it can be coated now or later. */
  const surface = (material: THREE.Material, kind: ChipSurface): void => {
    if (!(material instanceof THREE.MeshPhysicalMaterial) || surfaces.has(material)) return;
    surfaces.set(material, kind);
    dresser?.(material, kind);
  };
  const printed = (texture: THREE.CanvasTexture): THREE.MeshPhysicalMaterial => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return new THREE.MeshPhysicalMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale: 0.018,
      envMapIntensity: 1.65,
      metalness: 0.18,
      roughness: 0.29,
      clearcoat: 1,
      clearcoatRoughness: 0.24,
    });
  };
  const enamel = (
    face: Face,
    ring?: readonly string[],
    solid?: string,
    design?: DiscId,
    mark = 0,
  ) => printed(chipFaceTexture(face, ring, solid, design, mark));
  interface Skin {
    readonly cobalt: THREE.Material;
    readonly vermilion: THREE.Material;
    readonly bezel: THREE.Material;
    readonly rim: THREE.Material;
  }
  const skins = new Map<ChipFinish, Skin>();
  skins.set(-1, { cobalt: enamel(0), vermilion: enamel(1), bezel: brassMaterial(), rim });
  const skinFor = (finish: ChipFinish | undefined): Skin => {
    const skin = buildSkin(finish);
    surface(skin.cobalt, 'face');
    surface(skin.vermilion, 'face');
    surface(skin.bezel, 'bezel');
    surface(skin.rim, 'edge');
    return skin;
  };
  const buildSkin = (finish: ChipFinish | undefined): Skin => {
    const key = finish ?? -1;
    const cached = skins.get(key);
    if (cached) return cached;
    if (typeof key === 'string') {
      const [kind, value] = key.split('/');
      const skin = {
        cobalt: enamel(0, undefined, undefined, kind as DiscId, Number(value)),
        vermilion: enamel(1, undefined, undefined, kind as DiscId, Number(value)),
        rim,
        bezel: skins.get(-1)!.bezel,
      };
      skins.set(key, skin);
      return skin;
    }
    if (key === PURPLE_FINISH) {
      // Both faces share one die. The original two-colour edge shows through on a flip.
      const gem = printed(fusionFaceTexture());
      gem.color.setScalar(1.35);
      gem.bumpScale = 0.035;
      gem.emissive.setHex(0x7017cb);
      gem.emissiveIntensity = 0.16;
      const bezel = new THREE.MeshPhysicalMaterial({
        color: 0xffd589,
        metalness: 0.85,
        roughness: 0.22,
        emissive: 0xf5ae41,
        emissiveIntensity: 0.24,
      });
      const skin = { cobalt: gem, vermilion: gem, rim, bezel };
      skins.set(key, skin);
      return skin;
    }
    const def = key === NEGA_FINISH ? NEGADISC_FINISH : (TIER_FINISHES[key] ?? TIER_FINISHES[0]!);
    const glow = new THREE.Color(def.ring[def.ring.length - 1]);
    const minted = TIER_FINISHES[key] ? key : undefined;
    const faceMaterial = (face: Face) =>
      minted === undefined
        ? enamel(face, def.ring, def.solid)
        : printed(new THREE.CanvasTexture(mintFaceCanvas(minted, face)));
    const skin: Skin = {
      cobalt: faceMaterial(0),
      vermilion: faceMaterial(1),
      rim:
        minted !== undefined
          ? new THREE.MeshStandardMaterial({
              color: def.metal,
              metalness: 0.76,
              roughness: def.roughness,
            })
          : def.solid
            ? new THREE.MeshPhysicalMaterial({
                color: def.solid,
                roughness: 0.46,
                clearcoat: 0.6,
                clearcoatRoughness: 0.12,
              })
            : rim,
      bezel: new THREE.MeshPhysicalMaterial({
        color: def.metal,
        metalness: 1,
        roughness: def.roughness,
        emissive: def.glow > 0 ? glow : new THREE.Color(def.metal).multiplyScalar(0.2),
        emissiveIntensity: def.glow > 0 ? def.glow : 0.1,
      }),
    };
    skins.set(key, skin);
    return skin;
  };
  // GDD art direction: a bright nick on one rim, so the roll and the turn are visible.
  const nickGeometry = new THREE.BoxGeometry(r * 0.085, r * 0.075, half * 2.09);
  // A white ceramic inlay, lit like everything else: flat unlit white read as a hole in the chip.
  const nick = new THREE.MeshPhysicalMaterial({ color: 0xf4f1ea, roughness: 0.35, clearcoat: 0.6 });

  const shadowed = (mesh: THREE.Mesh): THREE.Mesh => {
    mesh.castShadow = true;
    return mesh;
  };

  const washerFace = new THREE.RingGeometry(r * 0.48, inner, 48);
  const innerWall = new THREE.CylinderGeometry(r * 0.48, r * 0.48, lip * 2, 48, 1, true);
  innerWall.rotateX(Math.PI / 2);
  const washerMetal = new THREE.MeshPhysicalMaterial({
    color: 0xd9ba7c,
    metalness: 1,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });
  // A polished light edge against dark steel stays legible over either colour of peg flare.
  const trimRing = new THREE.TorusGeometry(r * 1.04, r * 0.062, tube, segments);
  const dies = scoreRims(r, tube);
  // The plain rim warms the same vertex-colour program as the cut metal.
  trimRing.setAttribute(
    'color',
    new THREE.BufferAttribute(
      new Float32Array(trimRing.getAttribute('position').count * 3).fill(1),
      3,
    ),
  );
  const steelRing = new THREE.TorusGeometry(r * STEEL_RADIUS, r * STEEL_TUBE, tube, segments);
  const trim = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xfff4cf,
    emissive: 0xffeacd,
    emissiveIntensity: 1.5,
    metalness: 0.38,
    roughness: 0.26,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x403c42,
    metalness: 0.55,
    roughness: 0.3,
  });
  const flightMaterials = new Map<THREE.Material, THREE.Material>();
  // Draw flying chips after the board effects, preserving depth between faces, rims and
  // overlapping chips. Only clip depth changes, so lighting and world positions stay physical.
  const forFlight = (source: THREE.Material): THREE.Material => {
    let material = flightMaterials.get(source);
    if (!material) {
      material = source.clone();
      material.transparent = true;
      material.forceSinglePass = true;
      const kind = surfaces.get(source as THREE.MeshPhysicalMaterial);
      if (kind) surface(material, kind);
      material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\ngl_Position.z = 0.25 * (gl_Position.z + gl_Position.w) - gl_Position.w;',
        );
      };
      flightMaterials.set(source, material);
    }
    return material;
  };
  const cutMetal = forFlight(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.58,
      roughness: 0.21,
      emissive: 0xffeed2,
      emissiveIntensity: 0.13,
    }),
  );
  const trimDie = createRelicTrim(r);
  const flyingTrim = forFlight(trimDie.material);
  const makeDisc: DiscFactory = (finish, airborne) => {
    const { cobalt, vermilion, bezel, rim: edge } = skinFor(finish);
    const coin = new THREE.Group();
    coin.add(shadowed(new THREE.Mesh(rimGeometry, edge)));
    const washer = typeof finish === 'string' && finish.startsWith('washer/');
    if (washer) coin.add(shadowed(new THREE.Mesh(innerWall, washerMetal)));
    const geometry = washer ? washerFace : faceGeometry;
    const front = shadowed(new THREE.Mesh(geometry, washer ? washerMetal : cobalt));
    front.position.z = lip;
    const back = shadowed(new THREE.Mesh(geometry, washer ? washerMetal : vermilion));
    back.position.z = -lip;
    back.rotation.y = Math.PI;
    coin.add(front, back);
    for (const z of [lip, -lip]) {
      const ring = new THREE.Mesh(finish === undefined ? bezelGeometry : tierBezelGeometry, bezel);
      ring.position.z = z;
      coin.add(ring);
    }
    const notch = new THREE.Mesh(nickGeometry, nick);
    notch.position.y = r * 0.985;
    coin.add(notch);
    if (airborne) {
      coin.renderOrder = FLIGHT_ORDER;
      const ring = new THREE.Mesh(trimRing, trim);
      coin.add(ring, new THREE.Mesh(steelRing, steel));
      for (const mesh of coin.children) {
        if (mesh instanceof THREE.Mesh) mesh.material = forFlight(mesh.material);
      }
      if (finish === undefined || typeof finish === 'string' || finish === PURPLE_FINISH)
        mountScoreRim(coin, ring, dies, cutMetal);
    }
    coin.add(new THREE.Mesh(trimDie.geometry, airborne ? flyingTrim : trimDie.material));
    return coin;
  };
  return Object.assign(makeDisc, {
    /** Coat every chip material, present and future. */
    setDresser(next: ChipDresser) {
      dresser = next;
      for (const [material, kind] of surfaces) next(material, kind);
    },
    trimCanvas: trimDie.canvas,
    setRelics(relics: readonly RelicId[]) {
      trimDie.setRelics(relics);
      flyingTrim.visible = trimDie.material.visible;
    },
  });
}

export interface DiscState {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly face: Face;
  /** A Mint tier's finish or `NEGA_FINISH`; absent for a plain Contract chip. */
  readonly finish?: ChipFinish;
  readonly resting?: boolean;
  readonly braided?: boolean;
  readonly banked?: boolean;
  /** World depth in front of the board face (a PLONK falling in over the gallery glass). */
  readonly lift?: number;
}

export interface FlyingChip {
  id: number;
  face: Face;
  at: THREE.Vector3;
}

export interface DiscsView {
  readonly root: THREE.Group;
  /** Show exactly these discs; others are hidden. */
  sync(discs: readonly DiscState[]): void;
  scoreEvent(event: LedgerEvent): void;
  clearScores(): void;
  /** Show each chip's points as a loss: this launch subtracts them. */
  setDebit(on: boolean): void;
  /** Hide a live disc while something else stands in for it (the band ride). */
  setHidden(id: number, hidden: boolean): void;
  /** Visible airborne chips and their outer rim radius in world units. */
  /** A crowded Contract flight shares a single high-detail trail. */
  isCrowded(): boolean;
  forEachFlying(visit: (chip: THREE.Object3D, radius: number) => void): void;
  /** World position of a live disc, if it is on the board. */
  flyingPosition(id: number): THREE.Vector3 | null;
  positionOf(id: number): THREE.Vector3 | null;
  /** The one chip still in the air, or null while there are none or several. The object is reused. */
  soleFlying(): FlyingChip | null;
  /** Unhide everything and clear trails. */
  reset(): void;
  /**
   * `played` gives the seconds of its drop a chip moved through since the last update
   * (`Playback.played`, `Flights.played`); the whole frame if left out.
   */
  update(dt: number, pull?: number, played?: (id: number) => number): void;
  /** Draw every chip this many times its usual size (Heavy Coin widens the PLONKS). */
  setScale(scale: number): void;
}

export const TRAIL_POINTS = 24;
const SINGLE_INDICES = (TRAIL_POINTS - 1) * 6;
/** The soft shadow a chip throws on the glass. */
const SHADOW = new THREE.Color(0x050506);
const scoreDigits = new Intl.NumberFormat('en-US');
// Keep the mobile HUD's M/B/T units without rounding up into a tier the chip hasn't earned.
const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
  roundingMode: 'trunc',
});
const scoreFigure = (n: number) =>
  n < 1e6 ? scoreDigits.format(n) : n < 1e15 ? compact.format(n) : formatBoardTotal(n);
/** How far a chip banks at full steering force, in radians. */
const STEER_BANK = 0.55;
/** Radians a second a PLONK leaves the drop track turning at. */
const LAUNCH_SPIN = 2.4;
/** A frame-to-frame jump longer than this is a cut (seam crossing), not motion. */
const CUT = 1;

interface Trail {
  readonly mesh: THREE.Mesh;
  readonly points: THREE.Vector3[];
  colour: THREE.Color;
  /** Length drawn last frame, so a bounce lets the tail catch up instead of cutting it. */
  reach: number;
}

/** How far the light behind a PLONK reaches: a cap in chip radii, and seconds of travel. */
const WAKE = {
  crowded: { radii: 3, seconds: 0.1 },
  plain: { radii: 6.5, seconds: 0.34 },
  charged: { radii: 8, seconds: 0.38 },
  helix: { radii: 9, seconds: 0.27 },
} as const;

/** Chip radii per second the tail closes up after the PLONK slows. */
const WAKE_CATCH_UP = 16;
/** Chip radii between the points kept behind a chip: 24 of them span the longest wake at any
 * refresh rate. */
const WAKE_STEP = 0.36;

export function createTrail(material: THREE.Material): Trail {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 4 * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(TRAIL_POINTS * 4 * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  // Every strip, single, braided or helix, writes its two edges as neighbouring vertices.
  const across = new Float32Array(TRAIL_POINTS * 4);
  for (let i = 0; i < across.length; i++) across[i] = i % 2 ? -1 : 1;
  geometry.setAttribute('across', new THREE.BufferAttribute(across, 1));
  const index: number[] = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  // Two strips share the same buffer and draw call when the helix is active.
  for (let i = 0; i < TRAIL_POINTS - 1; i++) {
    for (let j = 0; j < 2; j++) {
      const a = i * 4 + j * 2;
      index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    }
  }
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'PLONK trail';
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  return { mesh, points: [], colour: new THREE.Color(), reach: 0 };
}

const braidBlue = new THREE.Color(0x4e9eff);
const braidRed = new THREE.Color(0xf36c50);

export function drawTrail(
  trail: Trail,
  width: number,
  reach = Infinity,
  braidPhase?: number,
  pull = 0,
  helix = false,
  phase = 0,
): void {
  const position = trail.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const colour = trail.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
  const { points } = trail;
  const count = points.length;
  let travelled = 0;
  let drawn = count;
  for (let i = 0; i < count; i++) {
    const p = points[i]!;
    const ahead = points[Math.max(0, i - 1)]!;
    const behind = points[Math.min(count - 1, i + 1)]!;
    if (i > 0) travelled += ahead.distanceTo(p);
    let nx = -(ahead.y - behind.y);
    let ny = ahead.x - behind.x;
    const length = Math.hypot(nx, ny) || 1;
    const clipped = braidPhase === undefined && travelled >= reach;
    const overshoot = clipped ? Math.min(1, (travelled - reach) / (ahead.distanceTo(p) || 1)) : 0;
    const x = p.x + (ahead.x - p.x) * overshoot;
    const y = p.y + (ahead.y - p.y) * overshoot;
    const fade =
      braidPhase === undefined ? Math.max(0, 1 - travelled / reach) : 1 - i / TRAIL_POINTS;
    // Full behind the chip, then a long taper to a point.
    const girth = width * (braidPhase === undefined && !helix ? fade ** 0.7 : fade);
    nx = (nx / length) * girth;
    ny = (ny / length) * girth;
    // Deflect only the fading wake. The head and every physics sample stay put.
    const bent = x + pull * width * 1.7 * (1 - fade) ** 2;
    const alpha = 0.94 * fade;
    if (helix) {
      const twist = phase - (1 - fade) * 9.4;
      const wave = Math.cos(twist) * 1.05;
      const depth = Math.sin(twist);
      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1;
        const center = wave * side;
        const half = 0.3 + 0.08 * depth * side;
        const ink = k ? 1 : 0.22;
        const v = 4 * i + 2 * k;
        position.setXYZ(v, bent + nx * (center + half), y + ny * (center + half), p.z);
        position.setXYZ(v + 1, bent + nx * (center - half), y + ny * (center - half), p.z);
        const { r, g, b } = trail.colour;
        for (let j = v; j <= v + 1; j++)
          colour.setXYZW(
            j,
            r * ink + 1 - ink,
            g * ink + 0.84 * (1 - ink),
            b * ink + 0.54 * (1 - ink),
            alpha * (0.79 + 0.21 * depth * side),
          );
      }
    } else if (braidPhase !== undefined) {
      // Two coloured edges twist across each other as the survivor moves.
      const twist = Math.cos(braidPhase - i * 0.42);
      position.setXYZ(i * 2, bent + nx * twist, y + ny * twist, p.z);
      position.setXYZ(i * 2 + 1, bent - nx * twist, y - ny * twist, p.z);
      colour.setXYZW(i * 2, braidBlue.r, braidBlue.g, braidBlue.b, fade);
      colour.setXYZW(i * 2 + 1, braidRed.r, braidRed.g, braidRed.b, fade);
    } else {
      position.setXYZ(i * 2, bent + nx, y + ny, p.z);
      position.setXYZ(i * 2 + 1, bent - nx, y - ny, p.z);
      const { r, g, b } = trail.colour;
      colour.setXYZW(i * 2, r, g, b, alpha);
      colour.setXYZW(i * 2 + 1, r, g, b, alpha);
    }
    if (clipped) {
      drawn = i + 1;
      break;
    }
  }
  trail.mesh.geometry.setDrawRange(
    helix ? SINGLE_INDICES : 0,
    Math.max(0, drawn - 1) * (helix ? 12 : 6),
  );
  position.needsUpdate = true;
  colour.needsUpdate = true;
}

/** One gilded silhouette for the chip selected by Kingmaker at settlement. */
function createCrown() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.83, 0);
  shape.lineTo(-1.08, 1.02);
  shape.lineTo(-0.45, 0.58);
  shape.lineTo(0, 1.32);
  shape.lineTo(0.45, 0.58);
  shape.lineTo(1.08, 1.02);
  shape.lineTo(0.83, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const positions = geometry.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const gold = new THREE.Color(y === 0 ? 0xb56109 : y < 1 ? 0xffb919 : 0xfff3aa);
    colors.setXYZ(i, gold.r, gold.g, gold.b);
  }
  geometry.setAttribute('color', colors);
  const crown = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    }),
  );
  crown.name = 'Kingmaker crown';
  crown.renderOrder = 55;
  crown.visible = false;
  return crown;
}

interface Entry {
  object: THREE.Object3D;
  finish: ChipFinish | undefined;
  readonly trail: Trail;
  /** The soft shadow the chip throws on the glass under it. */
  readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  turns: number;
  face: Face;
  spin: number;
  readonly motion: ChipMotion;
  /** How far it has moved since the motion was last stepped, in scene units. */
  dx: number;
  dy: number;
  hidden: boolean;
  live: boolean;
  resting: boolean;
  banked: boolean;
  braided: boolean;
  braidPhase: number;
  readonly last: THREE.Vector3;
}

/**
 * Pooled discs for drop playback: roll, face half-turns, a soft shadow on the glass under each
 * chip, tinted by the face showing, and a fading trail in that face's colour.
 */
export function createDiscsView(
  frame: CabinetFrame,
  makeDisc: (finish?: ChipFinish, airborne?: boolean) => THREE.Object3D,
  radius: number,
  prefs: Prefs,
  particles?: Pick<Particles, 'burst'>,
  lens?: Pick<ReturnType<typeof createSeamLens>, 'beginPower' | 'addPower'>,
): DiscsView {
  const root = new THREE.Group();
  root.name = 'discs';
  const pool = new Map<number, Entry>();
  const light = createPlonkLight(prefs, frame.worldWidth / 2 - 0.2, frame.worldHeight / 2);
  let helixPhase = 0;
  const crown = createCrown();
  let winner: number | undefined;
  let crownAge = 0;
  const evolution = createEvolution(prefs);
  root.add(light.root, light.reflections, crown, evolution.root);
  const batchLanded = createLandedChips(root);
  // Build landed batches now, empty, so their shaders compile with the board's instead of when the
  // first chip settles mid-drop. A finished chip's bezel is another recipe than the plain one's,
  // so the black chip stands in for all of those.
  batchLanded([makeDisc(), makeDisc(NEGA_FINISH)]);
  batchLanded([]);
  // Likewise the flying batches, from a sample chip wearing each score rim in turn: the warm-up
  // compiles hidden objects, the frame never draws an empty batch.
  const flying = createFlyingChips(root);
  let chipScale = 1;
  const flightSample = makeDisc(undefined, true);
  flying.begin();
  for (let tier = 0; tier <= POWER_STEPS.length; tier++) {
    setScoreRim(flightSample, tier);
    flying.add(flightSample);
  }
  flying.add(makeDisc(NEGA_FINISH, true));
  flying.begin();
  flying.end();
  /** The batches draw this pose: where the coin is, plus how it is bent by its last hit. */
  const pose = (entry: Entry): void => {
    entry.object.updateMatrix();
    bendPose(entry.object.matrix.elements, entry.motion, radius * chipScale);
    entry.object.matrixWorldNeedsUpdate = true;
  };
  const addFlying = (entry: Entry): void => {
    if (!entry.live || entry.resting || !entry.object.visible) return;
    pose(entry);
    flying.add(entry.object);
  };
  function drawFlying(): void {
    flying.begin();
    pool.forEach(addFlying);
    flying.end();
  }
  const landed = new Map<number, DiscState>();
  function drawLanded(): void {
    const objects: THREE.Object3D[] = [];
    for (const entry of pool.values()) {
      if (!entry.live || !entry.resting) continue;
      pose(entry);
      objects.push(entry.object);
    }
    batchLanded(objects);
  }
  const sole: FlyingChip = { id: 0, face: 0, at: new THREE.Vector3() };
  const hiddenBeforeSpawn = new Set<number>();
  let scoreOrder = 0;
  let crowded = false;
  /** A dark-edge launch takes its points away, so its labels count down from the first hit. */
  let debit = false;
  let leader: Entry | undefined;
  const tags = new Map<
    number,
    {
      object: ScoreLabel;
      number: HTMLSpanElement;
      calculation: HTMLElement;
      base: HTMLSpanElement;
      factor: HTMLSpanElement;
      points: number;
      tier: number;
      promoted: number;
      heat: number;
      fusion: number;
      sparkWait: number;
      landed: number;
    }
  >();
  function clearScores(): void {
    crowded = false;
    leader = undefined;
    winner = undefined;
    crown.visible = false;
    for (const tag of tags.values()) tag.object.removeFromParent();
    for (const entry of pool.values()) setScoreRim(entry.object, 0);
    tags.clear();
    lens?.beginPower();
    evolution.begin();
    evolution.flush();
    light.begin(0);
    light.flush();
  }
  function scoreTag(id: number, tally: Tally): void {
    let tag = tags.get(id);
    if (!tag) {
      const label = document.createElement('div');
      label.className = 'disc-score';
      label.setAttribute('aria-hidden', 'true');
      if (debit) label.dataset.debit = '';
      const number = document.createElement('span'),
        calculation = document.createElement('small'),
        base = document.createElement('span'),
        factor = document.createElement('span');
      calculation.append(base, factor);
      label.append(number, calculation);
      const object = new ScoreLabel(label, number, calculation);
      root.add(object);
      tag = {
        object,
        number,
        calculation,
        base,
        factor,
        points: 0,
        tier: 0,
        promoted: EVOLUTION_SECONDS,
        heat: 0,
        fusion: 0,
        sparkWait: 0,
        landed: 0,
      };
      tags.set(id, tag);
    }
    if (tally !== DISC_START) tag.object.box.priority = ++scoreOrder;
    const value = settle(tally).raw;
    tag.points = value;
    const points = (debit && value > 0 ? '−' : '') + scoreFigure(value) + ' pts';
    if (tag.number.textContent !== points) tag.number.textContent = points;
    const tier = lightTier(value);
    if (tag.tier !== tier) {
      tag.promoted = tier > tag.tier ? 0 : EVOLUTION_SECONDS;
      tag.tier = tier;
      tag.object.element.dataset.tier = String(tier);
    }
    // A flip changes what the next hit earns. Both operands belong to the
    // same PLONK, even when only its base changes for the rest of the drop.
    const mult = tally.multMilli;
    tag.heat = rimHeat(mult);
    const engraving = mult >= 100_000 ? 'gold' : mult >= 10_000 ? 'ruby' : '';
    if (tag.factor.dataset.finish !== engraving) tag.factor.dataset.finish = engraving;
    tag.calculation.hidden = mult === DISC_START.multMilli;
    if (!tag.calculation.hidden) {
      tag.base.textContent = scoreFigure(tally.chips);
      tag.factor.textContent =
        '×' +
        (mult > 100000 ? scoreDigits.format(mult / 1000) : formatMilli(mult, mult % 10 ? 3 : 2));
    }
  }
  // Only Contract playback creates tags. Mint flights share this view and can
  // have dozens of independent lane IDs.
  function scoreEvent(event: LedgerEvent): void {
    if (event.kind === 'relic' && event.fusion) {
      tags.get(event.fusion.otherId)?.object.removeFromParent();
      tags.delete(event.fusion.otherId);
    }
    if (event.kind === 'launch') scoreTag(event.discId, DISC_START);
    if ('twinId' in event && event.twinId !== undefined) scoreTag(event.twinId, DISC_START);
    if ('after' in event && !event.global) scoreTag(event.discId, event.after);
    if (event.kind === 'relic' && event.relic === 'kingmaker' && !event.cardStamp) {
      winner = event.discId;
      crownAge = 0;
      const tag = tags.get(winner);
      if (tag) tag.landed = 0.7;
    }
    if (event.kind === 'relic' && event.fusion) {
      const survivor = tags.get(event.discId);
      if (survivor) survivor.fusion = 1;
    }
    if (event.kind === 'bin') {
      const tag = tags.get(event.discId);
      if (tag) tag.landed = 0.7;
    }
  }
  const sizeEntry = (entry: Entry): void => {
    entry.object.scale.setScalar(chipScale);
    entry.halo.scale.setScalar(radius * 3.4 * chipScale);
  };
  const trailMaterial = createTrailMaterial();
  // Compile with the actual four-component vertex colours. Reuse
  // this buffer on the first flight instead of keeping a spare trail alive.
  let firstTrail: Trail | undefined = createTrail(trailMaterial);
  firstTrail.mesh.visible = false;
  root.add(firstTrail.mesh);
  const haloGeometry = new THREE.PlaneGeometry(1, 1);
  const haloTexture = glowTexture();

  // Short-range physical tracking lights riding just above the active airborne chip(s), so
  // rolling chips glint off surrounding steel pins, brass parts and the smoked glass underneath.
  const CHIP_LIGHT_COUNT = 2;
  const chipLights = Array.from({ length: CHIP_LIGHT_COUNT }, () => {
    const light = new THREE.PointLight(0x8fbbef, 0, 1.9, 1.6);
    root.add(light);
    return { light, targetColor: new THREE.Color(0x8fbbef), targetIntensity: 0 };
  });
  const LIGHT_COBALT = new THREE.Color(0x8fbbef);
  const LIGHT_VERMILION = new THREE.Color(0xeca187);
  const LIGHT_NEGA = new THREE.Color(0xac5143);
  const LIGHT_FUSION = new THREE.Color(FUSION_LIGHT);
  const LIGHT_BANKED = new THREE.Color(0xedd089);

  /** Show the face it has, with no turn left to run. */
  const show = (entry: Entry): void => {
    faceAt(entry.motion, entry.turns * Math.PI);
    entry.object.rotation.y = entry.motion.turn.at;
  };
  /** Which way a turn on its own axis looks from the front: the far side runs the other way. */
  const facing = (entry: Entry): number => Math.sign(Math.cos(entry.motion.turn.at)) || 1;

  const clearTrail = (entry: Entry): void => {
    entry.trail.points.length = 0;
    entry.trail.reach = 0;
    drawTrail(entry.trail, 0);
  };

  return {
    root,
    sync(discs) {
      const seen = new Set<number>();
      // Stack overlapping resting chips cleanly in Z (oldest id at the bottom) to avoid z-fighting.
      const restingZ = new Map<number, number>();
      const placed: { x: number; y: number; z: number }[] = [];
      const stackDistSq = radius * 1.95 * (radius * 1.95);
      // Most frames only the flying chips have moved. Rebuild the stacks when a
      // chip lands, bounces in its pocket, changes finish or leaves the board.
      const restingDiscs = discs.filter((d) => d.resting === true);
      const changed =
        restingDiscs.length !== landed.size ||
        restingDiscs.some((d) => {
          const old = landed.get(d.id);
          return (
            !old ||
            old.x !== d.x ||
            old.y !== d.y ||
            old.face !== d.face ||
            old.finish !== d.finish ||
            old.lift !== d.lift ||
            old.banked !== d.banked ||
            old.braided !== d.braided ||
            pool.get(d.id)?.hidden
          );
        });
      if (changed) {
        landed.clear();
        restingDiscs.sort((a, b) => a.id - b.id);
        for (const d of restingDiscs) {
          landed.set(d.id, d);
          const p = frame.toWorld(d.x, d.y, 0);
          let z = SLAB_Z;
          for (const prev of placed) {
            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            if (dx * dx + dy * dy < stackDistSq) z = Math.max(z, prev.z + 2 * HALF_DEPTH);
          }
          restingZ.set(d.id, z);
          placed.push({ x: p.x, y: p.y, z });
        }
      }
      let airborne = 0;
      let best = -Infinity;
      leader = undefined;
      for (const disc of discs) {
        seen.add(disc.id);
        const resting = disc.resting === true;
        if (resting && !changed) continue;
        let entry = pool.get(disc.id);
        if (!entry) {
          const object = makeDisc(disc.finish, !resting);
          // `pose` writes the matrix, so the scene must not rebuild it.
          object.matrixAutoUpdate = false;
          object.rotation.y = disc.face * Math.PI;
          const halo = new THREE.Mesh(
            haloGeometry,
            new THREE.MeshBasicMaterial({
              map: haloTexture,
              color: SHADOW,
              transparent: true,
              opacity: 0.3,
              depthWrite: false,
            }),
          );
          halo.scale.setScalar(radius * 3.4);
          halo.renderOrder = 19;
          entry = {
            object,
            finish: disc.finish,
            trail: firstTrail ?? createTrail(trailMaterial),
            halo,
            turns: disc.face,
            face: disc.face,
            spin: 0,
            motion: createChipMotion(),
            dx: 0,
            dy: 0,
            hidden: hiddenBeforeSpawn.delete(disc.id),
            live: false,
            resting,
            banked: false,
            braided: false,
            braidPhase: 0,
            last: new THREE.Vector3(),
          };
          pool.set(disc.id, entry);
          firstTrail = undefined;
          root.add(object, entry.trail.mesh, halo);
          sizeEntry(entry);
        }
        if (disc.finish !== entry.finish || resting !== entry.resting) {
          // Landed chips return to ordinary scene depth inside their payout pocket.
          root.remove(entry.object);
          entry.object = makeDisc(disc.finish, !resting);
          entry.object.matrixAutoUpdate = false;
          entry.object.rotation.y = entry.motion.turn.at;
          entry.finish = disc.finish;
          root.add(entry.object);
          sizeEntry(entry);
        }
        if (resting) entry.hidden = false;
        if (!entry.live || (entry.resting && !resting)) {
          // A chip coming onto the board shows its face at once, without a turn.
          entry.face = disc.face;
          entry.turns = disc.face;
          entry.spin = 0;
          // A straight fall still turns a little, one way or the other.
          entry.motion.spin = resting ? 0 : disc.id % 2 ? LAUNCH_SPIN : -LAUNCH_SPIN;
          show(entry);
        } else if (disc.face !== entry.face) {
          entry.face = disc.face;
          entry.turns += 1;
          // While hidden (riding the band) the flip happens out of sight.
          if (prefs.reducedMotion || entry.hidden) show(entry);
        }
        const surface = resting ? (restingZ.get(disc.id) ?? SLAB_Z) : 0;
        const next = frame.toWorld(disc.x, disc.y, surface + DISC_Z + (disc.lift ?? 0));
        if (!entry.live || next.distanceTo(entry.last) > CUT) {
          clearTrail(entry);
          cutPath(entry.motion);
          entry.dx = entry.dy = 0;
        } else {
          if (resting || entry.resting) clearTrail(entry);
          const dx = next.x - entry.last.x;
          entry.dx += dx;
          entry.dy += next.y - entry.last.y;
          // In its pocket it rolls with the floor, and stops when it stops.
          if (resting) entry.spin -= (dx / radius) * facing(entry);
        }
        entry.resting = resting;
        if (disc.braided && !entry.braided) {
          clearTrail(entry);
          entry.braidPhase = 0;
        }
        entry.braided = !!disc.braided;
        entry.banked = !!disc.banked;
        if (resting) {
          entry.turns = disc.face;
          show(entry);
        }
        entry.live = true;
        entry.last.copy(next);
        entry.object.position.copy(next);
        entry.object.rotation.z = entry.spin;
        entry.object.visible = !entry.hidden;
        if (!resting && !entry.hidden && tags.size) {
          airborne++;
          const points = tags.get(disc.id)?.points ?? 0;
          if (points > best) {
            best = points;
            leader = entry;
          }
        }
        // The key light falls from upper left. Only the banked glow stays centred.
        const offset = entry.banked ? 0 : radius * chipScale * 0.22;
        entry.halo.position.set(next.x + offset, next.y - offset * 1.4, surface + 0.004);
        entry.halo.visible = !entry.hidden;
      }
      // Enter at four, return to full detail at two. This avoids flicker when
      // a chip repeatedly crosses the seam. Untagged Mint flights stay independent.
      crowded = airborne >= (crowded ? 3 : 4);
      for (const [id, entry] of pool) {
        if (!entry.live || seen.has(id)) continue;
        entry.live = false;
        entry.object.visible = false;
        entry.halo.visible = false;
        clearTrail(entry);
      }
      if (changed) drawLanded();
      drawFlying();
    },
    setHidden(id, hidden) {
      const entry = pool.get(id);
      if (!entry) {
        if (hidden) hiddenBeforeSpawn.add(id);
        else hiddenBeforeSpawn.delete(id);
        return;
      }
      entry.hidden = hidden;
      entry.object.visible = entry.live && !hidden;
      entry.halo.visible = entry.live && !hidden;
      if (entry.resting) drawLanded();
      if (hidden) {
        clearTrail(entry);
        show(entry);
      }
      drawFlying();
    },
    isCrowded: () => crowded,
    forEachFlying(visit) {
      const outerRadius = radius * chipScale * (STEEL_RADIUS + STEEL_TUBE);
      for (const entry of pool.values()) {
        if (entry.live && !entry.resting && entry.object.visible) visit(entry.object, outerRadius);
      }
    },
    flyingPosition(id) {
      const entry = pool.get(id);
      return entry?.live && !entry.resting && !entry.hidden ? entry.object.position : null;
    },
    positionOf(id) {
      const entry = pool.get(id);
      return entry?.live ? entry.object.position : null;
    },
    soleFlying() {
      let count = 0;
      for (const [id, entry] of pool) {
        if (!entry.live || entry.resting) continue;
        if (++count > 1) return null;
        sole.id = id;
        sole.face = entry.face;
        sole.at = entry.last;
      }
      return count ? sole : null;
    },
    setScale(scale) {
      if (scale === chipScale) return;
      chipScale = scale;
      for (const entry of pool.values()) sizeEntry(entry);
      drawFlying();
      if (landed.size) {
        drawLanded();
        // The shadow offset also depends on scale.
        for (const id of landed.keys()) {
          const e = pool.get(id)!;
          const offset = e.banked ? 0 : radius * chipScale * 0.22;
          e.halo.position.set(e.last.x + offset, e.last.y - offset * 1.4, e.halo.position.z);
        }
      }
    },
    scoreEvent,
    clearScores,
    setDebit(on) {
      debit = on;
    },
    reset() {
      clearScores();
      hiddenBeforeSpawn.clear();
      for (const entry of pool.values()) {
        entry.hidden = false;
        show(entry);
        clearTrail(entry);
      }
      for (const slot of chipLights) {
        slot.targetIntensity = 0;
        slot.light.intensity = 0;
      }
    },
    update(dt, pull = 0, played) {
      // Keep the existing two physical lights. Higher-value chips get priority
      // and a tie keeps launch order. All chips retain their coloured rims.
      let first: Entry | undefined, second: Entry | undefined;
      let bright = -1,
        next = -1;
      let settling = false;
      lens?.beginPower();
      helixPhase = (helixPhase + dt * 6) % (Math.PI * 2);
      evolution.begin();
      light.begin(dt);
      if (winner !== undefined) {
        const chip = pool.get(winner);
        crownAge += dt;
        crown.visible = !!chip?.live && !chip.hidden && crownAge < 0.4;
        if (chip && crown.visible) {
          const r = radius * chipScale;
          const rise = prefs.reducedMotion ? 1 : THREE.MathUtils.smoothstep(crownAge, 0, 0.12);
          crown.position.copy(chip.last);
          crown.position.y = Math.min(
            frame.worldHeight / 2 - 1.4 * r,
            chip.last.y + (0.5 + 0.5 * rise) * r,
          );
          crown.position.z += 0.1;
          crown.scale.setScalar(r * (0.75 + 0.25 * rise));
          crown.material.opacity = 1 - THREE.MathUtils.smoothstep(crownAge, 0.28, 0.4);
        }
        if (crownAge >= 0.4) winner = undefined;
      }
      for (const [id, entry] of pool) {
        const tag = tags.get(id);
        if (tag) tag.promoted += dt;
        if (tag) {
          const { object } = tag;
          tag.landed = Math.max(0, tag.landed - dt);
          object.visible =
            prefs.popups && entry.live && !entry.hidden && (!entry.resting || tag.landed > 0);
          if (object.visible) {
            object.position.copy(entry.object.position);
            object.box.above = entry.resting ? object.position.y < 0 : id % 2 === 0;
            const halo = tag.tier >= 6 ? 2.58 : tag.tier >= 2 ? 2.16 : 1.7;
            object.clearance = radius * chipScale * (id === winner ? 2.65 : halo);
            const tint = entry.resting
              ? 'bank'
              : entry.finish === PURPLE_FINISH
                ? 'purple'
                : entry.face
                  ? 'red'
                  : 'blue';
            if (object.element.dataset.tint !== tint) object.element.dataset.tint = tint;
          }
        }
        if (!entry.live) {
          entry.trail.mesh.visible = false;
          continue;
        }
        const { motion } = entry;
        const scaled = radius * chipScale;
        const span = played ? played(id) : dt;
        const bent = entry.resting && ringing(motion);
        if (!entry.resting || bent || entry.dx || entry.dy)
          stepMotion(
            motion,
            dt,
            span,
            entry.dx / scaled,
            entry.dy / scaled,
            entry.turns * Math.PI,
            entry.resting ? 0 : pull * STEER_BANK,
            prefs.reducedMotion,
          );
        entry.dx = entry.dy = 0;
        // Landed PLONKS are drawn once and kept. Draw them again only while one still rings.
        if (entry.resting) settling ||= bent || ringing(motion);
        else {
          entry.spin += motion.spin * motionTime(dt, span) * facing(entry);
          entry.object.rotation.set(0, motion.turn.at + motion.lean, entry.spin);
        }
        // A real shadow is the absence of light, not a colour: it stays neutral. (A banked chip's
        // gold glow is a signal, not a shadow, and keeps its colour.)
        if (entry.banked) entry.halo.material.color.setHex(0xedc675);
        else entry.halo.material.color.copy(SHADOW);
        entry.halo.material.opacity = entry.banked ? 0.85 : 0.52;
        const tint = chipTrailColour(entry.face, entry.finish);
        const detail = !crowded || entry === leader;
        if (!entry.resting && !entry.hidden) {
          const power = tag?.tier ?? 0;
          setScoreRim(entry.object, power);
          if (power > bright) {
            second = first;
            next = bright;
            first = entry;
            bright = power;
          } else if (power > next) {
            second = entry;
            next = power;
          }
          if (tag) {
            if (detail)
              evolution.add(entry.object.position, radius * chipScale, tag.tier, tag.promoted);
            if (detail) lens?.addPower(entry.object.position, radius * chipScale, tag.tier);
            light.add(entry.object, radius * chipScale, tint, tag.tier, tag.fusion, tag.heat);
            tag.fusion = Math.max(0, tag.fusion - dt / 0.4);
          }
        }
        entry.trail.mesh.visible =
          entry.live && !entry.resting && !entry.hidden && !prefs.reducedMotion;
        if (!entry.trail.mesh.visible) {
          if (entry.trail.points.length) clearTrail(entry);
          continue;
        }
        const { points } = entry.trail;
        const head = points[0];
        const distance = head ? Math.hypot(head.x - entry.last.x, head.y - entry.last.y) : 0;
        const r = radius * chipScale;
        const tier = tag?.tier ?? 0;
        // Deposit a fleck on the previous sample, never across a rail cut.
        if (detail && particles && prefs.flashes && tag && tier >= 2 && head && distance > 0.0001) {
          tag.sparkWait -= dt;
          if (tag.sparkWait <= 0) {
            tag.sparkWait = 0.05;
            particles.burst({
              at: head,
              colour: tier >= 4 ? tint : 0xfff4c7,
              count: 1,
              speed: 0.45,
              life: 0.26,
              size: r * 0.52,
            });
          }
        }
        // Give a high mult its own wake even when the chip still has very little base.
        const heat = tag?.heat ?? 0;
        const charged = detail && (tier >= 3 || heat >= 0.42);
        const helix = detail && (tier >= 5 || heat >= 0.85) && !entry.braided;
        const wake = !detail
          ? WAKE.crowded
          : helix
            ? WAKE.helix
            : charged
              ? WAKE.charged
              : WAKE.plain;
        const reach = Math.max(
          Math.min(wake.radii * r, (distance * wake.seconds) / Math.max(dt, 0.001)),
          Math.min(entry.trail.reach, wake.radii * r) - WAKE_CATCH_UP * r * dt,
        );
        entry.trail.reach = reach;
        const kept = points[1];
        if (
          head &&
          kept &&
          distance > 0.0001 &&
          !helix &&
          !entry.braided &&
          head.distanceToSquared(kept) < (WAKE_STEP * r) ** 2
        ) {
          // Still close to the last kept point: carry the head along instead of adding one.
          head.copy(entry.last).setZ(0.006);
        } else if (!head || distance > 0.0001) {
          // Keep the two strands resolved even at 4× playback.
          const steps = helix && head ? Math.min(12, Math.ceil(distance / (0.48 * r))) : 1;
          for (let i = 1; i <= steps; i++) {
            const point = points.length >= TRAIL_POINTS ? points.pop()! : new THREE.Vector3();
            if (head && i < steps) point.lerpVectors(head, entry.last, i / steps);
            else point.copy(entry.last);
            points.unshift(point.setZ(0.006));
          }
          if (entry.braided) entry.braidPhase += 0.42;
        } else if (points.length > 1) {
          // Standing still: let the tail catch up.
          points.pop();
        }
        entry.trail.colour
          .setHex(tint)
          .multiplyScalar(!detail ? 1 : charged ? 2.2 : 1 + 0.16 * tier);
        drawTrail(
          entry.trail,
          r * (entry.braided ? 0.92 : !detail ? 0.6 : charged ? 0.92 : 0.8),
          Math.max(0.0001, reach),
          entry.braided ? entry.braidPhase : undefined,
          pull,
          helix,
          helixPhase,
        );
      }

      evolution.flush();
      light.flush(!crowded);
      if (settling) drawLanded();
      drawFlying();

      // Track up to two airborne chips with subtle physical point lights so nearby pins and glass
      // physically reflect the chip's position and polarity.
      const ease = 1 - Math.exp(-dt * 14);
      for (let i = 0; i < chipLights.length; i++) {
        const slot = chipLights[i]!;
        const disc = i === 0 ? first : second;
        if (disc) {
          // Placed just behind the chip's front face
          // so `dot(N, L) <= 0` on the chip itself (no self-blowout), while still illuminating
          // nearby steel pin barrels and casting a crisp reflection onto the smoked glass below.
          slot.light.position.set(disc.last.x, disc.last.y, 0.028);
          if (disc.finish === NEGA_FINISH) {
            slot.targetColor.copy(LIGHT_NEGA);
            slot.targetIntensity = 0.32;
          } else if (disc.banked) {
            slot.targetColor.copy(LIGHT_BANKED);
            slot.targetIntensity = 0.52;
          } else if (disc.finish === PURPLE_FINISH) {
            slot.targetColor.copy(LIGHT_FUSION);
            slot.targetIntensity = 0.56;
          } else if (disc.face === 1) {
            slot.targetColor.copy(LIGHT_VERMILION);
            slot.targetIntensity = 0.45;
          } else {
            slot.targetColor.copy(LIGHT_COBALT);
            slot.targetIntensity = 0.4;
          }
          const power =
            prefs.flashes && !prefs.reducedMotion
              ? (i === 0 ? bright : next) / POWER_STEPS.length
              : 0;
          if (power >= 7 / POWER_STEPS.length) {
            slot.targetColor.lerp(LIGHT_FUSION, 0.24);
            slot.targetIntensity *= 2.5;
          } else slot.targetIntensity *= 1 + power * 0.85;
          slot.light.distance = 1.9 + power * (power >= 7 / POWER_STEPS.length ? 1.56 : 0.68);
          slot.light.color.lerp(slot.targetColor, ease);
        } else {
          slot.targetIntensity = 0;
        }
        slot.light.intensity += (slot.targetIntensity - slot.light.intensity) * ease;
      }
    },
  };
}
