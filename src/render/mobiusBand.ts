import type { ChipFinish } from './finishes.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PHYSICS, twistedRails, type Cabinet, type Face, type Side } from '../core/index.ts';
import { createBandReveal, inwardIndex } from './bandReveal.ts';
import { DISC_Z } from './discsView.ts';
import {
  backWallZ,
  CASE_BACK,
  CASE_FRONT,
  CASE_RIM,
  LOOP_DEPTH,
  RAIL_HOUSING,
} from './cabinetView.ts';
import { drawnDiscRadius, type CabinetFrame } from './coords.ts';
import { bandMaterial, gunmetalMaterial, interiorMaterial } from './materials.ts';
import {
  chipTrailColour,
  FACE_GLOW,
  FUSION_LIGHT,
  NEGA_FINISH,
  PALETTE,
  PURPLE_FINISH,
} from './palette.ts';
import {
  airPuffTexture,
  escherTessellationTexture,
  glowTexture,
  shadowTexture,
} from './textures.ts';
import { createTrailMaterial } from './trailMaterial.ts';

/**
 * The rest of the Möbius strip. The board is the front straight of a loop; the band leaves
 * each rail, curls behind the board and carries a half-twist across the back, so board and
 * band together are one surface with one edge. A disc that goes through a rail rides the band
 * round to the other rail (a ghost stands in for it) and comes back showing its other face:
 * the twist is what flips it.
 *
 * The band is two-toned, cobalt on one side and vermilion on the other, and runs through a
 * tunnel of rectangular frames that twist with it. The back straight shows one colour on the left
 * and the other on the right, but only while a crossing lights it: at rest the glass is clear for
 * the pegs, and the band is seen beside the case (`bandReveal.ts`).
 *
 * Band coordinates: s ∈ [0, 1] runs from the left rail, round the back, to the right rail;
 * v ∈ [-1, 1] runs across the band, +1 at the top of the board at s = 0.
 */
export interface MobiusBand {
  readonly root: THREE.Group;
  /**
   * Send a ghost round the band from `from` at cabinet height `y`. False if every ghost is busy.
   * `onDone` runs when the ghost reaches the other rail.
   */
  ride(options: RideOptions): boolean;
  illuminateFlip(face: Face, reducedMotion: boolean): void;
  /** How strongly the board should be lit from behind right now (0..1). */
  backlight(): number;
  isRiding(): boolean;
  /** Ghost progress of the newest ride (0..1), and the side it left from; null when idle. */
  current(): { from: Side; t: number } | null;
  cancel(): void;
  update(dt: number): void;
}

export interface RideOptions {
  readonly from: Side;
  readonly y: number;
  readonly exitY?: number;
  readonly faceBefore: Face;
  /** The rails join without a twist: the chip comes back as it left. */
  readonly straight?: true | undefined;
  readonly negadisc: boolean;
  readonly finish?: ChipFinish;
  readonly duration: number;
  readonly onDone: () => void;
}

interface Ride {
  readonly options: RideOptions;
  readonly ghost: Ghost;
  readonly leftHeight: number;
  readonly rightHeight: number;
  elapsed: number;
}

interface Ghost {
  readonly group: THREE.Group;
  readonly coin: THREE.Object3D;
  special: THREE.Object3D | null;
  readonly regular: THREE.Object3D;
  readonly black: THREE.Object3D;
  readonly aura: THREE.Mesh;
  readonly auraMaterial: THREE.MeshBasicMaterial;
  /** The colour and strength this ghost asks of the shared ghost light. */
  readonly tint: THREE.Color;
  glow: number;
  readonly shadow: THREE.Mesh;
  readonly shadowMaterial: THREE.MeshBasicMaterial;
  readonly trail: THREE.Mesh;
  readonly comet: THREE.Mesh;
  busy: boolean;
}

const SAMPLES = 360;
/** The band is straight from edge to edge, so few strips across it are enough. */
const ACROSS = 4;
const PUFF_COUNT = 8;
/** Points along the comet behind a riding chip, and how much of the ride it spans. */
const COMET_POINTS = 28;
const COMET_SPAN = 0.42;
const PUFF_INTERVAL = 0.032; // fraction of the ride between emissions
/**
 * How far the casing stands off the band on each side: half the case's own depth, so where the
 * tube meets the board the two are exactly as deep as each other.
 */
const FRAME_DEPTH = (CASE_FRONT - CASE_BACK) / 2;
/** How much of the back straight the half-twist occupies, centred on its far midpoint. */
const TWIST_SPAN = 0.56;
/** Physical thickness of the machined Möbius ribbon so its cross-section reads at the twist. */
const BAND_THICK = 0.044;
/**
 * Resting colours: the band's edges are brass, and the border rails are the same graphite as
 * the board's case, so case and band read as one enclosure. A ghost lerps the stretch it passes
 * the whole way to its face colour, which against graphite is the strongest light on the loop.
 */
const FRAME_REST = new THREE.Color(0x524e47);
/**
 * The flash a ghost drags along the border rails: luminous prism crystal white-gold core
 * falling off through a cool cerulean refraction fringe.
 */
const FLASH_CORE = new THREE.Color(0xfff8df);

const flashTint = new THREE.Color();
/** The crystal-silver edge rails brighten with internal refraction while a ghost rides. */
const EDGE_LIT = new THREE.Color(0xdfeeff);
/** The virtual lamp behind the band that casts a ghost's silhouette onto the board. */
const LAMP = new THREE.Vector3(0, 0.5, -LOOP_DEPTH * (9 / 13)); // same share of the loop as before
/** Subtle Escher/Magritte etched perspective lines on the dream-glass band. */
const LINES_REST = 0.14;
const INK = new THREE.Color(PALETTE.ink);
const CHIP_LIGHT = [new THREE.Color(FACE_GLOW[0]), new THREE.Color(FACE_GLOW[1])] as const;
const VIOLET_LIGHT = new THREE.Color(FUSION_LIGHT);
const rideFace = ({ faceBefore, straight }: RideOptions, progress: number): Face =>
  straight || progress < 0.5 ? faceBefore : faceBefore === 0 ? 1 : 0;
