import type { ChipFinish } from './finishes.ts';
import * as THREE from 'three';
import type { Cabinet, Face, Side } from '../core/index.ts';
import {
  backWallZ,
  CASE_BACK,
  CASE_FRONT,
  CASE_RIM,
  LOOP_DEPTH,
  RAIL_HOUSING,
} from './cabinetView.ts';
import type { CabinetFrame } from './coords.ts';
import { CASE_BLACK, interiorMaterial } from './materials.ts';
import { FACE_COLORS, FACE_GLOW, NEGA_FINISH, PALETTE } from './palette.ts';
import { glowTexture, ribbedPlateTexture, shadowTexture, tunnelTexture } from './textures.ts';

/**
 * The rest of the Möbius strip. The board is the front straight of a loop; the band leaves
 * each rail, curls behind the board and carries a half-twist across the back, so board and
 * band together are one surface with one edge. A disc that goes through a rail rides the band
 * round to the other rail (a ghost stands in for it) and comes back showing its other face:
 * the twist is what flips it.
 *
 * The band is two-toned, cobalt on one side and vermilion on the other, and runs through a
 * tunnel of rectangular frames that twist with it. Through the glass board the back straight
 * shows one colour on the left and the other on the right: the twist is visible at rest.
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
  readonly faceBefore: Face;
  readonly negadisc: boolean;
  readonly finish?: ChipFinish;
  readonly duration: number;
  readonly onDone: () => void;
}

interface Ride {
  readonly options: RideOptions;
  readonly ghost: Ghost;
  readonly v0: number;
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
  readonly light: THREE.PointLight;
  readonly shadow: THREE.Mesh;
  readonly shadowMaterial: THREE.MeshBasicMaterial;
  readonly trail: THREE.Mesh;
  readonly trailMaterial: THREE.MeshBasicMaterial;
  /** The face colour the ghost shows now, turning from the old face to the new. */
  readonly tint: THREE.Color;
  busy: boolean;
}

const SAMPLES = 360;
const ACROSS = 16;
const TRAIL_SAMPLES = 48;
/**
 * How far the casing stands off the band on each side: half the case's own depth, so where the
 * tube meets the board the two are exactly as deep as each other.
 */
const FRAME_DEPTH = (CASE_FRONT - CASE_BACK) / 2;
/** How much of the back straight the half-twist occupies, centred on its far midpoint. */
const TWIST_SPAN = 0.34;
/**
 * Resting colours: the band's edges are brass, and the border rails are the same graphite as
 * the board's case, so case and band read as one enclosure. A ghost lerps the stretch it passes
 * the whole way to its face colour, which against graphite is the strongest light on the loop.
 */
const FRAME_REST = new THREE.Color(CASE_BLACK);
/**
 * The flash a ghost drags along the border rails. Not the disc's face colour: lerping graphite,
 * which is already blue-grey, toward cobalt only made lavender. It is a light instead — a
 * white-yellow core falling off through a cooler blue at the edges of the lit stretch.
 */
const FLASH_CORE = new THREE.Color(0xfff6d2);
const FLASH_EDGE = new THREE.Color(0xa8c6ff);
const flashTint = new THREE.Color();
const EDGE_REST = new THREE.Color(PALETTE.brass);
/** The brass edges brighten toward this while a ghost rides. */
const EDGE_LIT = new THREE.Color(0xffe7ad);
/** The virtual lamp behind the band that casts a ghost's silhouette onto the board. */
const LAMP = new THREE.Vector3(0, 0.5, -LOOP_DEPTH * (9 / 13)); // same share of the loop as before
/** How bright the printed track lines on the band are at rest. */
const LINES_REST = 0.3;
const INK = new THREE.Color(PALETTE.ink);
const CHALK = new THREE.Color(0xfffcf4);
const scratchTint = new THREE.Color();
/** Ghosts are drawn larger than discs so they read from behind the board. */
const GHOST_SCALE = 1.7;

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
    const theta = Math.PI * u * u * (3 - 2 * u);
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
  const pointAt = (s: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
    const w = sampleAt(s, across, new THREE.Vector3());
    return sampleAt(s, centre, out).addScaledVector(w, v * halfWidth);
  };

  // Surface. Front faces are the loop's inner side (they face the camera on the left half of
  // the back straight); back faces the outer side.
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tiles = Math.round(total / (halfWidth * 0.5));
  for (let k = 0; k <= SAMPLES; k++) {
    for (let j = 0; j <= ACROSS; j++) {
      const v = -1 + (2 * j) / ACROSS;
      const p = centre[k]!.clone().addScaledVector(across[k]!, v * halfWidth);
      positions.push(p.x, p.y, p.z);
      uvs.push((k / SAMPLES) * tiles, (v + 1) / 2);
    }
  }
  for (let k = 0; k < SAMPLES; k++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = k * (ACROSS + 1) + j;
      const b = a + ACROSS + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const lines = tunnelTexture();
  // Each side is enamel in its face colour, with the track lines printed in white.
  const sideMaterial = (face: Face, side: THREE.Side): THREE.MeshStandardMaterial =>
    // Enamel under a light lacquer, like the chips, so the band and the discs are one material.
    new THREE.MeshPhysicalMaterial({
      color: FACE_COLORS[face],
      roughness: 0.45,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
      metalness: 0,
      emissive: 0xffffff,
      emissiveMap: lines,
      emissiveIntensity: LINES_REST,
      side,
    });
  const sides = [sideMaterial(0, THREE.FrontSide), sideMaterial(1, THREE.BackSide)];
  for (const material of sides) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // Edges: brass beads along both edges of the band. With the board's caps they close into a
  // single loop: a Möbius strip has one edge.
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: EDGE_REST.clone() });
  for (const v of [-1, 1]) {
    const points: THREE.Vector3[] = [];
    for (let k = 0; k <= SAMPLES; k += 2) points.push(pointAt(k / SAMPLES, v, new THREE.Vector3()));
    root.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.022, 8),
        edgeMaterial,
      ),
    );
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
    // Cap both ends. Left open, the tube showed its cross-section where it met the board's case
    // and read as a cut pipe rather than as something running on behind it.
    const tail = SAMPLES * 4;
    caseIndices.push(0, 1, 2, 0, 2, 3);
    caseIndices.push(tail, tail + 2, tail + 1, tail, tail + 3, tail + 2);
  }
  const caseGeometry = new THREE.BufferGeometry();
  caseGeometry.setAttribute('position', new THREE.Float32BufferAttribute(casePositions, 3));
  caseGeometry.setIndex(caseIndices);
  caseGeometry.computeVertexNormals();
  // The border: a solid bar swept along each edge of the band, standing off it both ways, so
  // the enclosure has a rim the whole way round instead of being glass on every side with no
  // edge to it. These are what a ghost lights as it passes; the glass between them stays plain.
  const railPositions: number[] = [];
  const railColours: number[] = [];
  const railIndices: number[] = [];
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
      for (let k = 0; k < SAMPLES; k++) {
        const a = base + k * 4;
        const b = base + (k + 1) * 4;
        for (let j = 0; j < 4; j++) {
          const n = (j + 1) % 4;
          railIndices.push(a + j, b + j, b + n, a + j, b + n, a + n);
        }
      }
      // Capped at both ends for the same reason as the tube.
      const tail = base + SAMPLES * 4;
      railIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      railIndices.push(tail, tail + 2, tail + 1, tail, tail + 3, tail + 2);
    }
  }
  const railGeometry = new THREE.BufferGeometry();
  railGeometry.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  railGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(railColours, 3).setUsage(THREE.DynamicDrawUsage),
  );
  railGeometry.setIndex(railIndices);
  railGeometry.computeVertexNormals();
  const railColour = railGeometry.getAttribute('color') as THREE.BufferAttribute;
  /** Vertices per edge, so ring k of the second edge is this much further along. */
  const railStride = (SAMPLES + 1) * 4;
  const borders = new THREE.Mesh(
    railGeometry,
    // Matte like the case plate, so a rim off the key light does not turn the black rails silver.
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 }),
  );
  borders.frustumCulled = false;
  root.add(borders);
  // Glass, not a solid shell: the channel's walls turn with the twist, so an opaque one would
  // hide the band wherever its open face points away from the camera. Clear, it reads as a tube
  // wrapping the whole loop, and the stretch a ghost is passing lights up and travels with it.
  const casing = new THREE.Mesh(
    caseGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xa8ccc8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  casing.renderOrder = 3;
  casing.frustumCulled = false;
  root.add(casing);

  // The box's inside: a floor, a ceiling and a back wall, in the same plate as the case. Past
  // the band's own edges, and through the gap where it turns edge-on at the twist, you were
  // looking straight through the glass to the room; now you are looking into a closed black
  // enclosure that recedes. No side walls, so the loops still show.
  {
    const inner = interiorMaterial();
    const far = backWallZ(halfWidth);
    const near = CASE_BACK;
    // Floor and ceiling take the loop's own footprint: everything inside the band's centreline,
    // closed across the far straight. Board-wide panels left wedges of room showing where the
    // lobes bulge out past the rails; the footprint fills them and still never reaches past the
    // band, so nothing projects past the silhouette as wings. They stop at the far straight
    // rather than running on to the wall: in perspective that strip climbed up the twist's gap
    // above the band's lower edge. Front edge behind the case, so they never meet its plate.
    const outline: THREE.Vector2[] = [];
    const keep = (p: THREE.Vector3): void => {
      if (p.z <= near) outline.push(new THREE.Vector2(p.x, p.z));
    };
    raw.slice(0, 201).forEach(keep);
    raw.slice(raw.length - 201).forEach(keep);
    const thick = 0.04;
    // Shape space (x, z) laid flat; the extrusion runs downward from y = 0.
    const footprint = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
      depth: thick,
      bevelEnabled: false,
    }).rotateX(Math.PI / 2);
    // Inside the rim, not on it: the rail's outer face is at caseLip, and a panel on that plane
    // would fight it. The band's own edge is CASE_RIM further in, well clear.
    const inset = 0.01;
    // Ribbed: plain grey read as an empty box. The extruded caps take their UVs straight from
    // shape space, which is world units here, so the repeat sets the band spacing directly.
    const ribs = ribbedPlateTexture();
    // u is world x and v is world z, so the ribs run straight back and fan out on screen.
    // One rib per world unit across.
    ribs.repeat.setScalar(1 / 4);
    const ribbed = inner.clone();
    ribbed.color.set(0xffffff);
    ribbed.map = ribs;
    for (const sign of [1, -1]) {
      const face = new THREE.Mesh(footprint, ribbed);
      face.position.y = sign > 0 ? caseLip - inset : -caseLip + inset + thick;
      face.renderOrder = 2;
      root.add(face);
    }
    // The back wall closes the gap the band leaves where it turns edge-on at the twist. It runs
    // past the box: with the floor and ceiling ending at the far straight, the
    // sightline past their edges reaches the wall beyond their own level, so the ribs run on to
    // each edge with no room showing. The camera looks down from above, so the sightline over
    // the floor's edge drops a long way and the one under the ceiling's barely rises: more
    // below than above. Any more above and the wall stood up past the case in perspective.
    const span = xR - xL;
    const below = 1.2;
    const above = 0.4;
    // The wall is seen only through the twist's gap, so it reads as part of the band's casing:
    // the casing's teal glass as it looks over the dark interior (0xa8ccc8 at the casing's 0.34
    // over the interior grey), glossy so it catches light like the tube does. Opaque, because
    // the room is behind it. Upright ribs here did not match the floor's and read as a
    // separate object.
    const wall = new THREE.MeshPhysicalMaterial({
      color: 0x556264,
      metalness: 0,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(span, 2 * caseLip + below + above, thick),
      wall,
    );
    back.position.set(0, (above - below) / 2, far - thick / 2);
    back.renderOrder = 2;
    root.add(back);
  }

  // Ghosts.
  const glow = glowTexture();
  const shade = shadowTexture();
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
      lit.emissiveIntensity = 0.7;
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
    const light = new THREE.PointLight(0xffffff, 0, 3.2, 1.6);
    group.add(coin, aura, light);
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
      new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 3), 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    trailGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(TRAIL_SAMPLES * 2 * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const trailIndex: number[] = [];
    for (let i = 0; i < TRAIL_SAMPLES - 1; i++) {
      const a = i * 2;
      trailIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    trailGeometry.setIndex(trailIndex);
    const trailMaterial = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const trail = new THREE.Mesh(trailGeometry, trailMaterial);
    trail.frustumCulled = false;
    trail.renderOrder = 2;
    trail.visible = false;
    root.add(group, shadow, trail);
    return {
      group,
      coin,
      regular,
      special: null,
      black,
      aura,
      auraMaterial,
      light,
      shadow,
      shadowMaterial,
      trail,
      trailMaterial,
      tint: new THREE.Color(),
      busy: false,
    };
  };
  const ghosts = [makeGhost(), makeGhost(), makeGhost()];
  const rides: Ride[] = [];

  const cabinetToV = (y: number): number => frame.toWorld(0, y).y / halfWidth;
  /** The ghost keeps its height round the loops and crosses the band's axis mid-twist. */
  const vAt = (ride: Ride, s: number): number => {
    const w = sampleAt(s, across, new THREE.Vector3());
    return ride.v0 * w.y;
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

  const placeGhost = (ride: Ride): void => {
    const t = Math.min(1, ride.elapsed / ride.options.duration);
    const s = sAt(ride, t);
    const v = vAt(ride, s);
    pointAt(s, v, position);
    sampleAt(s, tangent, along).normalize();
    sampleAt(s, across, width).normalize();
    // The coin's +z (cobalt) side: toward the camera at s = 0 for a cobalt-up disc. Following
    // the band's own normal through the twist turns it to face away by s = 1.
    normal.crossVectors(width, along).normalize();
    if (ride.options.faceBefore === 1) normal.negate();
    const y = new THREE.Vector3().crossVectors(normal, along);
    basis.makeBasis(along, y, normal);
    const { ghost } = ride;
    ghost.group.position.copy(position);
    ghost.coin.quaternion.setFromRotationMatrix(basis);
    // Aura faces the camera roughly; the band is behind the board, so +z is close enough.
    const fadeIn = Math.min(1, t * 6);
    const fadeOut = Math.min(1, (1 - t) * 6);
    const presence = Math.min(fadeIn, fadeOut);
    // A pale halo behind the coin keeps it apart from the band, which is in its colours.
    ghost.auraMaterial.opacity = 0.8 * presence;
    ghost.light.intensity = 2.5 * presence;

    // Shadow: project the ghost's silhouette from the lamp onto the board face (z = 0).
    const k = -LAMP.z / (position.z - LAMP.z);
    p.copy(position).sub(LAMP).multiplyScalar(k).add(LAMP);
    const onBoard =
      Math.abs(p.x) < halfBoard &&
      Math.abs(p.y) < frame.worldHeight / 2 - 0.1 &&
      position.z < -0.05;
    ghost.shadow.visible = onBoard;
    if (onBoard) {
      const r = frame.len(cabinet.discRadius) * GHOST_SCALE * k;
      const facing = Math.abs(normal.z);
      ghost.shadow.position.set(p.x, p.y, 0.004);
      ghost.shadow.rotation.z = Math.atan2(normal.y, normal.x);
      ghost.shadow.scale.set(r * Math.max(0.07, facing), r, 1);
      const edge = Math.min(1, (halfBoard - Math.abs(p.x)) / 0.4);
      ghost.shadowMaterial.opacity = 0.3 * edge * presence;
    }

    // Trail painted on the band behind the ghost.
    const positionAttr = ghost.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colourAttr = ghost.trail.geometry.getAttribute('color') as THREE.BufferAttribute;
    // The trail is chalk on the band: white, edged by nothing, readable on either colour.
    const colour = new THREE.Color(FACE_GLOW[ride.options.faceBefore]).lerp(CHALK, 0.8);
    const flipped = new THREE.Color(FACE_GLOW[ride.options.faceBefore === 0 ? 1 : 0]).lerp(
      CHALK,
      0.8,
    );
    const head = t;
    const tail = Math.max(0, t - 0.45);
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      const f = i / (TRAIL_SAMPLES - 1);
      const tt = head + (tail - head) * f;
      const ss = sAt(ride, tt);
      const vv = vAt(ride, ss);
      const spread = 0.07 * (1 - f);
      pointAt(ss, vv + spread, p);
      positionAttr.setXYZ(i * 2, p.x, p.y, p.z);
      pointAt(ss, vv - spread, p);
      positionAttr.setXYZ(i * 2 + 1, p.x, p.y, p.z);
      const mix = colour.clone().lerp(flipped, tt);
      const alpha = 0.9 * (1 - f) * (1 - f) * presence;
      colourAttr.setXYZW(i * 2, mix.r, mix.g, mix.b, alpha);
      colourAttr.setXYZW(i * 2 + 1, mix.r, mix.g, mix.b, alpha);
    }
    positionAttr.needsUpdate = true;
    colourAttr.needsUpdate = true;
    ghost.tint
      .setHex(FACE_GLOW[ride.options.faceBefore])
      .lerp(scratchTint.setHex(FACE_GLOW[ride.options.faceBefore === 0 ? 1 : 0]), t);
    ghost.auraMaterial.color.copy(CHALK);
    ghost.shadowMaterial.color.copy(ghost.tint).lerp(INK, 0.7);
    ghost.light.color.copy(ghost.tint);
  };

  const release = (ride: Ride): void => {
    ride.ghost.busy = false;
    ride.ghost.group.visible = false;
    ride.ghost.shadow.visible = false;
    ride.ghost.trail.visible = false;
    ride.ghost.light.intensity = 0;
  };

  let flow = 0;
  let surge = 0;
  /** Whether the casing is currently carrying a ghost's colour and still needs settling back. */
  let caseLit = false;
  const frameColour = new THREE.Color();

  return {
    root,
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
      const ride: Ride = { options, ghost, v0: cabinetToV(options.y), elapsed: 0 };
      rides.push(ride);
      placeGhost(ride);
      return true;
    },
    backlight() {
      let amount = 0;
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
    },
    update(dt) {
      surge = Math.max(rides.length > 0 ? 1 : 0, surge - dt * 1.5);
      flow += dt * (0.05 + surge * 0.9);
      lines.offset.x = -flow;
      for (const material of sides) material.emissiveIntensity = LINES_REST + surge * 0.35;
      edgeMaterial.color.copy(EDGE_REST).lerp(EDGE_LIT, surge * 0.7);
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
              // Blue at the fringe of the lit stretch, white-yellow at its centre.
              flashTint.copy(FLASH_EDGE).lerp(FLASH_CORE, near);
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
    },
  };
}