/** Ghosts are drawn larger than discs so they read from behind the board. */
const GHOST_SCALE = 1.7;

/** Seconds for the band's own light to come up when a PLONK reaches a rail. */
const SWELLS = 0.12;

export function createMobiusBand(
  cabinet: Cabinet,
  frame: CabinetFrame,
  makeDisc: (finish?: ChipFinish) => THREE.Object3D,
): MobiusBand {
  const root = new THREE.Group();
  root.name = 'mobius-band';

  const halfBoard = frame.len(cabinet.railRight - cabinet.railLeft) / 2;
  // The mouth starts inside the rail housing rather than on its outer face. Flush with the face
  // it was coplanar with it, and two surfaces at the same depth fight pixel by pixel — that was
  // the grain where the glass met the black. Buried, the cap is occluded by the housing and the
  // tube reads as running on into the case instead of butting against it.
  const mouth = halfBoard + RAIL_HOUSING * 0.35;
  const xL = -mouth;
  const xR = mouth;
  // Flush with the case, not behind it: the band's mouth is centred on the case's own depth, so
  // the tube's cross-section at the rails fills the case's cross-section exactly and the two
  // meet edge to edge at all four corners.
  const z0 = (CASE_FRONT + CASE_BACK) / 2;
  // At 3.4 deep the loop barely receded and read as standing beside the board; at 13 it ran so
  // far back it read as an impossible object. LOOP_DEPTH puts the far straight's edges level
  // with the gold bin bars and the bottom peg row.
  const depth = LOOP_DEPTH;
  const reach = 0.72; // how far each loop bulges out past its rail
  // Exactly the board's height, so the band is flush with the slot it leaves from: board and
  // band are one surface. The casing round it still clears the board's own case, which stands
  // 0.16 proud against the casing's 0.065.
  const halfWidth = frame.worldHeight / 2;
  const centreY = 0;

  // Centreline, sampled densely then resampled by arc length so s is uniform along the band.
  const raw: THREE.Vector3[] = [];
  const zc = z0 - depth / 2;
  const bz = depth / 2;
  for (let i = 0; i <= 200; i++) {
    const phi = Math.PI / 2 + (i / 200) * Math.PI;
    raw.push(new THREE.Vector3(xL + reach * Math.cos(phi), centreY, zc + bz * Math.sin(phi)));
  }
  for (let i = 1; i < 100; i++) {
    raw.push(new THREE.Vector3(xL + (xR - xL) * (i / 100), centreY, z0 - depth));
  }
  for (let i = 0; i <= 200; i++) {
    const phi = -Math.PI / 2 + (i / 200) * Math.PI;
    raw.push(new THREE.Vector3(xR + reach * Math.cos(phi), centreY, zc + bz * Math.sin(phi)));
  }
  const lengths = [0];
  for (let i = 1; i < raw.length; i++)
    lengths.push(lengths[i - 1]! + raw[i]!.distanceTo(raw[i - 1]!));
  const total = lengths[lengths.length - 1]!;
  const loopLength = lengths[200]!;
  const twisted = twistedRails(cabinet);
  const twistStart = loopLength / total;
  const twistEnd = 1 - twistStart;

  const centre: THREE.Vector3[] = [];
  const tangent: THREE.Vector3[] = [];
  const across: THREE.Vector3[] = [];
  let cursor = 0;
  for (let k = 0; k <= SAMPLES; k++) {
    const target = (k / SAMPLES) * total;
    while (cursor < raw.length - 2 && lengths[cursor + 1]! < target) cursor++;
    const a = raw[cursor]!;
    const b = raw[cursor + 1]!;
    const f = (target - lengths[cursor]!) / (lengths[cursor + 1]! - lengths[cursor]! || 1);
    centre.push(a.clone().lerp(b, Math.min(1, Math.max(0, f))));
  }
  for (let k = 0; k <= SAMPLES; k++) {
    const prev = centre[Math.max(0, k - 1)]!;
    const next = centre[Math.min(SAMPLES, k + 1)]!;
    const t = next.clone().sub(prev).normalize();
    tangent.push(t);
    // Width direction: up, turned through a half-twist about the tangent across the back. The
    // sign of the rotation term is the band's handedness; either is a Möbius strip, and it is
    // presentation only — a disc's face comes from the crossing counters in core, not from here.
    const s = k / SAMPLES;
    // The twist is squeezed into the middle of the back straight rather than spread along the
    // whole of it. Spread out, the band went edge-on across the width of the view and read as a
    // sliver flipping in front of the player; concentrated, it turns over at the far point of
    // the loop, near enough the vanishing point, and the straights either side stay flat.
    const mid = (twistStart + twistEnd) / 2;
    const half = ((twistEnd - twistStart) * TWIST_SPAN) / 2;
    const u = Math.min(1, Math.max(0, (s - (mid - half)) / (2 * half)));
    const theta = twisted ? Math.PI * u * u * (3 - 2 * u) : 0;
    const normal = new THREE.Vector3(-t.z, 0, t.x);
    across.push(
      new THREE.Vector3(0, 1, 0)
        .multiplyScalar(Math.cos(theta))
        .addScaledVector(normal, -Math.sin(theta)),
    );
  }

  const sampleAt = (s: number, field: THREE.Vector3[], out: THREE.Vector3): THREE.Vector3 => {
    const x = Math.min(1, Math.max(0, s)) * SAMPLES;
    const i = Math.min(SAMPLES - 1, Math.floor(x));
    return out.copy(field[i]!).lerp(field[i + 1]!, x - i);
  };
  const acrossSample = new THREE.Vector3();
  const pointAt = (s: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
    const w = sampleAt(s, across, acrossSample);
    return sampleAt(s, centre, out).addScaledVector(w, v * halfWidth);
  };

  // The window's edge lies in the middle of the side walls.
  const reveal = createBandReveal(root, {
    path: centre,
    spread: FRAME_DEPTH,
    half: halfBoard + RAIL_HOUSING / 2,
    plane: z0,
  });

  // Solid two-sided ribbon with real physical thickness (`BAND_THICK`). Front (cobalt) and back
  // (vermilion) faces are offset along the surface normal with outward winding, so each catches the
  // light on its own side across the 180° twist.
  const cobaltPositions: number[] = [];
  const vermilionPositions: number[] = [];
  const uvs: number[] = [];
  const cobaltIndices: number[] = [];
  const vermilionIndices: number[] = [];
  const tiles = Math.round(total / (halfWidth * 0.5));
  const halfThick = BAND_THICK / 2;
  const bandOff = new THREE.Vector3();
  for (let k = 0; k <= SAMPLES; k++) {
    bandOff.crossVectors(tangent[k]!, across[k]!).normalize();
    for (let j = 0; j <= ACROSS; j++) {
      const v = -1 + (2 * j) / ACROSS;
      const p = centre[k]!.clone().addScaledVector(across[k]!, v * halfWidth);
      cobaltPositions.push(
        p.x + bandOff.x * halfThick,
        p.y + bandOff.y * halfThick,
        p.z + bandOff.z * halfThick,
      );
      vermilionPositions.push(
        p.x - bandOff.x * halfThick,
        p.y - bandOff.y * halfThick,
        p.z - bandOff.z * halfThick,
      );
      uvs.push((k / SAMPLES) * tiles, (v + 1) / 2);
    }
  }
  for (let k = 0; k < SAMPLES; k++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = k * (ACROSS + 1) + j;
      const b = a + ACROSS + 1;
      cobaltIndices.push(a, b, a + 1, b, b + 1, a + 1);
      vermilionIndices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const makeRibbonGeometry = (pos: number[], idx: number[]): THREE.BufferGeometry => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(inwardIndex([idx], SAMPLES));
    geo.computeVertexNormals();
    return geo;
  };
  const lines = escherTessellationTexture();
  // Ethereal Magritte-hued non-orientable optical veil: dreamy cerulean sky mist on side 0 and
  // soft twilight rose-peach on side 1 so the painted sky breathes cleanly through the twist.
  const bandLitColors = [new THREE.Color(0x8bc5f4), new THREE.Color(0xe69c84)] as const;
  const bandRestColors = [new THREE.Color(0x9bc8ee), new THREE.Color(0xdba290)] as const;
  const sides = [
    reveal.cut(bandMaterial(0x9bc8ee, lines, LINES_REST)),
    reveal.cut(bandMaterial(0xdba290, lines, LINES_REST)),
  ];
  sides[0]!.color.copy(bandRestColors[0]);
  sides[1]!.color.copy(bandRestColors[1]);
  const cobaltMesh = new THREE.Mesh(makeRibbonGeometry(cobaltPositions, cobaltIndices), sides[0]!);
  cobaltMesh.renderOrder = 2;
  const vermilionMesh = new THREE.Mesh(
    makeRibbonGeometry(vermilionPositions, vermilionIndices),
    sides[1]!,
  );
  vermilionMesh.renderOrder = 2;
  reveal.trim(cobaltMesh, SAMPLES);
  reveal.trim(vermilionMesh, SAMPLES);
  root.add(cobaltMesh, vermilionMesh);

  // Opalescent cloud-silver edge filaments along both edges of the band so the continuous
  // Möbius edge shimmers delicately like dream-glass rather than heavy metal piping.
  const edgeMaterial = reveal.cut(
    new THREE.MeshStandardMaterial({
      color: 0xedf3f8,
      metalness: 0.45,
      roughness: 0.12,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      emissive: EDGE_LIT,
      emissiveIntensity: 0.08,
    }),
  );
  {
    const segments = SAMPLES / 2;
    const filaments = [-1, 1].map((v) => {
      const points: THREE.Vector3[] = [];
      for (let k = 0; k <= SAMPLES; k += 2)
        points.push(pointAt(k / SAMPLES, v, new THREE.Vector3()));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, 0.02, 6);
    });
    const [first, second] = filaments;
    const both = mergeGeometries(filaments);
    const start = first!.getAttribute('position').count;
    both.setIndex(
      inwardIndex(
        [first!.index!.array, Array.from(second!.index!.array, (i) => i + start)],
        segments,
      ),
    );
    for (const filament of filaments) filament.dispose();
    const edges = new THREE.Mesh(both, edgeMaterial);
    reveal.trim(edges, segments);
    root.add(edges);
  }

  // The casing: one channel swept the whole way along the band, closed behind it and along both
  // its edges and open on the outward face, so the band runs through an enclosure and the board
  // is the window in its front straight. This replaces a row of separate frames, which read as
  // loose boxes floating beside the board rather than as one object wrapping the loop.
  // The casing's outer edge, carried out to where the board's case ends, so the tube's top and
  // bottom line up with the case's top and bottom instead of sitting inside them. The band
  // itself still ends at halfWidth; CASE_RIM is the rim around it, the same rim the board has.
  const caseLip = halfWidth + CASE_RIM;
  /** Thickness of the border rail, which is what sits flush with the case. */
  const railT = 0.13;
  /**
   * The glass sits clear inside the rim, with a real gap rather than touching it. Two previous
   * passes put its walls on a surface something else already occupied — first the case's outer
   * faces, then, once inset by exactly `railT`, the rim's inner face — and coplanar surfaces
   * fight pixel by pixel, which is the mottling where the glass met the black. Nothing of the
   * glass now shares a plane with the rim or the case.
   */
  const CLEARANCE = railT * 0.75;
  const glassLip = caseLip - railT - CLEARANCE;
  const glassDepth = FRAME_DEPTH - CLEARANCE;
  const casePositions: number[] = [];
  const caseIndices: number[] = [];
  {
    const along = new THREE.Vector3();
    const width = new THREE.Vector3();
    const off = new THREE.Vector3();
    const at = new THREE.Vector3();
    const corner = new THREE.Vector3();
    for (let k = 0; k <= SAMPLES; k++) {
      const s = k / SAMPLES;
      sampleAt(s, tangent, along).normalize();
      sampleAt(s, across, width).normalize();
      off.crossVectors(along, width).normalize();
      sampleAt(s, centre, at);
      // Four corners of the channel's cross-section, from one outward lip round to the other.
      for (const [w, o] of [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ] as const) {
        corner
          .copy(at)
          .addScaledVector(width, w * glassLip)
          .addScaledVector(off, o * glassDepth);
        casePositions.push(corner.x, corner.y, corner.z);
      }
    }
    // Four walls, closed: an open-faced channel showed its glass on one loop and its opening on
    // the other, because the half-twist turns the open face a different way round each side.
    for (let k = 0; k < SAMPLES; k++) {
      const a = k * 4;
      const b = (k + 1) * 4;
      for (let j = 0; j < 4; j++) {
        const n = (j + 1) % 4;
        caseIndices.push(a + j, b + j, b + n, a + j, b + n, a + n);
      }
    }
    // Both ends are buried in the board's case, so neither needs a cap.
  }
  const caseGeometry = new THREE.BufferGeometry();
  caseGeometry.setAttribute('position', new THREE.Float32BufferAttribute(casePositions, 3));
  caseGeometry.setIndex(inwardIndex([caseIndices], SAMPLES));
  caseGeometry.computeVertexNormals();
  // The border: a solid bar swept along each edge of the band, standing off it both ways, so
  // the enclosure has a rim the whole way round instead of being glass on every side with no
  // edge to it. These are what a ghost lights as it passes; the glass between them stays plain.
  const railPositions: number[] = [];
  const railColours: number[] = [];
  const railIndices: number[][] = [];
  {
    const along = new THREE.Vector3();
    const width = new THREE.Vector3();
    const off = new THREE.Vector3();
    const at = new THREE.Vector3();
    const seat = new THREE.Vector3();
    const corner = new THREE.Vector3();
    for (const edge of [1, -1]) {
      const base = railPositions.length / 3;
      for (let k = 0; k <= SAMPLES; k++) {
        const s = k / SAMPLES;
        sampleAt(s, tangent, along).normalize();
        sampleAt(s, across, width).normalize();
        off.crossVectors(along, width).normalize();
        sampleAt(s, centre, at);
        // Seated so the rim's outer face is flush with the band's edge, not centred on it.
        // Centred, it stood railT/2 proud, and from an off-axis camera that half-thickness
        // projected above the board's case and broke the line at the corners.
        seat.copy(at).addScaledVector(width, edge * (caseLip - railT / 2));
        for (const [dw, doff] of [
          [1, 1],
          [1, -1],
          [-1, -1],
          [-1, 1],
        ] as const) {
          corner
            .copy(seat)
            .addScaledVector(width, (dw * railT) / 2)
            .addScaledVector(off, doff * FRAME_DEPTH);
          railPositions.push(corner.x, corner.y, corner.z);
          railColours.push(FRAME_REST.r, FRAME_REST.g, FRAME_REST.b);
        }
      }
      const walls: number[] = [];
      for (let k = 0; k < SAMPLES; k++) {
        const a = base + k * 4;
        const b = base + (k + 1) * 4;
        for (let j = 0; j < 4; j++) {
          const n = (j + 1) % 4;
          walls.push(a + j, b + j, b + n, a + j, b + n, a + n);
        }
      }
      railIndices.push(walls);
    }
  }
  const railGeometry = new THREE.BufferGeometry();
  railGeometry.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  railGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(railColours, 3).setUsage(THREE.DynamicDrawUsage),
  );
  railGeometry.setIndex(inwardIndex(railIndices, SAMPLES));
  railGeometry.computeVertexNormals();
  const railColour = railGeometry.getAttribute('color') as THREE.BufferAttribute;
  /** Vertices per edge, so ring k of the second edge is this much further along. */
  const railStride = (SAMPLES + 1) * 4;
  const borders = new THREE.Mesh(
    railGeometry,
    // Satin dark anodized frame rail with subtle metallic sheen.
    reveal.cut(
      new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.62 }),
    ),
  );
  borders.frustumCulled = false;
  reveal.trim(borders, SAMPLES);
  root.add(borders);

  // Fresnel optical glass sleeve: virtually invisible behind the frosted slab at rest (no milky
  // hourglass wings), revealing razor-sharp cyan-glass edges only when a traversal activates.
  const glassUniforms = {
    ...reveal.uniforms,
    uSurge: { value: 0 },
  };
  const casing = new THREE.Mesh(
    caseGeometry,
    new THREE.ShaderMaterial({
      uniforms: glassUniforms,
      vertexShader: /* glsl */ `
        ${reveal.glsl.vertex}
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vBehind = position.xz;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        ${reveal.glsl.fragment}
        uniform float uSurge;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          ${reveal.glsl.test}
          vec3 n = normalize(vNormalView);
          if (!gl_FrontFacing) n = -n;
          vec3 v = normalize(vViewPos);
          float ndotv = clamp(abs(dot(n, v)), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 4.2);
          vec3 glassTint = mix(vec3(0.42, 0.64, 0.68), vec3(0.84, 0.94, 0.96), fresnel);
          float alpha = (0.004 + fresnel * 0.07) + uSurge * (0.012 + fresnel * 0.34);
          gl_FragColor = vec4(glassTint * (0.78 + 0.32 * uSurge), alpha);
        }
      `,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  casing.renderOrder = 3;
  casing.frustumCulled = false;
  reveal.trim(casing, SAMPLES);
  root.add(casing);

  // The dark machined interior chamber: deep anodized floor, ceiling and backplate fitted with
  // real 3D structural ribs/baffles. The room lights it, and a ghost's own light as it passes: a
  // lamp in here would be paid for by every lit pixel on the board, lit or not.
  /** What is inside the case, and so out of sight until a crossing. */
  const inside = new THREE.Group();
  inside.visible = false;
  root.add(inside);
  {
    const inner = reveal.cut(interiorMaterial());
    const ribMetal = reveal.cut(gunmetalMaterial());
    const far = backWallZ(halfWidth);
    const near = CASE_BACK;
    const outline: THREE.Vector2[] = [];
    const keep = (p: THREE.Vector3): void => {
      if (p.z <= near) outline.push(new THREE.Vector2(p.x, p.z));
    };
    raw.slice(0, 201).forEach(keep);
    raw.slice(raw.length - 201).forEach(keep);
    const thick = 0.04;
    const footprint = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
      depth: thick,
      bevelEnabled: false,
    }).rotateX(Math.PI / 2);
    const inset = 0.01;
    for (const sign of [1, -1]) {
      const face = new THREE.Mesh(footprint, inner);
      face.position.y = sign > 0 ? caseLip - inset : -caseLip + inset + thick;
      face.renderOrder = 2;
      root.add(face);
    }

    // Real 3D machined structural ribs running front-to-back along the floor and ceiling.
    const ribCount = 9;
    const ribLength = Math.max(1, near - (z0 - depth) - 0.15);
    const ribZ = (near + (z0 - depth)) / 2;
    const ribGeo = new THREE.BoxGeometry(0.065, 0.07, ribLength);
    const ribSpan = (xR - xL) * 0.88;
    const floorCeilingRibs = new THREE.InstancedMesh(ribGeo, ribMetal, ribCount * 2);
    const rMat = new THREE.Matrix4();
    let rIdx = 0;
    for (const sign of [1, -1]) {
      const y = sign > 0 ? caseLip - inset - 0.045 : -caseLip + inset + 0.045;
      for (let i = 0; i < ribCount; i++) {
        const rx = -ribSpan / 2 + (ribSpan * i) / (ribCount - 1);
        rMat.makeTranslation(rx, y, ribZ);
        floorCeilingRibs.setMatrixAt(rIdx++, rMat);
      }
    }
    floorCeilingRibs.instanceMatrix.needsUpdate = true;
    floorCeilingRibs.renderOrder = 2;
    inside.add(floorCeilingRibs);

    // Whisper-light optical veil behind the twist so the painted Magritte sky and clouds breathe
    // directly through the entire cabinet.
    const backGlass = reveal.cut(
      new THREE.MeshStandardMaterial({
        color: 0x3b4e63,
        metalness: 0.04,
        roughness: 0.22,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
      }),
    );
    const finGlass = reveal.cut(
      new THREE.MeshStandardMaterial({
        color: 0x62778c,
        metalness: 0.35,
        roughness: 0.32,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      }),
    );
    const span = xR - xL;
    const below = 1.2;
    const above = 0.4;
    const wallHeight = 2 * caseLip + below + above;
    const wallY = (above - below) / 2;
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(span, wallHeight, thick).translate(0, wallY, far - thick / 2),
      backGlass,
    );
    back.renderOrder = 2;
    inside.add(back);

    const backFinGeo = new THREE.BoxGeometry(0.055, wallHeight * 0.94, 0.06);
    const backFins = new THREE.InstancedMesh(backFinGeo, finGlass, ribCount);
    for (let i = 0; i < ribCount; i++) {
      const rx = -ribSpan / 2 + (ribSpan * i) / (ribCount - 1);
      rMat.makeTranslation(rx, wallY, far + 0.03);
      backFins.setMatrixAt(i, rMat);
    }
    backFins.instanceMatrix.needsUpdate = true;
    backFins.renderOrder = 2;
    inside.add(backFins);
  }

  // Ghosts.
  const glow = glowTexture();
  const shade = shadowTexture();
  const puff = airPuffTexture();
  const puffTint = new THREE.Color();
  const cometMaterial = createTrailMaterial();
  const chipRadius = frame.len(drawnDiscRadius(cabinet)) * GHOST_SCALE;
  const makeGhost = (): Ghost => {
    const group = new THREE.Group();
    const coin = new THREE.Group();
    const regular = makeDisc();
    const black = makeDisc(NEGA_FINISH);
    coin.add(regular, black);
    coin.scale.setScalar(GHOST_SCALE);
    // The ghost lights itself: it is seen through the board, away from the key light.
    regular.traverse((object) => {
      object.castShadow = false;
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      const lit = material.clone();
      if (lit.emissive.getHex() === 0) lit.emissive.copy(lit.color);
      lit.emissiveMap ??= lit.map;
      lit.emissiveIntensity = 0.85;
      object.material = lit;
    });
    const auraMaterial = new THREE.MeshBasicMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const aura = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), auraMaterial);
    aura.renderOrder = 2;
    group.add(coin, aura);
    group.visible = false;

    // The ghost's silhouette, thrown onto the glass as a shadow tinted with its colour.
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: shade,
      color: PALETTE.ink,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), shadowMaterial);
    shadow.renderOrder = 12;
    shadow.visible = false;

    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(PUFF_COUNT * 4 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    trailGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(PUFF_COUNT * 4 * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const trailIndex: number[] = [];
    const puffUV: number[] = [];
    for (let i = 0; i < PUFF_COUNT; i++) {
      const a = i * 4;
      trailIndex.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      puffUV.push(0, 0, 1, 0, 0, 1, 1, 1);
    }
    trailGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(puffUV, 2));
    trailGeometry.setIndex(trailIndex);
    const trailMaterial = new THREE.MeshBasicMaterial({
      map: puff,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const trail = new THREE.Mesh(trailGeometry, trailMaterial);
    trail.frustumCulled = false;
    trail.renderOrder = 2;
    trail.visible = false;
    const cometGeometry = new THREE.BufferGeometry();
    cometGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(COMET_POINTS * 2 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    cometGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(COMET_POINTS * 2 * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const cometAcross = new Float32Array(COMET_POINTS * 2);
    const cometIndex: number[] = [];
    for (let i = 0; i < COMET_POINTS; i++) {
      cometAcross[i * 2] = 1;
      cometAcross[i * 2 + 1] = -1;
      const a = i * 2;
      if (i < COMET_POINTS - 1) cometIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    cometGeometry.setAttribute('across', new THREE.BufferAttribute(cometAcross, 1));
    cometGeometry.setIndex(cometIndex);
    const comet = new THREE.Mesh(cometGeometry, cometMaterial);
    comet.name = 'Ride comet';
    comet.frustumCulled = false;
    comet.renderOrder = 2;
    comet.visible = false;
    root.add(group, shadow, trail, comet);
    return {
      group,
      coin,
      regular,
      special: null,
      black,
      aura,
      auraMaterial,
      tint: new THREE.Color(0xffffff),
      glow: 0,
      shadow,
      shadowMaterial,
      trail,
      comet,
      busy: false,
    };
  };
  const ghosts = [makeGhost(), makeGhost(), makeGhost()];
  // One light serves every ghost, and it never leaves the scene. three.js builds each lit
  // material's shader for the number of visible lights, so a light that appears with a ghost
  // recompiles every lit material on the board mid-drop: a stall of hundreds of milliseconds on a
  // phone, once per new count. Idle, it sits at zero intensity; riding, it follows the brightest.
  const ghostLight = new THREE.PointLight(0xffffff, 0, 2.7, 1.6);
  ghostLight.name = 'ghost light';
  root.add(ghostLight);
  const rides: Ride[] = [];

  const cabinetToV = (y: number): number => frame.toWorld(0, y).y / halfWidth;
  // Gather each lane onto the centreline before the white twist, then fan back out.
  const twistShoulder = 0.5 - ((twistEnd - twistStart) * TWIST_SPAN) / 2;
  const ridePoint = (ride: Ride, s: number, out: THREE.Vector3): void => {
    const left = s < 0.5;
    const distanceFromRail = left ? s : 1 - s;
    // Past the twist the band is upside down; without one a lane keeps its height all the way.
    const lane = left ? ride.leftHeight : twisted ? -ride.rightHeight : ride.rightHeight;
    const gather = twisted ? THREE.MathUtils.smoothstep(distanceFromRail, 0, twistShoulder) : 0;
    pointAt(s, lane * (1 - gather), out);

    // The ribbon's mouth sits inside the housing. Meet the live chip at the rail plane.
    const arriving = left !== (ride.options.from === 'left');
    const inset = arriving ? frame.len(PHYSICS.seamInset) : 0;
    const mouthBlend = 1 - THREE.MathUtils.smoothstep(distanceFromRail * total, 0, reach);
    out.x += (left ? 1 : -1) * (mouth - halfBoard + inset) * mouthBlend;
    out.z += (DISC_Z - z0) * mouthBlend;
  };
  const sAt = (ride: Ride, t: number): number => {
    const eased = 0.35 * t + 0.65 * t * t * (3 - 2 * t);
    return ride.options.from === 'left' ? eased : 1 - eased;
  };

  const position = new THREE.Vector3();
  const along = new THREE.Vector3();
  const width = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const p = new THREE.Vector3();

  const ahead = new THREE.Vector3();
  /** The path just ridden, lit. Each stretch keeps the colour of the face that crossed it, so
   * the comet turns from one ink to the other exactly where the chip does. */
  const drawComet = (ride: Ride, t: number, presence: number): void => {
    const { geometry } = ride.ghost.comet;
    const at = geometry.getAttribute('position') as THREE.BufferAttribute;
    const ink = geometry.getAttribute('color') as THREE.BufferAttribute;
    const finish = ride.options.negadisc ? NEGA_FINISH : ride.options.finish;
    ridePoint(ride, sAt(ride, Math.min(1, t + 0.01)), ahead);
    for (let i = 0; i < COMET_POINTS; i++) {
      const u = i / (COMET_POINTS - 1);
      const then = Math.max(0, t - u * COMET_SPAN);
      ridePoint(ride, sAt(ride, then), p);
      let nx = p.y - ahead.y;
      let ny = ahead.x - p.x;
      const length = Math.hypot(nx, ny);
      const half = length > 1e-5 ? (chipRadius * 0.92 * (1 - u) ** 0.7) / length : 0;
      nx *= half;
      ny *= half;
      at.setXYZ(i * 2, p.x + nx, p.y + ny, p.z);
      at.setXYZ(i * 2 + 1, p.x - nx, p.y - ny, p.z);
      puffTint.setHex(chipTrailColour(rideFace(ride.options, then), finish)).multiplyScalar(1.5);
      const alpha = (1 - u) * presence;
      ink.setXYZW(i * 2, puffTint.r, puffTint.g, puffTint.b, alpha);
      ink.setXYZW(i * 2 + 1, puffTint.r, puffTint.g, puffTint.b, alpha);
      ahead.copy(p);
    }
    at.needsUpdate = true;
    ink.needsUpdate = true;
  };

  const faceUp = new THREE.Vector3();
  const placeGhost = (ride: Ride): void => {
    const t = Math.min(1, ride.elapsed / ride.options.duration);
    const s = sAt(ride, t);
    ridePoint(ride, s, position);
    sampleAt(s, tangent, along).normalize();
    sampleAt(s, across, width).normalize();
    // Show the entering face until the coin turns edge-on at mid-twist, from either rail.
    normal.crossVectors(width, along).normalize();
    const face = rideFace(ride.options, t);
    if (normal.z < 0 !== (face === 1)) normal.negate();
    const y = faceUp.crossVectors(normal, along);
    basis.makeBasis(along, y, normal);
    const { ghost } = ride;
    ghost.group.position.copy(position);
    ghost.coin.quaternion.setFromRotationMatrix(basis);
    // Aura faces the camera roughly; the band is behind the board, so +z is close enough.
    const fadeIn = Math.min(1, t * 6);
    const fadeOut = Math.min(1, (1 - t) * 6);
    const presence = Math.min(fadeIn, fadeOut);
    // A soft halo behind the coin keeps it apart from the band without blowing it out.
    // Narrow the reflected halo as the riding chip turns edge-on.
    const twist = 1 - Math.abs(normal.z);
    ghost.auraMaterial.opacity = (0.62 + 0.3 * twist) * presence;
    ghost.aura.scale.set(1.5 - 0.75 * twist, 1.5 + 0.3 * twist, 1);
    ghost.glow = 2.1 * presence;

    // Shadow: project the ghost's silhouette from the lamp onto the board face (z = 0).
    const k = -LAMP.z / (position.z - LAMP.z);
    p.copy(position).sub(LAMP).multiplyScalar(k).add(LAMP);
    const onBoard =
      Math.abs(p.x) < halfBoard &&
      Math.abs(p.y) < frame.worldHeight / 2 - 0.1 &&
      position.z < -0.05;
    ghost.shadow.visible = onBoard;
    if (onBoard) {
      const r = chipRadius * k;
      const facing = Math.abs(normal.z);
      ghost.shadow.position.set(p.x, p.y, 0.004);
      ghost.shadow.rotation.z = Math.atan2(normal.y, normal.x);
      ghost.shadow.scale.set(r * Math.max(0.07, facing), r, 1);
      const edge = Math.min(1, (halfBoard - Math.abs(p.x)) / 0.4);
      ghost.shadowMaterial.opacity = 0.3 * edge * presence;
    }

    // Each puff stays where it was shed, then drifts, opens out and disappears.
    const positionAttr = ghost.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colourAttr = ghost.trail.geometry.getAttribute('color') as THREE.BufferAttribute;
    const newest = Math.floor(t / PUFF_INTERVAL);
    const count = Math.min(PUFF_COUNT, newest + 1);
    ghost.trail.geometry.setDrawRange(0, count * 6);
    for (let i = 0; i < count; i++) {
      const emission = newest - i;
      const born = emission * PUFF_INTERVAL;
      const age = (t - born) / (PUFF_COUNT * PUFF_INTERVAL);
      const ss = sAt(ride, born);
      ridePoint(ride, ss, p);
      const sway = Math.sin(emission * 2.4);
      p.x += sway * chipRadius * age * 0.7;
      p.y += chipRadius * age * 0.9;
      const radius = chipRadius * (0.8 + age * 1.5);
      const alpha = 0.48 * Math.min(1, age * 12) * (1 - age) ** 1.5 * presence;
      const emittedFace = rideFace(ride.options, born);
      puffTint.setHex(
        chipTrailColour(emittedFace, ride.options.negadisc ? NEGA_FINISH : ride.options.finish),
      );
      for (let j = 0; j < 4; j++) {
        const vertex = i * 4 + j;
        positionAttr.setXYZ(
          vertex,
          p.x + (j % 2 ? radius : -radius),
          p.y + (j < 2 ? -radius : radius) * (0.85 + sway * 0.12),
          p.z,
        );
        colourAttr.setXYZW(vertex, puffTint.r, puffTint.g, puffTint.b, alpha);
      }
    }
    positionAttr.needsUpdate = true;
    colourAttr.needsUpdate = true;
    drawComet(ride, t, presence);
    const tint =
      !ride.options.negadisc && ride.options.finish === PURPLE_FINISH
        ? VIOLET_LIGHT
        : CHIP_LIGHT[face];
    ghost.auraMaterial.color.copy(tint).multiplyScalar(1.5);
    ghost.shadowMaterial.color.copy(tint).lerp(INK, 0.7);
    ghost.tint.copy(tint);
  };

  const release = (ride: Ride): void => {
    ride.ghost.busy = false;
    ride.ghost.group.visible = false;
    ride.ghost.shadow.visible = false;
    ride.ghost.trail.visible = false;
    ride.ghost.comet.visible = false;
    ride.ghost.glow = 0;
  };

  let flow = 0;
  let surge = 0;
  /** What each side is asked for, and what it shows: it swells to a flip rather than switching on. */
  const flipLight: [number, number] = [0, 0];
  const flipShown: [number, number] = [0, 0];
  const swell = (shown: number, asked: number, dt: number): number =>
    shown < asked ? Math.min(asked, shown + dt / SWELLS) : asked;
  const faceLight = [new THREE.Color(FACE_GLOW[0]), new THREE.Color(FACE_GLOW[1])] as const;
  /** Whether the casing is currently carrying a ghost's colour and still needs settling back. */
  let caseLit = false;
  const frameColour = new THREE.Color();

  return {
    root,
    illuminateFlip(face, reducedMotion) {
      flipLight[face] = reducedMotion ? 0.32 : 1;
    },
    ride(options) {
      const ghost = ghosts.find((g) => !g.busy);
      if (!ghost) return false;
      if (ghost.special) {
        ghost.coin.remove(ghost.special);
        ghost.special = null;
      }
      if (!options.negadisc && options.finish !== undefined) {
        ghost.special = makeDisc(options.finish);
        ghost.coin.add(ghost.special);
      }
      ghost.regular.visible = !options.negadisc && !ghost.special;
      ghost.black.visible = options.negadisc;
      ghost.busy = true;
      ghost.group.visible = true;
      ghost.trail.visible = true;
      ghost.comet.visible = true;
      // The crossing event records the re-entry height, including any cabinet seam offset.
      const entryHeight = cabinetToV(options.y);
      const exitHeight = cabinetToV(
        options.exitY ?? options.y - (cabinet.seam.kind === 'offset' ? cabinet.seam.dy : 0),
      );
      const ride: Ride = {
        options,
        ghost,
        elapsed: 0,
        leftHeight: options.from === 'left' ? exitHeight : entryHeight,
        rightHeight: options.from === 'right' ? exitHeight : entryHeight,
      };
      rides.push(ride);
      placeGhost(ride);
      return true;
    },
    backlight() {
      let amount = Math.max(flipShown[0], flipShown[1]) * 0.65;
      for (const ride of rides) {
        const t = Math.min(1, ride.elapsed / ride.options.duration);
        // Flash up fast, hold while the ghost is behind the board, fade as it comes back.
        const up = Math.min(1, t * 8);
        const down = Math.min(1, (1 - t) * 3.5);
        amount = Math.max(amount, Math.min(up, down));
      }
      return amount;
    },
    isRiding: () => rides.length > 0,
    current() {
      const ride = rides[rides.length - 1];
      return ride
        ? { from: ride.options.from, t: Math.min(1, ride.elapsed / ride.options.duration) }
        : null;
    },
    cancel() {
      for (const ride of rides.splice(0)) release(ride);
      ghostLight.intensity = 0;
      flipLight.fill(0);
      flipShown.fill(0);
      surge = 0;
      reveal.close();
      inside.visible = false;
    },
    update(dt) {
      surge = rides.length > 0 ? Math.min(1, surge + dt / SWELLS) : Math.max(0, surge - dt * 1.5);
      flow += dt * (surge * 0.45);
      lines.offset.x = -flow;
      sides.forEach((material, i) => {
        const light = (flipShown[i] = swell(flipShown[i]!, flipLight[i]!, dt));
        material.color
          .copy(bandRestColors[i]!)
          .lerp(bandLitColors[i]!, surge)
          .lerp(faceLight[i]!, light);
        material.opacity = 0.19 + Math.max(surge * 0.35, light * 0.63);
        material.emissiveIntensity = LINES_REST + surge * 0.28 + light * 1.5;
        flipLight[i] = Math.max(0, flipLight[i]! - dt * 1.45);
      });
      edgeMaterial.opacity = 0.52 + surge * 0.38;
      edgeMaterial.emissiveIntensity = 0.08 + surge * 0.18;
      glassUniforms.uSurge.value = surge;
      reveal.update(dt, rides.length > 0 || flipLight[0] > 0 || flipLight[1] > 0);
      inside.visible = reveal.showing();
      // The stretch of casing a ghost is passing takes on its colour. Idle frames skip the whole
      // sweep; the run after the last ride ends still writes, to settle every ring back to rest.
      if (rides.length > 0 || caseLit) {
        for (let k = 0; k <= SAMPLES; k++) {
          const s = k / SAMPLES;
          frameColour.copy(FRAME_REST);
          for (const ride of rides) {
            const ghostS = sAt(ride, Math.min(1, ride.elapsed / ride.options.duration));
            const near = Math.max(0, 1 - Math.abs(s - ghostS) * 9);
            if (near > 0) {
              // Each stretch keeps the colour the die showed there. A red-to-blue
              // traversal leaves the red tail behind it as the leading light flips.
              const phase = ride.options.from === 'left' ? s : 1 - s;
              const face = rideFace(ride.options, phase);
              flashTint
                .copy(ride.options.finish === PURPLE_FINISH ? VIOLET_LIGHT : CHIP_LIGHT[face])
                .multiplyScalar(1.9)
                .lerp(FLASH_CORE, 0.62 * near * near * near);
              frameColour.lerp(flashTint, near);
            }
          }
          // Both border rails at this point along the band, four vertices each.
          for (let j = 0; j < 4; j++) {
            railColour.setXYZ(k * 4 + j, frameColour.r, frameColour.g, frameColour.b);
            railColour.setXYZ(railStride + k * 4 + j, frameColour.r, frameColour.g, frameColour.b);
          }
        }
        railColour.needsUpdate = true;
        caseLit = rides.length > 0;
      }
      for (let i = rides.length - 1; i >= 0; i--) {
        const ride = rides[i]!;
        ride.elapsed += dt;
        placeGhost(ride);
        if (ride.elapsed >= ride.options.duration) {
          rides.splice(i, 1);
          release(ride);
          ride.options.onDone();
        }
      }
      let lit: Ghost | null = null;
      for (const ride of rides) if (!lit || ride.ghost.glow > lit.glow) lit = ride.ghost;
      ghostLight.intensity = lit ? lit.glow : 0;
      if (lit) {
        ghostLight.position.copy(lit.group.position);
        ghostLight.color.copy(lit.tint);
      }
    },
  };
}
